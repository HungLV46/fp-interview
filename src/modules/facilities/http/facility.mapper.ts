import type { Facility, FacilitySummary } from '../domain/facility';
import type { Page } from '../domain/facility-search';
import type { FacilityDetailsDto, FacilityPageDto, FacilitySummaryDto } from './facilities.schemas';

/** Explicit field-by-field mapping: adding a column to the domain never leaks it into the API. */
export function toSummaryDto(facility: FacilitySummary): FacilitySummaryDto {
  return { id: facility.id, name: facility.name, address: facility.address };
}

export function toPageDto(page: Page<FacilitySummary>, limit: number): FacilityPageDto {
  return {
    data: page.items.map(toSummaryDto),
    page: { limit, nextCursor: page.nextCursor, hasMore: page.nextCursor !== null },
  };
}

export function toDetailsDto(facility: Facility): FacilityDetailsDto {
  return {
    id: facility.id,
    name: facility.name,
    address: facility.address,
    amenities: [...facility.amenities],
    location: { latitude: facility.location.latitude, longitude: facility.location.longitude },
  };
}
