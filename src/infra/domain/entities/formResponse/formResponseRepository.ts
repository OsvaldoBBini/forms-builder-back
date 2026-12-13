import type { FormResponseListItem, FormResponseRecord, NewFormResponseRecord } from './response.js';

export interface FormResponseRepositoryInterface {
  store(response: NewFormResponseRecord): Promise<void>;
  get(companyId: string, customerId: string, responseId: string): Promise<FormResponseRecord | null>;
  list(companyId: string, customerId: string): Promise<FormResponseListItem[]>;
  listRecords(companyId: string, customerId: string): Promise<FormResponseRecord[]>;
  delete(companyId: string, customerId: string, responseId: string): Promise<void>;
}
