import z from 'zod';

const answerValueSchema = z.union([
  z.string().max(500),
  z.array(z.string().max(500)).min(1).max(5)
    .refine((values) => values.reduce((total, value) => total + value.length, 0) <= 500),
]);

export const submitResponseSchema = z.object({
  responseId: z.string().uuid(),
  iaAnalysis: z.string().max(1000).default(''),
  answers: z.array(z.object({
    fieldId: z.string().min(1).max(128),
    answer: answerValueSchema,
  })).min(1).max(100).superRefine((answers, context) => {
    const fieldIds = answers.map(({ fieldId }) => fieldId);
    if (new Set(fieldIds).size !== fieldIds.length) {
      context.addIssue({ code: 'custom', path: [], message: 'Each fieldId can only be submitted once' });
    }
  }),
  consent: z.object({
    accepted: z.literal(true),
    noticeVersion: z.string().min(1).max(100),
    noticeText: z.string().min(1).max(10000),
  }).optional(),
  companyCnpj: z.string().regex(/^\d{14}$/, { message: 'CNPJ must be 14 digits long.' }).optional(),
  signer: z.object({
    fullName: z.string().trim().min(1).max(200),
    cpf: z.string().regex(/^\d{11}$/, { message: 'CPF must be 11 digits long.' }),
    birthDate: z.string().min(1).max(10),
  }).optional(),
  answersConfirmed: z.literal(true).optional(),
});

export const submitResponsePathSchema = z.object({
  companyId: z.string().min(1),
  customerId: z.string().min(1),
  formId: z.string().min(1),
});
