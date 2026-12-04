import { z } from 'zod';

export const createProjectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'codeMin')
    .max(24, 'codeMax')
    .regex(/^[A-Z0-9-]+$/, 'codePattern'),
  name: z.string().trim().min(2, 'nameMin').max(180, 'nameMax'),
  clientOrganization: z.string().trim().min(2, 'clientMin').max(180, 'clientMax'),
  description: z.string().trim().max(5000).optional(),
  startDate: z.string().optional(),
  targetEndDate: z.string().optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2, 'nameMin').max(180, 'nameMax'),
  status: z.enum(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED']),
  description: z.string().trim().max(5000).optional(),
  targetEndDate: z.string().optional(),
});

export const milestoneSchema = z.object({
  title: z.string().trim().min(2, 'titleMin').max(180, 'titleMax'),
  description: z.string().trim().max(5000).optional(),
  status: z.enum(['PLANNED', 'IN_PROGRESS', 'COMPLETED']).optional(),
  dueDate: z.string().optional(),
  sortOrder: z.coerce.number().int().min(0),
});

export type CreateProjectFormValues = z.infer<typeof createProjectSchema>;
export type UpdateProjectFormValues = z.infer<typeof updateProjectSchema>;
export type MilestoneFormValues = z.infer<typeof milestoneSchema>;
