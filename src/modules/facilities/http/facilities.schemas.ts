import { z } from 'zod';
import type { AppConfig } from '../../../config/app-config';

export const facilityIdSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,63}$/, 'Invalid facility id')
  .meta({ id: 'FacilityId', examples: ['facility-001'] });

export const facilityIdParamsSchema = z.object({ id: facilityIdSchema });

const MAX_QUERY_LENGTH = 100;
const MAX_AMENITIES = 10;

/** Accepts `amenities=Pool,Sauna` and `amenities=Pool&amenities=Sauna`; normalizes to a de-duplicated list. */
const amenitiesParam = z
  .union([z.string(), z.array(z.string())])
  .transform((value) => (Array.isArray(value) ? value : [value]).flatMap((part) => part.split(',')))
  .transform((names) => [
    ...new Set(names.map((name) => name.trim()).filter((name) => name.length > 0)),
  ])
  .pipe(z.array(z.string().max(50)).max(MAX_AMENITIES))
  .meta({
    description: `Comma-separated amenity names (exact match, case-insensitive). AND semantics. Max ${MAX_AMENITIES}.`,
    examples: ['Pool,Sauna'],
  });

/**
 * Unknown parameters are rejected (strict): a client typo like `?query=` silently returning
 * everything is a bug that is hard to notice from the outside.
 */
export function createSearchQuerySchema(limits: AppConfig['search']) {
  return z
    .object({
      q: z
        .string()
        .trim()
        .min(1)
        .max(MAX_QUERY_LENGTH)
        .optional()
        .meta({
          description: 'Partial facility name. Case- and accent-insensitive.',
          examples: ['city'],
        }),
      amenities: amenitiesParam.optional(),
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(limits.maxLimit)
        .default(limits.defaultLimit)
        .meta({ description: `Page size, 1–${limits.maxLimit}.` }),
      cursor: z
        .string()
        .max(512)
        .regex(/^[\w-]+$/)
        .optional()
        .meta({
          description:
            'Opaque cursor from `page.nextCursor`. Only valid with the same q and amenities.',
        }),
    })
    .strict();
}

export type SearchFacilitiesQuery = z.infer<ReturnType<typeof createSearchQuerySchema>>;

export const facilitySummarySchema = z
  .object({ id: facilityIdSchema, name: z.string(), address: z.string() })
  .meta({
    id: 'FacilitySummary',
    examples: [
      {
        id: 'facility-001',
        name: 'City Fitness Central',
        address: '123 Market St, Sydney, NSW 2000',
      },
    ],
  });

export const facilityPageSchema = z
  .object({
    data: z.array(facilitySummarySchema),
    page: z.object({
      limit: z.number().int(),
      nextCursor: z.string().nullable().meta({ description: 'Null on the last page.' }),
      hasMore: z.boolean(),
    }),
  })
  .meta({ id: 'FacilityPage' });

export const facilityDetailsSchema = z
  .object({
    id: facilityIdSchema,
    name: z.string(),
    address: z.string(),
    amenities: z.array(z.string()),
    location: z.object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    }),
  })
  .meta({
    id: 'FacilityDetails',
    examples: [
      {
        id: 'facility-001',
        name: 'City Fitness Central',
        address: '123 Market St, Sydney, NSW 2000',
        amenities: ['24/7 Access', 'Pool', 'Sauna', 'Yoga Classes'],
        location: { latitude: -33.8703, longitude: 151.208 },
      },
    ],
  });

export const amenityListSchema = z
  .object({ data: z.array(z.string()) })
  .meta({ id: 'AmenityList' });

export type FacilitySummaryDto = z.infer<typeof facilitySummarySchema>;
export type FacilityPageDto = z.infer<typeof facilityPageSchema>;
export type FacilityDetailsDto = z.infer<typeof facilityDetailsSchema>;
export type AmenityListDto = z.infer<typeof amenityListSchema>;
