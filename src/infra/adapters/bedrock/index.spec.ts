import { afterEach, describe, expect, it, vi } from 'vitest';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { mockClient } from 'aws-sdk-client-mock';
import { BedrockGateway } from './index.js';

const bedrockClientMock = mockClient(BedrockRuntimeClient);

describe('BedrockGateway', () => {
  afterEach(() => {
    bedrockClientMock.reset();
    vi.unstubAllEnvs();
  });

  it('sends the analysis prompt and returns the model text', async () => {
    vi.stubEnv('MODEL_ID', 'amazon.nova-micro-v1:0');
    bedrockClientMock.on(ConverseCommand).resolves({
      output: {
        message: {
          role: 'assistant',
          content: [{ text: 'Resposta analisada' }],
        },
      },
    });

    const gateway = new BedrockGateway();
    const result = await gateway.analyzeResponse({
      prompt: 'Resuma a resposta',
      question: 'Como foi?',
      answer: 'Foi excelente',
    });

    expect(result).toBe('Resposta analisada');
    const command = bedrockClientMock.commandCalls(ConverseCommand)[0]?.args[0];
    expect(command?.input).toMatchObject({
      modelId: 'amazon.nova-micro-v1:0',
      messages: [{
        role: 'user',
        content: [{
          text: JSON.stringify({
            analysisInstructions: 'Resuma a resposta',
            question: 'Como foi?',
            userAnswer: 'Foi excelente',
          }),
        }],
      }],
    });
  });
});
