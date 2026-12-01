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

  it('loads the form once and returns analyzed answers keyed by fieldId', async () => {
    fileStoreGateway.getJsonFile.mockResolvedValue([
      {
        fieldId: 'field-1',
        label: 'Como foi sua experiencia?',
        fieldType: 'longAnswer',
        aiAnalysis: { prompt: 'Resuma a resposta', shouldAnalyse: true },
      },
      {
        fieldId: 'field-2',
        label: 'Email',
        fieldType: 'shortAnswer',
        aiAnalysis: { prompt: '', shouldAnalyse: false },
      },
      {
        fieldId: 'field-3',
        label: 'O que voce melhoraria?',
        fieldType: 'longAnswer',
        aiAnalysis: { prompt: 'Identifique sugestoes', shouldAnalyse: true },
      },
    ]);
    bedrockGateway.analyzeResponse
      .mockResolvedValueOnce('Resumo')
      .mockResolvedValueOnce('Sugestao identificada');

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
    expect(bedrockGateway.analyzeResponse).toHaveBeenCalledTimes(2);
    expect(bedrockGateway.analyzeResponse).toHaveBeenNthCalledWith(1, {
      prompt: 'Resuma a resposta',
      question: 'Como foi sua experiencia?',
      answer: 'Atendimento otimo',
    });
    expect(result).toEqual([
      { fieldId: 'field-1', answer: 'Resumo' },
      { fieldId: 'field-3', answer: 'Sugestao identificada' },
    ]);
    expect(logger.info).toHaveBeenNthCalledWith(1, {
      message: 'Sending response analysis request to Bedrock',
      companyId: 'company-123',
      formId: 'form-456',
      fieldId: 'field-1',
      bedrockInput: {
        analysisInstructions: 'Resuma a resposta',
        question: 'Como foi sua experiencia?',
        userAnswer: 'Atendimento otimo',
      },
    });
    expect(logger.info).toHaveBeenCalledTimes(2);
  });

  it('rejects unknown field IDs without invoking Bedrock', async () => {
    fileStoreGateway.getJsonFile.mockResolvedValue([
      {
        fieldId: 'field-1',
        label: 'Pergunta',
        fieldType: 'shortAnswer',
        aiAnalysis: { prompt: 'Analise', shouldAnalyse: true },
      },
    ]);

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
    fileStoreGateway.getJsonFile.mockResolvedValue([
      {
        fieldId: 'field-1',
        label: 'Pergunta',
        fieldType: 'shortAnswer',
        aiAnalysis: { prompt: 'Analise', shouldAnalyse: true },
      },
    ]);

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

  it('starts all requested AI analyses without batching them', async () => {
    const fields = Array.from({ length: 6 }, (_, index) => ({
      fieldId: `field-${index}`,
      label: `Question ${index}`,
      fieldType: 'shortAnswer' as const,
      aiAnalysis: { prompt: 'Analyze', shouldAnalyse: true },
    }));
    fileStoreGateway.getJsonFile.mockResolvedValue(fields);

    const resolveAnalyses: Array<(result: string) => void> = [];
    bedrockGateway.analyzeResponse.mockImplementation(() => new Promise<string>((resolve) => {
      resolveAnalyses.push(resolve);
    }));

    const useCase = new ProcessResponsesUseCase(fileStoreGateway, bedrockGateway, logger);
    const processing = useCase.execute({
      companyId: 'company-123',
      formId: 'form-456',
      answers: fields.map(({ fieldId }) => ({ fieldId, answer: 'Answer' })),
    });

    await vi.waitFor(() => {
      expect(bedrockGateway.analyzeResponse).toHaveBeenCalledTimes(6);
    });

    resolveAnalyses.forEach((resolve, index) => resolve(`Analysis ${index}`));
    await expect(processing).resolves.toHaveLength(6);
  });
});
