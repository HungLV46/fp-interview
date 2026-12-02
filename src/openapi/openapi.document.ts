import { createDocument } from 'zod-openapi';
import type { z } from 'zod';
import { PROBLEM_CONTENT_TYPE, problemDetailsSchema } from '../common/errors/problem-details';
import type { AppConfig } from '../config/app-config';
import {
  createSearchQuerySchema,
  facilityDetailsSchema,
  facilityIdParamsSchema,
  facilityPageSchema,
} from '../modules/facilities/http/facilities.schemas';
import { livenessSchema, readinessSchema } from '../modules/health/health.schemas';

const json = (schema: z.ZodType) => ({ 'application/json': { schema } });

const problem = (description: string) => ({
  description,
  content: { [PROBLEM_CONTENT_TYPE]: { schema: problemDetailsSchema } },
});

const errors = {
  400: problem('Invalid request parameters'),
  401: problem('Missing, malformed, invalid or expired bearer token'),
  429: problem('Rate limit exceeded; see Retry-After'),
  500: problem('Unexpected error'),
};

/**
 * Generated from the same zod schemas the pipes validate with, so the spec cannot drift from the
 * runtime checks. Contract tests additionally validate real responses against it.
 */
export type OpenApiDocument = ReturnType<typeof createDocument>;

export function buildOpenApiDocument(config: AppConfig): OpenApiDocument {
  return createDocument({
    openapi: '3.1.0',
    info: {
      title: 'Facility Search API',
      version: config.build.version,
      description: 'Search fitness facilities by name and amenities, and fetch facility details.',
    },
    servers: [{ url: '/' }],
    security: [{ bearerAuth: [] }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
    paths: {
      '/v1/facilities': {
        get: {
          operationId: 'searchFacilities',
          summary: 'Search facilities by name (typeahead) and filter by amenities',
          requestParams: { query: createSearchQuerySchema(config.search) },
          responses: {
            200: { description: 'A page of results', content: json(facilityPageSchema) },
            ...errors,
          },
        },
      },
      '/v1/facilities/{id}': {
        get: {
          operationId: 'getFacility',
          summary: 'Get facility details',
          requestParams: { path: facilityIdParamsSchema },
          responses: {
            200: { description: 'The facility', content: json(facilityDetailsSchema) },
            404: problem('No facility with this id'),
            ...errors,
          },
        },
      },
      '/metrics': {
        get: {
          operationId: 'metrics',
          tags: ['operations'],
          summary: 'Prometheus metrics (demo only)',
          description:
            'DEMO ONLY: this endpoint is documented here so reviewers can try it from the docs UI. ' +
            'It is not part of the public API contract and should not be listed in a production ' +
            'OpenAPI document. In production it must be unreachable from the internet: block it at ' +
            'the ingress or serve it on a separate internal port.',
          security: [],
          responses: {
            200: {
              description: 'Metrics in the Prometheus text exposition format',
              content: { 'text/plain': { schema: { type: 'string' } } },
            },
          },
        },
      },
      '/health/live': {
        get: {
          operationId: 'liveness',
          tags: ['operations'],
          security: [],
          responses: { 200: { description: 'Process is up', content: json(livenessSchema) } },
        },
      },
      '/health/ready': {
        get: {
          operationId: 'readiness',
          tags: ['operations'],
          security: [],
          responses: {
            200: { description: 'Ready to serve traffic', content: json(readinessSchema) },
            503: {
              description: 'Not ready (dependency down, schema outdated or draining)',
              content: json(readinessSchema),
            },
          },
        },
      },
    },
  });
}
