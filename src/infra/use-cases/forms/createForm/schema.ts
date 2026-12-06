import z from 'zod';
import {
  formAiPromptSchema,
  formFieldContentSchema,
} from '../../../domain/entities/form/formContent.js';

export const createFormSchema = z.object({
  formName: z.string()
    .min(2, { message: 'Form name must be at least 2 characters long.' })
    .max(20, { message: 'Form name must be at most 20 characters long.' }),
  aiPrompt: formAiPromptSchema,
  fields: z.array(formFieldContentSchema),
});

export type CreateFormInput = z.infer<typeof createFormSchema>;
