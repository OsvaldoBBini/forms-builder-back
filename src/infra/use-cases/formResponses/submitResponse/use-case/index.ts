import { createHash, randomUUID } from 'node:crypto';
import type { FormResponseFileStoreGatewayInterface } from '../../../../adapters/fileStore/index.js';
import type { CustomerRepositoryInterface } from '../../../../domain/entities/customer/customerRepository.js';
import type { FormResponseRepositoryInterface } from '../../../../domain/entities/formResponse/formResponseRepository.js';
import type { FormResponseSnapshot, NewFormResponseRecord } from '../../../../domain/entities/formResponse/response.js';
import { formFieldsContentSchema, type FormFieldsContent } from '../../../../domain/entities/form/formContent.js';
import { RequestValidationError, ResourceNotFoundError } from '../../../../../errors/errorManager.js';
import { submitResponseSchema } from '../schema.js';
import type { z } from 'zod';

type SubmitResponseInput = z.infer<typeof submitResponseSchema> & {
  companyId: string;
  customerId: string;
  formId: string;
  operatorUserId: string;
};

const maxPdfSize = 10 * 1024 * 1024;
const maxSignatureSize = 1024 * 1024;
const pdfHeader = [37, 80, 68, 70, 45];
const pngHeader = [137, 80, 78, 71, 13, 10, 26, 10];

function sha256(content: string | Uint8Array): string {
  return createHash('sha256').update(content).digest('hex');
}

export class SubmitResponseUseCase {
  constructor(
    private readonly responseRepository: FormResponseRepositoryInterface,
    private readonly customerRepository: CustomerRepositoryInterface,
    private readonly fileStoreGateway: FormResponseFileStoreGatewayInterface,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: SubmitResponseInput) {
    const customer = await this.customerRepository.getCustomerByCompanyIdAndCustomerId(
      input.companyId,
      input.customerId,
    );
    if (!customer) {
      throw new ResourceNotFoundError('Customer not found');
    }

    const formKey = `${this.fileStoreGateway.bucketName}/${input.companyId}/fields/${input.formId}/fields.json`;
    const formContent = await this.fileStoreGateway.getJsonFile<unknown>(formKey);
    if (!formContent) {
      throw new ResourceNotFoundError('Form fields were not found');
    }

    const parsedForm = formFieldsContentSchema.safeParse(formContent);
    if (!parsedForm.success) {
      throw new RequestValidationError('Form fields are invalid');
    }

    this.validateAnswers(parsedForm.data.fields, input.answers);
    const hasSignatureField = parsedForm.data.fields.some((field) => field.fieldType === 'signature');
    let signingData: {
      companyCnpj: string;
      consent: NonNullable<SubmitResponseInput['consent']>;
      signer: NonNullable<SubmitResponseInput['signer']>;
    } | undefined;
    if (hasSignatureField) {
      const { companyCnpj, consent, signer, answersConfirmed } = input;
      if (!companyCnpj || !consent || !signer || !answersConfirmed) {
        throw new RequestValidationError(
          'Consent, signer details, company CNPJ and answer confirmation are required for forms with a signature field',
        );
      }
      signingData = { companyCnpj, consent, signer };
    }

    const uploadPrefix = `${this.fileStoreGateway.bucketName}/responses/${input.companyId}/${input.customerId}/${input.formId}/${input.responseId}`;
    const pdfUploadKey = `${uploadPrefix}/signed.pdf`;
    const signatureUploadKey = `${uploadPrefix}/signature.png`;
    const [pdf, signature] = await Promise.all([
      this.readUpload(pdfUploadKey, 'application/pdf', maxPdfSize, pdfHeader, 'PDF'),
      hasSignatureField
        ? this.readUpload(signatureUploadKey, 'image/png', maxSignatureSize, pngHeader, 'signature PNG')
        : Promise.resolve(undefined),
    ]);

    const signedAt = this.now().toISOString();
    const finalizationId = randomUUID();
    const finalPrefix = `${uploadPrefix}/final/${finalizationId}`;
    const pdfKey = `${finalPrefix}/signed.pdf`;
    const snapshotKey = `${finalPrefix}/snapshot.json`;
    const pdfSha256 = sha256(pdf);
    const signatureSha256 = signature ? sha256(signature) : undefined;

    const snapshot: FormResponseSnapshot = {
      companyId: input.companyId,
      customerId: input.customerId,
      formId: input.formId,
      responseId: input.responseId,
      form: parsedForm.data.fields,
      answers: input.answers,
      iaAnalysis: input.iaAnalysis,
      ...(signingData
        ? {
          companyCnpj: signingData.companyCnpj,
          consent: {
            noticeVersion: signingData.consent.noticeVersion,
            noticeText: signingData.consent.noticeText,
            accepted: true as const,
            acceptedAt: signedAt,
          },
          signer: {
            fullName: signingData.signer.fullName,
            cpf: signingData.signer.cpf,
            birthDate: signingData.signer.birthDate,
            answersConfirmed: true as const,
            answersConfirmedAt: signedAt,
            signedAt,
            operatorUserId: input.operatorUserId,
          },
        }
        : {}),
      files: {
        pdfKey,
        pdfSha256,
        ...(signature && signatureSha256
          ? {
            signatureKey: `${finalPrefix}/signature.png`,
            signatureSha256,
          }
          : {}),
      },
    };
    const snapshotContent = JSON.stringify(snapshot);
    const snapshotSha256 = sha256(snapshotContent);

    await this.fileStoreGateway.storeBinaryFile(pdfKey, pdf, 'application/pdf');
    if (signature) {
      await this.fileStoreGateway.storeBinaryFile(
        `${finalPrefix}/signature.png`,
        signature,
        'image/png',
      );
    }
    await this.fileStoreGateway.storeJsonFile(snapshotKey, snapshotContent);

    const record: NewFormResponseRecord = {
      entityType: 'FORM_RESPONSE',
      companyId: input.companyId,
      customerId: input.customerId,
      formId: input.formId,
      responseId: input.responseId,
      signedAt,
      operatorUserId: input.operatorUserId,
      snapshotKey,
      snapshotSha256,
      pdfKey,
      pdfSha256,
      ...(signingData
        ? {
          companyCnpj: signingData.companyCnpj,
          noticeVersion: signingData.consent.noticeVersion,
          consentAcceptedAt: signedAt,
          signerName: signingData.signer.fullName,
          signerCpf: signingData.signer.cpf,
          signerBirthDate: signingData.signer.birthDate,
          answersConfirmedAt: signedAt,
        }
        : {}),
      ...(signature && signatureSha256
        ? {
          signatureKey: `${finalPrefix}/signature.png`,
          signatureSha256,
        }
        : {}),
    };
    await this.responseRepository.store(record);

    return {
      responseId: input.responseId,
      signedAt,
      snapshotSha256,
      pdfSha256,
      ...(signatureSha256 ? { signatureSha256 } : {}),
    };
  }

