import type { IDatabaseGateway } from '../../../../adapters/database/index.js';
import type { FormResponseRepositoryInterface } from '../../../../domain/entities/formResponse/formResponseRepository.js';
import type { FormResponseRecord } from '../../../../domain/entities/formResponse/response.js';
import { DatabaseError } from '../../../../../errors/errorManager.js';

export class FormResponseRepository implements FormResponseRepositoryInterface {
  constructor(private readonly databaseGateway: IDatabaseGateway) {}

  async store(response: FormResponseRecord): Promise<void> {
    try {
      await this.databaseGateway.putIfAbsent(response);
    } catch (error) {
      if (error instanceof Error && error.name === 'ConditionalCheckFailedException') {
        throw error;
      }
      throw new DatabaseError(String(error));
    }
  }
}
