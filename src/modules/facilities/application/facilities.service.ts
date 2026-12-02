import { Injectable } from '@nestjs/common';
import { NotFoundError, ValidationError } from '../../../common/errors/domain-errors';
import { normalizeSearchText } from '../domain/search-text';
import type { Facility, FacilitySummary } from '../domain/facility';
import { FacilitySearch, type Page, type SearchCriteria } from '../domain/facility-search';

/**
 * Use cases. Depends on the port only; knows nothing about HTTP, Nest request objects or SQL.
 * Future authorization (e.g. membership-tier visibility) belongs here, not in controllers.
 */
@Injectable()
export class FacilitiesService {
  constructor(private readonly facilities: FacilitySearch) {}

  async search(criteria: SearchCriteria): Promise<Page<FacilitySummary>> {
    const amenities = await this.resolveAmenities(criteria.amenities);
    const query = criteria.query === undefined ? undefined : normalizeSearchText(criteria.query);
    // Punctuation-only input ("%", ".*") has nothing to match; browsing everything would be surprising.
    if (query === '') return { items: [], nextCursor: null };
    return this.facilities.search({ ...criteria, query, amenities });
  }

  async getById(id: string): Promise<Facility> {
    const facility = await this.facilities.findById(id);
    if (facility === null) throw new NotFoundError('Facility', id);
    return facility;
  }

  /**
   * Case-insensitive match to canonical names. Unknown amenities are a 400, not an empty result:
   * a typo ("Saunna") silently returning nothing is worse UX than a clear error.
   */
  private async resolveAmenities(requested: readonly string[]): Promise<string[]> {
    if (requested.length === 0) return [];
    const canonical = new Map(
      (await this.facilities.listAmenities()).map((name) => [name.toLowerCase(), name]),
    );

    const resolved = requested.map((name) => canonical.get(name.toLowerCase()));
    const unknown = requested.filter((_, index) => resolved[index] === undefined);
    if (unknown.length > 0) {
      throw new ValidationError([
        { path: 'amenities', message: `Unknown amenities: ${unknown.join(', ')}` },
      ]);
    }
    return [...new Set(resolved.filter((name) => name !== undefined))];
  }
}
