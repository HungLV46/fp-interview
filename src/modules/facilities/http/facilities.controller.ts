import { Controller, Get, Header, Inject, Injectable, Param, Query } from '@nestjs/common';
import { ZodValidationPipe } from '../../../common/validation/zod-validation.pipe';
import { SearchRateLimit } from '../../../common/rate-limit/rate-limit';
import { APP_CONFIG, type AppConfig } from '../../../config/app-config';
import { FacilitiesService } from '../application/facilities.service';
import {
  type AmenityListDto,
  createSearchQuerySchema,
  type FacilityDetailsDto,
  facilityIdParamsSchema,
  type FacilityPageDto,
  type SearchFacilitiesQuery,
} from './facilities.schemas';
import { toDetailsDto, toPageDto } from './facility.mapper';

/** Search limits come from config, so the pipe is built through DI rather than inline. */
@Injectable()
export class SearchQueryPipe extends ZodValidationPipe<ReturnType<typeof createSearchQuerySchema>> {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super(createSearchQuerySchema(config.search));
  }
}

/**
 * Thin HTTP adapter: validate → call service → map to DTO. No business logic.
 * Authentication is enforced globally (AuthGuard); nothing here can opt out by accident.
 */
@Controller({ path: 'facilities', version: '1' })
export class FacilitiesController {
  constructor(private readonly facilities: FacilitiesService) {}

  @Get()
  @SearchRateLimit()
  @Header('Cache-Control', 'private, max-age=30')
  async search(@Query(SearchQueryPipe) query: SearchFacilitiesQuery): Promise<FacilityPageDto> {
    const page = await this.facilities.search({
      query: query.q,
      amenities: query.amenities ?? [],
      limit: query.limit,
      cursor: query.cursor,
    });
    return toPageDto(page, query.limit);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, max-age=300')
  async getById(
    @Param(new ZodValidationPipe(facilityIdParamsSchema)) params: { id: string },
  ): Promise<FacilityDetailsDto> {
    return toDetailsDto(await this.facilities.getById(params.id));
  }
}

@Controller({ path: 'amenities', version: '1' })
export class AmenitiesController {
  constructor(private readonly facilities: FacilitiesService) {}

  /** Lets clients build filter UIs from the allowed values instead of hard-coding them. */
  @Get()
  @Header('Cache-Control', 'private, max-age=3600')
  async list(): Promise<AmenityListDto> {
    return { data: [...(await this.facilities.listAmenities())] };
  }
}
