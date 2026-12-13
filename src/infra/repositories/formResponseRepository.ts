import type { IDatabaseGateway } from '../adapters/database/index.js';
import type { FormResponseRepositoryInterface } from '../domain/entities/formResponse/formResponseRepository.js';
import type {
  FormResponseListItem,
  FormResponseRecord,
  NewFormResponseRecord,
} from '../domain/entities/formResponse/response.js';
import { DatabaseError } from '../../errors/errorManager.js';

export class FormResponseRepository implements FormResponseRepositoryInterface {
  constructor(private readonly databaseGateway: IDatabaseGateway) {}

  async store(response: NewFormResponseRecord): Promise<void> {
    try {
      const item: FormResponseRecord = {
        ...response,
        PK: `COMPANY#${response.companyId}#CUSTOMER#${response.customerId}#RESPONSES`,
        SK: `RESPONSE#${response.responseId}`,
      };
      await this.databaseGateway.putIfAbsent(item);
    } catch (error) {
      if (error instanceof Error && error.name === 'ConditionalCheckFailedException') {
        throw error;
      }
      throw new DatabaseError(String(error));
    }
  }

  async get(companyId: string, customerId: string, responseId: string): Promise<FormResponseRecord | null> {
    try {
      return await this.databaseGateway.get<FormResponseRecord>(
        `COMPANY#${companyId}#CUSTOMER#${customerId}#RESPONSES`,
        `RESPONSE#${responseId}`,
      );
    } catch (error) {
      throw new DatabaseError(String(error));
    }
  }

  async list(companyId: string, customerId: string): Promise<FormResponseListItem[]> {
    try {
      const responses = await this.databaseGateway.query<FormResponseRecord>(
        {
          partitionKey: `COMPANY#${companyId}#CUSTOMER#${customerId}#RESPONSES`,
          sortKey: 'RESPONSE#',
          filterType: 'begins_with',
        },
      );
      return responses.map(({ responseId, formId, signedAt }) => ({ responseId, formId, signedAt }));
    } catch (error) {
      throw new DatabaseError(String(error));
    }
  }

  async listRecords(companyId: string, customerId: string): Promise<FormResponseRecord[]> {
    try {
      return await this.databaseGateway.query<FormResponseRecord>({
        partitionKey: `COMPANY#${companyId}#CUSTOMER#${customerId}#RESPONSES`,
        sortKey: 'RESPONSE#',
        filterType: 'begins_with',
      });
    } catch (error) {
      throw new DatabaseError(String(error));
    }
  }

  async delete(companyId: string, customerId: string, responseId: string): Promise<void> {
    try {
      await this.databaseGateway.delete({
        pk: `COMPANY#${companyId}#CUSTOMER#${customerId}#RESPONSES`,
        sk: `RESPONSE#${responseId}`,
      });
    } catch (error) {
      throw new DatabaseError(String(error));
    }
  }
}
