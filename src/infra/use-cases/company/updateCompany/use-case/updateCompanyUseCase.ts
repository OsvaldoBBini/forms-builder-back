import type { CompanyDomainInterface, CompanyUpdateInput } from '../../../../domain/entities/company/company.js';
import type { CompanyRepositoryInterface } from '../../../../domain/entities/company/companyRepository.js';

export class UpdateCompanyUseCase {
  private companyRepository: CompanyRepositoryInterface;

  constructor(companyRepository: CompanyRepositoryInterface) {
    this.companyRepository = companyRepository;
  }

  async execute(updateData: CompanyUpdateInput): Promise<string> {
    let currentDefaultCompany: CompanyDomainInterface | undefined;
    if (updateData.isDefault) {
      const companies = await this.companyRepository.getCompaniesByUserId(updateData.userId);
      currentDefaultCompany = companies?.find(
        (item) => item.isDefault && item.companyId !== updateData.companyId,
      );
    }

    const updateCommand = {
      ...updateData,
      ...(currentDefaultCompany ? { defaultCompanyId: currentDefaultCompany.companyId } : {}),
    };

    await this.companyRepository.updateCompany(updateCommand);

    return updateData.companyId;
  }
}
