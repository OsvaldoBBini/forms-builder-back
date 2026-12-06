import type { IField } from '../../../../domain/entities/form/form.js';
import type { FormFieldsContent } from '../../../../domain/entities/form/formContent.js';
import type { FileStoreGatewayInterface } from '../../../../adapters/fileStore/index.js';

export class GetFormFieldsUseCase {
  private readonly fileStoreGateway: FileStoreGatewayInterface;

  constructor(fileStoreGateway: FileStoreGatewayInterface) {
    this.fileStoreGateway = fileStoreGateway;
  }

  async execute({ companyId, formId }: { companyId: string; formId: string }): Promise<FormFieldsContent | null> {
    const fieldAddress = `${this.fileStoreGateway.bucketName}/${companyId}/fields/${formId}/fields.json`;
    const response = await this.fileStoreGateway.getJsonFile<FormFieldsContent | IField[]>(fieldAddress);

    if (Array.isArray(response)) {
      return { fields: response, aiPrompt: '' };
    }

    return response;
  }
}
