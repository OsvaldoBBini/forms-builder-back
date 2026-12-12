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
  companyCnpj?: string;
  noticeVersion?: string;
  consentAcceptedAt?: string;
  signerName?: string;
  signerCpf?: string;
  signerBirthDate?: string;
  answersConfirmedAt?: string;
  signedAt: string;
  operatorUserId: string;
  snapshotKey: string;
  snapshotSha256: string;
  pdfKey: string;
  pdfSha256: string;
  signatureKey?: string;
  signatureSha256?: string;
}

export type NewFormResponseRecord = Omit<FormResponseRecord, 'PK' | 'SK'>;

export interface FormResponseListItem {
  responseId: string;
  formId: string;
  signedAt: string;
}

export interface FormResponseSnapshot {
  companyId: string;
  customerId: string;
  formId: string;
  responseId: string;
  form: FormFieldsContent['fields'];
  answers: FormResponseAnswer[];
  iaAnalysis: string;
  companyCnpj?: string;
  consent?: {
    noticeVersion: string;
    noticeText: string;
    accepted: true;
    acceptedAt: string;
  };
  signer?: {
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
    signatureKey?: string;
    signatureSha256?: string;
  };
}

export interface FormResponseViewDto {
  responseId: string;
  formId: string;
  companyCnpj?: string;
  fields: FormFieldsContent['fields'];
  answers: FormResponseAnswer[];
  iaAnalysis: string;
  consent?: FormResponseSnapshot['consent'];
  signer?: Omit<NonNullable<FormResponseSnapshot['signer']>, 'signedAt'>;
  signedAt: string;
  files: {
    pdfSha256: string;
    signatureSha256?: string;
  };
  snapshotSha256: string;
}
