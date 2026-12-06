import z from 'zod';
import { fieldOptionSchema, fieldTypeSchema } from './form.js';

export const formAiPromptSchema = z.string().max(3000, {
  message: 'AI prompt must be at most 3000 characters long.',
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
