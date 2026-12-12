import { randomUUID } from 'node:crypto';
import type { PresignedUploadGatewayInterface } from '../../../../../adapters/fileStore/index.js';
import type { CustomerRepositoryInterface } from '../../../../../domain/entities/customer/customerRepository.js';
import { ResourceNotFoundError } from '../../../../../../errors/errorManager.js';

const uploadUrlExpirationSeconds = 300;

export class RequestUploadUrlsUseCase {
  constructor(
    private readonly fileStoreGateway: PresignedUploadGatewayInterface,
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

    const responseId = randomUUID();
    const keyPrefix = `${this.fileStoreGateway.bucketName}/responses/${companyId}/${customerId}/${formId}/${responseId}`;
    const pdfKey = `${keyPrefix}/signed.pdf`;
    const signatureKey = `${keyPrefix}/signature.png`;

    const [pdfUrl, signatureUrl] = await Promise.all([
      this.fileStoreGateway.createPresignedUploadUrl(
        pdfKey,
        'application/pdf',
        uploadUrlExpirationSeconds,
      ),
      this.fileStoreGateway.createPresignedUploadUrl(
        signatureKey,
        'image/png',
        uploadUrlExpirationSeconds,
      ),
    ]);

    return {
      responseId,
      expiresIn: uploadUrlExpirationSeconds,
      uploads: {
        pdf: { url: pdfUrl, contentType: 'application/pdf' },
        signature: { url: signatureUrl, contentType: 'image/png' },
      },
    };
  }
}