  private async readUpload(
    fileName: string,
    contentType: string,
    maxSize: number,
    header: number[],
    label: string,
  ): Promise<Uint8Array> {
    const metadata = await this.fileStoreGateway.getObjectMetadata(fileName);
    if (!metadata) {
      throw new RequestValidationError(`Uploaded ${label} was not found`);
    }
    if (metadata.contentType !== contentType) {
      throw new RequestValidationError(`Uploaded ${label} has an invalid content type`);
    }
    if (metadata.contentLength <= 0 || metadata.contentLength > maxSize) {
      throw new RequestValidationError(`Uploaded ${label} has an invalid size`);
    }

    const content = await this.fileStoreGateway.getBinaryFile(fileName);
    if (!content) {
      throw new RequestValidationError(`Uploaded ${label} was not found`);
    }
    if (
      content.byteLength !== metadata.contentLength ||
      content.byteLength > maxSize ||
      !header.every((byte, index) => content[index] === byte)
    ) {
      throw new RequestValidationError(`Uploaded ${label} is invalid`);
    }
    return content;
  }

  private validateAnswers(
    fields: FormFieldsContent['fields'],
    answers: SubmitResponseInput['answers'],
  ): void {
    const fieldsById = new Map(fields.map((field) => [field.fieldId, field]));

    for (const { fieldId, answer } of answers) {
      const field = fieldsById.get(fieldId);
      if (!field) {
        throw new RequestValidationError('One or more fieldIds do not belong to this form');
      }

      const options = new Set(field.options?.map(({ value }) => value) ?? []);
      switch (field.fieldType) {
        case 'radioSelection':
        case 'selectField':
          if (typeof answer !== 'string' || !options.has(answer)) {
            throw new RequestValidationError(`Answer for field ${fieldId} must be one of its options`);
          }
          break;
        case 'checkbox':
          if (
            !Array.isArray(answer) ||
            new Set(answer).size !== answer.length ||
            answer.some((value) => !options.has(value))
          ) {
            throw new RequestValidationError(`Answer for field ${fieldId} must contain unique valid options`);
          }
          break;
        case 'shortAnswer':
        case 'longAnswer':
          if (typeof answer !== 'string') {
            throw new RequestValidationError(`Answer for field ${fieldId} must be text`);
          }
          break;
        case 'signature':
          throw new RequestValidationError('Signature fields must be submitted as the signature PNG upload');
      }
    }
  }
}
