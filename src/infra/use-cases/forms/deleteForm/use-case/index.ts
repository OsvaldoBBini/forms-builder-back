import type { FileStoreGatewayInterface } from '../../../../adapters/fileStore/index.js';
import type { FormRepositoryInterface } from '../../../../domain/entities/form/formRepository.js';

export class DeleteFormUseCase {
  constructor(
    private readonly formsRepository: FormRepositoryInterface,
    private readonly fileStoreGateway: FileStoreGatewayInterface,
  ) {}

  async execute(companyId: string, formId: string): Promise<void> {
    const form = await this.formsRepository.getFormByCompanyIdAndFormId(companyId, formId);
    if (!form) {
      return;
    }

    await this.fileStoreGateway.deleteFile(form.fieldsAddress);
    await this.formsRepository.deleteForm(companyId, formId);
  }
}
