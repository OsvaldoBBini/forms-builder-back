import type { FormResponseFileStoreGatewayInterface } from '../../../../adapters/fileStore/index.js';
import type { FormResponseRepositoryInterface } from '../../../../domain/entities/formResponse/formResponseRepository.js';
import { ResourceNotFoundError } from '../../../../../errors/errorManager.js';

const downloadUrlExpirationSeconds = 300;

export class RequestPdfDownloadUrlUseCase {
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

    const metadata = await this.fileStoreGateway.getObjectMetadata(response.pdfKey);
    if (!metadata || metadata.contentType !== 'application/pdf') {
      throw new ResourceNotFoundError('Response PDF not found');
    }

    const url = await this.fileStoreGateway.createPresignedDownloadUrl(
      response.pdfKey,
      downloadUrlExpirationSeconds,
    );

    return { url, expiresIn: downloadUrlExpirationSeconds };
  }
}
