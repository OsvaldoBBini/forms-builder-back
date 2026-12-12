import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent, Context } from 'aws-lambda';
import { handler } from './handler.js';

const { mockDatabaseGateway, mockFileStoreGateway, mockAuthorizeFormAccess } = vi.hoisted(() => ({
  mockDatabaseGateway: {
    get: vi.fn(),
    putIfAbsent: vi.fn(),
  },
  mockFileStoreGateway: {
    bucketName: 'test-bucket',
    getJsonFile: vi.fn(),
    getObjectMetadata: vi.fn(),
    getBinaryFile: vi.fn(),
    storeBinaryFile: vi.fn(),
    storeJsonFile: vi.fn(),
    deleteFile: vi.fn(),
    createPresignedUploadUrl: vi.fn(),
  },
  mockAuthorizeFormAccess: vi.fn(),
}));

vi.mock('../../../adapters/database/index.js', () => ({
  databaseGateway: mockDatabaseGateway,
}));

vi.mock('../../../adapters/fileStore/index.js', () => ({
  formResponseFileStoreGateway: mockFileStoreGateway,
}));

vi.mock('../../../utils/authorization/resourceAuthorization.js', () => ({
  authorizeFormAccess: mockAuthorizeFormAccess,
}));

describe('submit response handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthorizeFormAccess.mockResolvedValue({ companyId: 'company-123', formId: 'form-789' });
    mockDatabaseGateway.get.mockResolvedValue({
      companyId: 'company-123',
      customerId: 'customer-456',
      fullName: 'Paciente Teste',
      email: null,
      cpf: '12345678901',
      phoneNumber: '11987654321',
      birthDate: '01/01/1990',
    });
    mockDatabaseGateway.putIfAbsent.mockResolvedValue(undefined);
    mockFileStoreGateway.getJsonFile.mockResolvedValue({
      fields: [{
        fieldId: 'field-1',
        label: 'Como está?',
        fieldType: 'shortAnswer',
        aiAnalysis: { shouldAnalyse: false },
      }, {
        fieldId: 'signature',
        label: 'Assinatura',
        fieldType: 'signature',
        aiAnalysis: { shouldAnalyse: false },
      }],
      aiPrompt: { prompt: '', enabled: false },
    });
    mockFileStoreGateway.getObjectMetadata.mockImplementation(async (key: string) => ({
      contentLength: 8,
      contentType: key.endsWith('signed.pdf') ? 'application/pdf' : 'image/png',
    }));
    mockFileStoreGateway.getBinaryFile.mockImplementation(async (key: string) =>
      key.endsWith('signed.pdf')
        ? new TextEncoder().encode('%PDF-1.7')
        : new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]));
  });

  it('saves the signed response for the authorized customer', async () => {
    const event = {
      pathParameters: {
        companyId: 'company-123',
        customerId: 'customer-456',
        formId: 'form-789',
      },
      requestContext: { authorizer: { jwt: { claims: { sub: 'operator-123' } } } },
      body: JSON.stringify({
        responseId: '5b2bf65d-690f-41c5-862a-3ca80a5c7621',
        answers: [{ fieldId: 'field-1', answer: 'Bem' }],
        consent: { accepted: true, noticeVersion: '2026-12', noticeText: 'Aviso' },
        companyCnpj: '12345678000195',
        signer: {
          fullName: 'Paciente Teste',
          cpf: '12345678901',
          birthDate: '31/02/2001',
        },
        answersConfirmed: true,
      }),
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event, {} as Context);

    expect(response.statusCode).toBe(201);
    expect(JSON.parse(response.body).data.responseId).toBe('5b2bf65d-690f-41c5-862a-3ca80a5c7621');
    expect(mockAuthorizeFormAccess).toHaveBeenCalledWith(event, 'company-123', 'form-789');
    expect(mockDatabaseGateway.putIfAbsent).toHaveBeenCalledWith(expect.objectContaining({
      PK: 'COMPANY#company-123#CUSTOMER#customer-456#RESPONSES',
      companyCnpj: '12345678000195',
      signerCpf: '12345678901',
      signerBirthDate: '31/02/2001',
      operatorUserId: 'operator-123',
    }));
    const snapshotCall = mockFileStoreGateway.storeJsonFile.mock.calls[0];
    expect(snapshotCall).toBeDefined();
    if (!snapshotCall) throw new Error('Expected the response snapshot to be stored');
    expect(JSON.parse(snapshotCall[1]).iaAnalysis).toBe('');
  });

  it('rejects malformed or incomplete request data', async () => {
    const event = {
      pathParameters: {
        companyId: 'company-123',
        customerId: 'customer-456',
        formId: 'form-789',
      },
      requestContext: { authorizer: { jwt: { claims: { sub: 'operator-123' } } } },
      body: JSON.stringify({ responseId: 'not-a-uuid' }),
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event, {} as Context);

    expect(response.statusCode).toBe(422);
    expect(mockDatabaseGateway.putIfAbsent).not.toHaveBeenCalled();
  });

  it.each([
    { companyCnpj: 'invalid', signerCpf: '12345678901' },
    { companyCnpj: '12345678000195', signerCpf: 'invalid' },
  ])('rejects invalid CPF or CNPJ formats', async ({ companyCnpj, signerCpf }) => {
    const event = {
      pathParameters: {
        companyId: 'company-123',
        customerId: 'customer-456',
        formId: 'form-789',
      },
      requestContext: { authorizer: { jwt: { claims: { sub: 'operator-123' } } } },
      body: JSON.stringify({
        responseId: '5b2bf65d-690f-41c5-862a-3ca80a5c7621',
        answers: [{ fieldId: 'field-1', answer: 'Bem' }],
        consent: { accepted: true, noticeVersion: '2026-12', noticeText: 'Aviso' },
        companyCnpj,
        signer: {
          fullName: 'Paciente Teste',
          cpf: signerCpf,
          birthDate: '23/05/2001',
        },
        answersConfirmed: true,
      }),
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event, {} as Context);

    expect(response.statusCode).toBe(422);
    expect(mockDatabaseGateway.putIfAbsent).not.toHaveBeenCalled();
  });

  it('rejects birth dates longer than ten characters', async () => {
    const event = {
      pathParameters: {
        companyId: 'company-123',
        customerId: 'customer-456',
        formId: 'form-789',
      },
      requestContext: { authorizer: { jwt: { claims: { sub: 'operator-123' } } } },
      body: JSON.stringify({
        responseId: '5b2bf65d-690f-41c5-862a-3ca80a5c7621',
        answers: [{ fieldId: 'field-1', answer: 'Bem' }],
        consent: { accepted: true, noticeVersion: '2026-12', noticeText: 'Aviso' },
        companyCnpj: '12345678000195',
        signer: {
          fullName: 'Paciente Teste',
          cpf: '12345678901',
          birthDate: '12345678901',
        },
        answersConfirmed: true,
      }),
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event, {} as Context);

    expect(response.statusCode).toBe(422);
    expect(mockDatabaseGateway.putIfAbsent).not.toHaveBeenCalled();
  });

  it('accepts and stores a response without consent or signature when the form has no signature field', async () => {
    mockFileStoreGateway.getJsonFile.mockResolvedValue({
      fields: [{
        fieldId: 'field-1',
        label: 'Como está?',
        fieldType: 'shortAnswer',
        aiAnalysis: { shouldAnalyse: false },
      }],
      aiPrompt: { prompt: '', enabled: false },
    });
    const event = {
      pathParameters: {
        companyId: 'company-123',
        customerId: 'customer-456',
        formId: 'form-789',
      },
      requestContext: { authorizer: { jwt: { claims: { sub: 'operator-123' } } } },
      body: JSON.stringify({
        responseId: '5b2bf65d-690f-41c5-862a-3ca80a5c7621',
        answers: [{ fieldId: 'field-1', answer: 'Bem' }],
      }),
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event, {} as Context);

    expect(response.statusCode).toBe(201);
    expect(mockDatabaseGateway.putIfAbsent).toHaveBeenCalledWith(expect.not.objectContaining({
      signatureKey: expect.anything(),
      noticeVersion: expect.anything(),
      signerName: expect.anything(),
    }));
    expect(mockFileStoreGateway.getObjectMetadata).toHaveBeenCalledOnce();
    const snapshotCall = mockFileStoreGateway.storeJsonFile.mock.calls[0];
    expect(snapshotCall).toBeDefined();
    if (!snapshotCall) throw new Error('Expected the response snapshot to be stored');
    expect(JSON.parse(snapshotCall[1])).not.toHaveProperty('consent');
  });
});
