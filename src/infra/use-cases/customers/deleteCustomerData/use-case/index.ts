import type { FileStoreGatewayInterface } from '../../../../adapters/fileStore/index.js';
import type { FormResponseRepositoryInterface } from '../../../../domain/entities/formResponse/formResponseRepository.js';

export class DeleteCustomerDataUseCase {
  constructor(
    private readonly responseRepository: FormResponseRepositoryInterface,
    private readonly fileStoreGateway: FileStoreGatewayInterface,
  ) {}

  async execute(companyId: string, customerId: string): Promise<void> {
    const responses = await this.responseRepository.listRecords(companyId, customerId);
    const files = new Set<string>();

    for (const response of responses) {
      files.add(response.snapshotKey);
      files.add(response.pdfKey);
      if (response.signatureKey) {
        files.add(response.signatureKey);
      }

      const uploadPrefix = `${this.fileStoreGateway.bucketName}/responses/${companyId}/${customerId}/${response.formId}/${response.responseId}`;
      files.add(`${uploadPrefix}/signed.pdf`);
      files.add(`${uploadPrefix}/signature.png`);
    }

    await Promise.all([...files].map((fileName) => this.fileStoreGateway.deleteFile(fileName)));
    await Promise.all(
      responses.map((response) => this.responseRepository.delete(
        companyId,
        customerId,
        response.responseId,
      )),
    );
  }
}
