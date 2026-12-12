import type { FormResponseRepositoryInterface } from '../../../../domain/entities/formResponse/formResponseRepository.js';

export class ListCustomerResponsesUseCase {
  constructor(private readonly responseRepository: FormResponseRepositoryInterface) {}

  async execute({ companyId, customerId }: { companyId: string; customerId: string }) {
    return this.responseRepository.list(companyId, customerId);
  }
}
