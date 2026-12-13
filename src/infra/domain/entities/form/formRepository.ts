import { type FormInterface, type FormUpdateInterface, type FormDomainInterface } from './form.js';

export interface FormRepositoryInterface {
  getForms(companyId: string): Promise<FormDomainInterface[] | undefined>;
  getFormByCompanyIdAndFormId(companyId: string, formId: string): Promise<FormDomainInterface | null>;
  updateForm(formData: FormUpdateInterface): Promise<void>;
  storeForm(formData: FormInterface): Promise<void>;
  deleteForm(companyId: string, formId: string): Promise<void>;
}