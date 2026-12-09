import z from 'zod';
import { fieldOptionSchema, fieldTypeSchema } from './form.js';

export const formAiPromptSchema = z.object({
  prompt: z.string().max(3000, {
    message: 'O prompt deve ter no máximo 3000 caracteres',
  }),
  enabled: z.boolean(),
});

export const formFieldContentSchema = z.object({
  label: z.string(),
  description: z.string().optional(),
  fieldType: fieldTypeSchema,
  fieldId: z.string(),
  options: z.array(fieldOptionSchema).optional(),
  aiAnalysis: z.object({
    shouldAnalyse: z.boolean(),
  }),
});

export const formFieldsContentSchema = z.object({
  fields: z.array(formFieldContentSchema),
  aiPrompt: formAiPromptSchema,
});

export type FormFieldsContent = z.infer<typeof formFieldsContentSchema>;
