import type { FormResponseFileStoreGatewayInterface } from '../../../../adapters/fileStore/index.js';
import type { FormResponseRepositoryInterface } from '../../../../domain/entities/formResponse/formResponseRepository.js';
import type { FormResponseSnapshot, FormResponseViewDto } from '../../../../domain/entities/formResponse/response.js';
import { ResourceNotFoundError } from '../../../../../errors/errorManager.js';

export class GetFormResponseUseCase {
  constructor(
    private readonly responseRepository: FormResponseRepositoryInterface,
    private readonly fileStoreGateway: FormResponseFileStoreGatewayInterface,
  ) {}

  async execute({
    companyId,
    customerId,
    responseId,
  }: {
    companyId: string;
    customerId: string;
    responseId: string;
  }) {
    const response = await this.responseRepository.get(companyId, customerId, responseId);
    if (!response) {
      throw new ResourceNotFoundError('Response not found');
    }

    const snapshot = await this.fileStoreGateway.getJsonFile<FormResponseSnapshot>(response.snapshotKey);
    if (!snapshot) {
      throw new ResourceNotFoundError('Response snapshot not found');
    }

    const result: FormResponseViewDto = {
      responseId: snapshot.responseId,
      formId: snapshot.formId,
      fields: snapshot.form,
      answers: snapshot.answers,
      iaAnalysis: snapshot.iaAnalysis,
      ...(snapshot.companyCnpj ? { companyCnpj: snapshot.companyCnpj } : {}),
      ...(snapshot.consent ? { consent: snapshot.consent } : {}),
      ...(snapshot.signer
        ? {
          signer: {
            fullName: snapshot.signer.fullName,
            cpf: snapshot.signer.cpf,
            birthDate: snapshot.signer.birthDate,
            answersConfirmed: snapshot.signer.answersConfirmed,
            answersConfirmedAt: snapshot.signer.answersConfirmedAt,
            operatorUserId: snapshot.signer.operatorUserId,
          },
          signedAt: snapshot.signer.signedAt,
        }
        : { signedAt: response.signedAt }),
      files: {
        pdfSha256: snapshot.files.pdfSha256,
        ...(snapshot.files.signatureSha256
          ? { signatureSha256: snapshot.files.signatureSha256 }
          : {}),
      },
      snapshotSha256: response.snapshotSha256,
    };

    return result;
  }
}
