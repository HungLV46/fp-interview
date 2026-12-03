import { z } from 'zod';
import { MEMBERSHIP_TYPES } from '../domain/authenticated-user';

export const loginRequestSchema = z
  .object({
    email: z
      .email()
      .max(254)
      .meta({ examples: ['jane@example.com'] }),
    password: z
      .string()
      .min(1)
      .max(128)
      .meta({ description: "Any value works; 'error' simulates a failed login." }),
  })
  .strict()
  .meta({ id: 'LoginRequest' });

export const loginResponseSchema = z
  .object({
    accessToken: z.string(),
    tokenType: z.literal('Bearer'),
    expiresAt: z.iso.datetime(),
    user: z.object({
      id: z.string(),
      email: z.string(),
      name: z.string(),
      membershipType: z.enum(MEMBERSHIP_TYPES),
    }),
  })
  .meta({ id: 'LoginResponse' });

export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type LoginResponse = z.infer<typeof loginResponseSchema>;
