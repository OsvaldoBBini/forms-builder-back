import type { FormFieldsContent } from '../form/formContent.js';

export interface FormResponseAnswer {
  fieldId: string;
  answer: string | string[];
}

export interface FormResponseRecord {
  PK: string;
  SK: string;
  entityType: 'FORM_RESPONSE';
  companyId: string;
  customerId: string;
  formId: string;
  responseId: string;
  companyCnpj: string;
  answers: FormResponseAnswer[];
  noticeVersion: string;
  consentAcceptedAt: string;
  signerName: string;
  signerCpf: string;
  signerBirthDate: string;
  answersConfirmedAt: string;
  signedAt: string;
  operatorUserId: string;
  snapshotKey: string;
  snapshotSha256: string;
  pdfKey: string;
  pdfSha256: string;
  signatureKey: string;
  signatureSha256: string;
}

export interface FormResponseSnapshot {
  companyId: string;
  customerId: string;
  formId: string;
  responseId: string;
  form: FormFieldsContent['fields'];
  answers: FormResponseAnswer[];
  companyCnpj: string;
  consent: {
    noticeVersion: string;
    noticeText: string;
    accepted: true;
    acceptedAt: string;
  };
  signer: {
    fullName: string;
    cpf: string;
    birthDate: string;
    answersConfirmed: true;
    answersConfirmedAt: string;
    signedAt: string;
    operatorUserId: string;
  };
  files: {
    pdfKey: string;
    pdfSha256: string;
    signatureKey: string;
    signatureSha256: string;
  };
}
