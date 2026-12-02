import { describe, expect, it, vi } from 'vitest';
import { NotFoundError, ValidationError } from '../../../common/errors/domain-errors';
import type { Facility } from '../domain/facility';
import { FacilitySearch } from '../domain/facility-search';
import { FacilitiesService } from './facilities.service';

class FakeFacilitySearch extends FacilitySearch {
  readonly search = vi.fn(() => Promise.resolve({ items: [], nextCursor: null }));
  readonly findById = vi.fn<(id: string) => Promise<Facility | null>>(() => Promise.resolve(null));
  readonly listAmenities = vi.fn(() => Promise.resolve(['Olympic Pool', 'Pool', 'Sauna']));
}

const criteria = { query: 'city', amenities: [], limit: 20, cursor: undefined };

describe('FacilitiesService', () => {
  it('resolves amenities case-insensitively to canonical names, deduplicated', async () => {
    const port = new FakeFacilitySearch();

    await new FacilitiesService(port).search({ ...criteria, amenities: ['pool', 'SAUNA', 'Pool'] });

    expect(port.search).toHaveBeenCalledWith({ ...criteria, amenities: ['Pool', 'Sauna'] });
  });

  it('normalizes the query before it reaches the port', async () => {
    const port = new FakeFacilitySearch();

    await new FacilitiesService(port).search({ ...criteria, query: "  CAFÉ O'Brien's " });

    expect(port.search).toHaveBeenCalledWith({ ...criteria, query: 'cafe obriens' });
  });

  it('returns an empty page without querying when the query is only punctuation', async () => {
    const port = new FakeFacilitySearch();

    const page = await new FacilitiesService(port).search({ ...criteria, query: '%.*' });

    expect(page).toEqual({ items: [], nextCursor: null });
    expect(port.search).not.toHaveBeenCalled();
  });

  it('browses when there is no query', async () => {
    const port = new FakeFacilitySearch();

    await new FacilitiesService(port).search({ ...criteria, query: undefined });

    expect(port.search).toHaveBeenCalledWith({ ...criteria, query: undefined });
  });

  it('rejects unknown amenities instead of silently returning nothing', async () => {
    const service = new FacilitiesService(new FakeFacilitySearch());

    await expect(service.search({ ...criteria, amenities: ['Saunna'] })).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it('skips the amenity lookup when no filter is given', async () => {
    const port = new FakeFacilitySearch();

    await new FacilitiesService(port).search(criteria);

    expect(port.listAmenities).not.toHaveBeenCalled();
  });

  it('throws NotFoundError for an unknown id', async () => {
    await expect(
      new FacilitiesService(new FakeFacilitySearch()).getById('nope'),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
