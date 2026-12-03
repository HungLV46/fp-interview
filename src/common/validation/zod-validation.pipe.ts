import { type PipeTransform } from '@nestjs/common';
import { type z } from 'zod';
import { type FieldIssue, ValidationError } from '../errors/domain-errors';

export function toFieldIssues(error: z.ZodError): FieldIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join('.') || '(root)',
    message: issue.message,
  }));
}

/**
 * Validates `unknown` input at the HTTP boundary and narrows it to the schema's output type.
 * Usage: `@Query(new ZodValidationPipe(schema))`. The schema is the single source of truth
 * for the runtime check, the TypeScript type (`z.infer`) and the OpenAPI document.
 */
export class ZodValidationPipe<TSchema extends z.ZodType> implements PipeTransform<
  unknown,
  z.output<TSchema>
> {
  constructor(private readonly schema: TSchema) {}

  transform(value: unknown): z.output<TSchema> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new ValidationError(toFieldIssues(result.error));
    }
    return result.data;
  }
}
