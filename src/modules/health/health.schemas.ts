import { z } from 'zod';

export const livenessSchema = z
  .object({
    status: z.literal('ok'),
    version: z.string(),
    commit: z.string(),
    uptimeSeconds: z.number().int(),
  })
  .meta({ id: 'Liveness' });

export const readinessSchema = z
  .object({
    status: z.enum(['ok', 'unavailable', 'draining']),
    checks: z.object({ database: z.enum(['up', 'down', 'outdated_schema', 'skipped']) }),
  })
  .meta({ id: 'Readiness' });

export type Liveness = z.infer<typeof livenessSchema>;
export type Readiness = z.infer<typeof readinessSchema>;
