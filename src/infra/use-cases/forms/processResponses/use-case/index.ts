import type { Logger } from '@aws-lambda-powertools/logger';
import type { BedrockGatewayInterface } from '../../../../adapters/bedrock/index.js';
import type { FileStoreGatewayInterface } from '../../../../adapters/fileStore/index.js';
import type { IField } from '../../../../domain/entities/form/form.js';
import { RequestValidationError, ResourceNotFoundError } from '../../../../../errors/errorManager.js';

export interface SubmittedAnswer {
  fieldId: string;
  answer: string | string[];
}

export interface ProcessedAnswer {
  fieldId: string;
  answer: string;
}

export class ProcessResponsesUseCase {
  private readonly fileStoreGateway: FileStoreGatewayInterface;
  private readonly bedrockGateway: BedrockGatewayInterface;

  constructor(
    fileStoreGateway: FileStoreGatewayInterface,
    bedrockGateway: BedrockGatewayInterface,
    private readonly logger: Pick<Logger, 'info'>,
  ) {
    this.fileStoreGateway = fileStoreGateway;
    this.bedrockGateway = bedrockGateway;
  }

  async execute({
    companyId,
    formId,
    answers,
  }: {
    companyId: string;
    formId: string;
    answers: SubmittedAnswer[];
  }): Promise<ProcessedAnswer[]> {
    const fields = await this.getFormFields(companyId, formId);
    this.validateUniqueFieldIds(answers);
    const fieldsById = this.getFieldsById(fields, answers);

    const answersToAnalyze = answers.flatMap((submittedAnswer) => {
      const field = fieldsById.get(submittedAnswer.fieldId)!;
      return field.aiAnalysis.shouldAnalyse ? [{ field, submittedAnswer }] : [];
    });

    return Promise.all(answersToAnalyze.map(async ({ field, submittedAnswer }) => {
      const bedrockInput = {
        analysisInstructions: field.aiAnalysis.prompt,
        question: field.label,
        userAnswer: submittedAnswer.answer,
      };

      this.logger.info({
        message: 'Sending response analysis request to Bedrock',
        companyId,
        formId,
        fieldId: submittedAnswer.fieldId,
        bedrockInput,
      });

      return {
        fieldId: submittedAnswer.fieldId,
        answer: await this.bedrockGateway.analyzeResponse({
          prompt: bedrockInput.analysisInstructions,
          question: bedrockInput.question,
          answer: bedrockInput.userAnswer,
        }),
      };
    }));
  }

  private async getFormFields(companyId: string, formId: string): Promise<IField[]> {
    const fieldAddress = `${this.fileStoreGateway.bucketName}/${companyId}/fields/${formId}/fields.json`;
    const fields = await this.fileStoreGateway.getJsonFile<IField[]>(fieldAddress);

    if (!fields) {
      throw new ResourceNotFoundError('Form fields were not found');
    }

    return fields;
  }

  private validateUniqueFieldIds(answers: SubmittedAnswer[]): void {
    if (new Set(answers.map(({ fieldId }) => fieldId)).size !== answers.length) {
      throw new RequestValidationError('Each fieldId can only be submitted once');
    }
  }

  private getFieldsById(fields: IField[], answers: SubmittedAnswer[]): Map<string, IField> {
    const fieldsById = new Map(fields.map((field) => [field.fieldId, field]));
    const hasUnknownFieldId = answers.some(({ fieldId }) => !fieldsById.has(fieldId));

    if (hasUnknownFieldId) {
      throw new RequestValidationError('One or more fieldIds do not belong to this form');
    }

    return fieldsById;
  }
}
