import type { CustomerRepositoryInterface } from '../../../../domain/entities/customer/customerRepository.js';

export class DeleteCustomerUseCase {
  constructor(private readonly customerRepository: CustomerRepositoryInterface) {}

  async execute(companyId: string, customerId: string): Promise<void> {
    await this.customerRepository.deleteCustomer(companyId, customerId);
  }
}
