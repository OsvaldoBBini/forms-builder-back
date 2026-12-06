import type { Logger } from '@aws-lambda-powertools/logger';
import type { BedrockGatewayInterface } from '../../../../adapters/bedrock/index.js';
import type { FileStoreGatewayInterface } from '../../../../adapters/fileStore/index.js';
import type { IField } from '../../../../domain/entities/form/form.js';
import type { FormFieldsContent } from '../../../../domain/entities/form/formContent.js';
import { formFieldsContentSchema } from '../../../../domain/entities/form/formContent.js';
import { RequestValidationError, ResourceNotFoundError } from '../../../../../errors/errorManager.js';

export interface SubmittedAnswer {
  fieldId: string;
  answer: string | string[];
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
  }): Promise<string | null> {
    const formContent = await this.getFormContent(companyId, formId);
    this.validateUniqueFieldIds(answers);
    const fieldsById = this.getFieldsById(formContent.fields, answers);

    const answersToAnalyze = answers.flatMap((submittedAnswer) => {
      const field = fieldsById.get(submittedAnswer.fieldId)!;
      return field.aiAnalysis.shouldAnalyse ? [{ field, submittedAnswer }] : [];
    });

    if (answersToAnalyze.length === 0) {
      return null;
    }

    const bedrockInput = {
      prompt: formContent.aiPrompt,
      question: 'Perguntas e respostas do formulário',
      answer: JSON.stringify(answersToAnalyze.map(({ field, submittedAnswer }) => ({
        fieldId: field.fieldId,
        question: field.label,
        description: field.description,
        answer: submittedAnswer.answer,
      }))),
    };

    this.logger.info({
      message: 'Sending form response analysis request to Bedrock',
      companyId,
      formId,
      analyzedFieldCount: answersToAnalyze.length,
    });

    return this.bedrockGateway.analyzeResponse(bedrockInput);
  }

  private async getFormContent(companyId: string, formId: string): Promise<FormFieldsContent> {
    const fieldAddress = `${this.fileStoreGateway.bucketName}/${companyId}/fields/${formId}/fields.json`;
    const formContent = await this.fileStoreGateway.getJsonFile<FormFieldsContent | IField[]>(fieldAddress);

    if (!formContent) {
      throw new ResourceNotFoundError('Form fields were not found');
    }

    if (Array.isArray(formContent)) {
      throw new RequestValidationError('Form AI prompt is not configured');
    }

    const parsedFormContent = formFieldsContentSchema.safeParse(formContent);
    if (!parsedFormContent.success) {
      throw new RequestValidationError('Form fields or AI prompt are invalid');
    }

    return parsedFormContent.data;
  }

  private validateUniqueFieldIds(answers: SubmittedAnswer[]): void {
    if (new Set(answers.map(({ fieldId }) => fieldId)).size !== answers.length) {
      throw new RequestValidationError('Each fieldId can only be submitted once');
    }
  }

  private getFieldsById(
    fields: FormFieldsContent['fields'],
    answers: SubmittedAnswer[],
  ): Map<string, FormFieldsContent['fields'][number]> {
    const fieldsById = new Map(fields.map((field) => [field.fieldId, field]));
    const hasUnknownFieldId = answers.some(({ fieldId }) => !fieldsById.has(fieldId));

    if (hasUnknownFieldId) {
      throw new RequestValidationError('One or more fieldIds do not belong to this form');
    }

    return fieldsById;
  }
}
