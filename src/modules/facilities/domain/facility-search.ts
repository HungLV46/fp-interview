import type { Facility, FacilitySummary } from './facility';

export interface SearchCriteria {
  /** Already normalized with `normalizeSearchText` (the service does it); undefined = browse all. Never empty. */
  readonly query: string | undefined;
  /** Canonical amenity names. OR semantics: a facility must have at least one of them (ADR-0009). */
  readonly amenities: readonly string[];
  readonly limit: number;
  /** Opaque keyset cursor issued by a previous page of the *same* criteria. */
  readonly cursor: string | undefined;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
}

/**
 * Port: everything the application needs from storage/search.
 * Abstract class (not interface) so it doubles as the Nest DI token.
 *
 * Implementations: PostgresFacilitySearch (B-tree prefix match). Planned: OpenSearch (ADR-0003).
 * Methods are async even where an in-memory fake could be sync, so the contract survives real I/O.
 */
export abstract class FacilitySearch {
  /** Names starting with the query, ordered by normalized name then id (deterministic). */
  abstract search(criteria: SearchCriteria): Promise<Page<FacilitySummary>>;

  abstract findById(id: string): Promise<Facility | null>;

  /** Canonical amenity names, sorted. Small, slow-changing: safe to cache. */
  abstract listAmenities(): Promise<readonly string[]>;
}
