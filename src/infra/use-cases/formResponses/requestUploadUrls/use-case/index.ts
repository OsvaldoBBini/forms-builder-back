import { randomUUID } from 'node:crypto';
import type {
  FormResponseFileStoreGatewayInterface,
} from '../../../../adapters/fileStore/index.js';
import type { CustomerRepositoryInterface } from '../../../../domain/entities/customer/customerRepository.js';
import { RequestValidationError, ResourceNotFoundError } from '../../../../../errors/errorManager.js';
import { formFieldsContentSchema } from '../../../../domain/entities/form/formContent.js';

const uploadUrlExpirationSeconds = 300;

export class RequestUploadUrlsUseCase {
  constructor(
    private readonly fileStoreGateway: FormResponseFileStoreGatewayInterface,
    private readonly customerRepository: CustomerRepositoryInterface,
  ) {}

  async execute({ companyId, customerId, formId }: {
    companyId: string;
    customerId: string;
    formId: string;
  }) {
    const customer = await this.customerRepository.getCustomerByCompanyIdAndCustomerId(companyId, customerId);
    if (!customer) {
      throw new ResourceNotFoundError('Customer not found');
    }

    const formKey = `${this.fileStoreGateway.bucketName}/${companyId}/fields/${formId}/fields.json`;
    const formContent = await this.fileStoreGateway.getJsonFile<unknown>(formKey);
    if (!formContent) {
      throw new ResourceNotFoundError('Form fields were not found');
    }

    const parsedForm = formFieldsContentSchema.safeParse(formContent);
    if (!parsedForm.success) {
      throw new RequestValidationError('Form fields are invalid');
    }

    const hasSignatureField = parsedForm.data.fields.some((field) => field.fieldType === 'signature');
    const responseId = randomUUID();
    const keyPrefix = `${this.fileStoreGateway.bucketName}/responses/${companyId}/${customerId}/${formId}/${responseId}`;
    const pdfKey = `${keyPrefix}/signed.pdf`;
    const [pdfUrl, signatureUrl] = await Promise.all([
      this.fileStoreGateway.createPresignedUploadUrl(
        pdfKey,
        'application/pdf',
        uploadUrlExpirationSeconds,
      ),
      hasSignatureField
        ? this.fileStoreGateway.createPresignedUploadUrl(
          `${keyPrefix}/signature.png`,
          'image/png',
          uploadUrlExpirationSeconds,
        )
        : Promise.resolve(undefined),
    ]);

    return {
      responseId,
      expiresIn: uploadUrlExpirationSeconds,
      uploads: {
        pdf: { url: pdfUrl, contentType: 'application/pdf' },
        ...(signatureUrl ? { signature: { url: signatureUrl, contentType: 'image/png' } } : {}),
      },
    };
  }
}
