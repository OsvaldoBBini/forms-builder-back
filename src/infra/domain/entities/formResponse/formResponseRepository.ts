import type { FormResponseRecord } from './response.js';

export interface FormResponseRepositoryInterface {
  store(response: FormResponseRecord): Promise<void>;
}
