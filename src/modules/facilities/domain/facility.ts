/** Domain model. Never serialized directly: the HTTP layer maps it to DTOs (facility.mapper.ts). */
export interface Facility {
  readonly id: string;
  readonly name: string;
  readonly address: string;
  /** Canonical amenity names, sorted. Named `facilities` in the source data; renamed for clarity. */
  readonly amenities: readonly string[];
  readonly updatedAt: Date;
}

/** The small projection returned by search: what a typeahead row needs, nothing more. */
export type FacilitySummary = Pick<Facility, 'id' | 'name' | 'address'>;
