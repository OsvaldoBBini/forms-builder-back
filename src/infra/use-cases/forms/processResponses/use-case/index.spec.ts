import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProcessResponsesUseCase } from './index.js';

describe('ProcessResponsesUseCase', () => {
  const fileStoreGateway = {
    bucketName: 'test-bucket',
    getJsonFile: vi.fn(),
    storeJsonFile: vi.fn(),
    deleteFile: vi.fn(),
  };
  const bedrockGateway = {
    analyzeResponse: vi.fn(),
  };
  const logger = {
    info: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('analyzes all selected answers once with the form prompt', async () => {
    fileStoreGateway.getJsonFile.mockResolvedValue({
      aiPrompt: { prompt: 'Analise as respostas em conjunto', enabled: true },
      fields: [
        {
          fieldId: 'field-1',
          label: 'Como foi sua experiencia?',
          fieldType: 'longAnswer',
          aiAnalysis: { shouldAnalyse: true },
        },
        {
          fieldId: 'field-2',
          label: 'Email',
          fieldType: 'shortAnswer',
          aiAnalysis: { shouldAnalyse: false },
        },
        {
          fieldId: 'field-3',
          label: 'O que voce melhoraria?',
          fieldType: 'longAnswer',
          aiAnalysis: { shouldAnalyse: true },
        },
      ],
    });
    bedrockGateway.analyzeResponse.mockResolvedValue('Analise unificada');

    const useCase = new ProcessResponsesUseCase(
      fileStoreGateway,
      bedrockGateway,
      logger,
    );

    const result = await useCase.execute({
      companyId: 'company-123',
      formId: 'form-456',
      answers: [
        { fieldId: 'field-1', answer: 'Atendimento otimo' },
        { fieldId: 'field-2', answer: 'user@example.com' },
        { fieldId: 'field-3', answer: ['Mais horarios', 'Chat online'] },
      ],
    });

    expect(fileStoreGateway.getJsonFile).toHaveBeenCalledTimes(1);
    expect(fileStoreGateway.getJsonFile).toHaveBeenCalledWith(
      'test-bucket/company-123/fields/form-456/fields.json',
    );
    expect(bedrockGateway.analyzeResponse).toHaveBeenCalledTimes(1);
    expect(bedrockGateway.analyzeResponse).toHaveBeenCalledWith({
      prompt: 'Analise as respostas em conjunto',
      question: 'Perguntas e respostas do formulário',
      answer: JSON.stringify([
        {
          fieldId: 'field-1',
          question: 'Como foi sua experiencia?',
          description: undefined,
          answer: 'Atendimento otimo',
        },
        {
          fieldId: 'field-3',
          question: 'O que voce melhoraria?',
          description: undefined,
          answer: ['Mais horarios', 'Chat online'],
        },
      ]),
    });
    expect(result).toBe('Analise unificada');
    expect(logger.info).toHaveBeenCalledWith({
      message: 'Sending form response analysis request to Bedrock',
      companyId: 'company-123',
      formId: 'form-456',
      analyzedFieldCount: 2,
    });
    expect(logger.info).toHaveBeenCalledTimes(1);
  });

  it('rejects unknown field IDs without invoking Bedrock', async () => {
    fileStoreGateway.getJsonFile.mockResolvedValue({
      aiPrompt: { prompt: 'Analise', enabled: true },
      fields: [{
        fieldId: 'field-1',
        label: 'Pergunta',
        fieldType: 'shortAnswer',
        aiAnalysis: { shouldAnalyse: true },
      }],
    });

    const useCase = new ProcessResponsesUseCase(
      fileStoreGateway,
      bedrockGateway,
      logger,
    );

    await expect(useCase.execute({
      companyId: 'company-123',
      formId: 'form-456',
      answers: [{ fieldId: 'unknown-field', answer: 'Resposta' }],
    })).rejects.toThrow('One or more fieldIds do not belong to this form');
    expect(bedrockGateway.analyzeResponse).not.toHaveBeenCalled();
  });

  it('rejects missing form fields', async () => {
    fileStoreGateway.getJsonFile.mockResolvedValue(null);

    const useCase = new ProcessResponsesUseCase(fileStoreGateway, bedrockGateway, logger);

    await expect(useCase.execute({
      companyId: 'company-123',
      formId: 'form-456',
      answers: [{ fieldId: 'field-1', answer: 'Answer' }],
    })).rejects.toThrow('Form fields were not found');
    expect(bedrockGateway.analyzeResponse).not.toHaveBeenCalled();
  });

  it('rejects duplicate submitted field IDs', async () => {
    fileStoreGateway.getJsonFile.mockResolvedValue({
      aiPrompt: { prompt: 'Analise', enabled: true },
      fields: [{
        fieldId: 'field-1',
        label: 'Pergunta',
        fieldType: 'shortAnswer',
        aiAnalysis: { shouldAnalyse: true },
      }],
    });

    const useCase = new ProcessResponsesUseCase(fileStoreGateway, bedrockGateway, logger);

    await expect(useCase.execute({
      companyId: 'company-123',
      formId: 'form-456',
      answers: [
        { fieldId: 'field-1', answer: 'Resposta 1' },
        { fieldId: 'field-1', answer: 'Resposta 2' },
      ],
    })).rejects.toThrow('Each fieldId can only be submitted once');
    expect(bedrockGateway.analyzeResponse).not.toHaveBeenCalled();
  });

  it('returns null without calling Bedrock when no submitted fields are selected', async () => {
    const fields = Array.from({ length: 6 }, (_, index) => ({
      fieldId: `field-${index}`,
      label: `Question ${index}`,
      fieldType: 'shortAnswer' as const,
      aiAnalysis: { shouldAnalyse: false },
    }));
    fileStoreGateway.getJsonFile.mockResolvedValue({ aiPrompt: { prompt: 'Analyze', enabled: true }, fields });

    const useCase = new ProcessResponsesUseCase(fileStoreGateway, bedrockGateway, logger);
    const result = await useCase.execute({
      companyId: 'company-123',
      formId: 'form-456',
      answers: fields.map(({ fieldId }) => ({ fieldId, answer: 'Answer' })),
    });

    expect(result).toBeNull();
    expect(bedrockGateway.analyzeResponse).not.toHaveBeenCalled();
  });

  it('does not invoke Bedrock when AI is disabled', async () => {
    fileStoreGateway.getJsonFile.mockResolvedValue({
      aiPrompt: { prompt: 'Analise', enabled: false },
      fields: [{
        fieldId: 'field-1',
        label: 'Pergunta',
        fieldType: 'shortAnswer',
        aiAnalysis: { shouldAnalyse: true },
      }],
    });

    const useCase = new ProcessResponsesUseCase(fileStoreGateway, bedrockGateway, logger);
    const result = await useCase.execute({
      companyId: 'company-123',
      formId: 'form-456',
      answers: [{ fieldId: 'field-1', answer: 'Resposta' }],
    });

    expect(result).toBeNull();
    expect(bedrockGateway.analyzeResponse).not.toHaveBeenCalled();
  });

});
