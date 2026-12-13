import type { IDatabaseGateway } from '../adapters/database/index.js';
import type { FormRepositoryInterface } from '../domain/entities/form/formRepository.js';
import { DatabaseError } from '../../errors/errorManager.js';
import type { FormDomainInterface, FormInterface, FormPersistenceInterface, FormUpdateInterface } from '../domain/entities/form/form.js';
import { formatDate } from '../utils/formatDate.js';

export class FormsRepository implements FormRepositoryInterface {
  private dbGateway: IDatabaseGateway;

  constructor(dbGateway: IDatabaseGateway) {
    this.dbGateway = dbGateway;
  }

  private mapFormData(persistenceData: FormPersistenceInterface): FormDomainInterface {
    return {
      companyId: persistenceData.companyId,
      formId: persistenceData.formId,
      formName: persistenceData.formName,
      createdAt: persistenceData.createdAt,
      fieldsAddress: persistenceData.fieldsAddress,
    };
  }

  async getForms(companyId: string): Promise<FormDomainInterface[] | undefined> {
    try {
      const response = await this.dbGateway.query<FormPersistenceInterface>({
        partitionKey: `COMPANY#${companyId}#FORMS`,
      });

      return response.length > 0 ? response.map((item) => this.mapFormData(item)) : undefined;
    } catch (e) {
      throw new DatabaseError(String(e));
    }
  }

  async getFormByCompanyIdAndFormId(companyId: string, formId: string): Promise<FormDomainInterface | null> {
    try {
      const response = await this.dbGateway.get<FormPersistenceInterface>(
        `COMPANY#${companyId}#FORMS`,
        `FORM#${formId}`,
      );

      return response ? this.mapFormData(response) : null;
    } catch (e) {
      throw new DatabaseError(String(e));
    }
  }

  async storeForm(formData: FormInterface): Promise<void> {
    try {
      const item: FormPersistenceInterface = {
        PK: `COMPANY#${formData.companyId}#FORMS`,
        SK: `FORM#${formData.formId}`,
        ...formData,
        createdAt: formatDate(new Date()),
        fieldsAddress: formData.fieldsAddress,
      };

      await this.dbGateway.put(item);
      return; 
    } catch (e) {
      throw new DatabaseError(String(e));
    }
  }

  async updateForm(formData: FormUpdateInterface): Promise<void> {
    try {
      await this.dbGateway.update<FormUpdateInterface>(
        {
          pk: `COMPANY#${formData.companyId}#FORMS`,
          sk: `FORM#${formData.formId}`,
        },
        { ...formData }
      );
    } catch (e) {
      throw new DatabaseError(String(e));
    }
  }

  async deleteForm(companyId: string, formId: string): Promise<void> {
    try {
      await this.dbGateway.delete({
        pk: `COMPANY#${companyId}#FORMS`,
        sk: `FORM#${formId}`,
      });
    } catch (e) {
      throw new DatabaseError(String(e));
    }
  }
}