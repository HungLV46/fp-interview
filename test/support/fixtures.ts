import type { SourceFacility } from '../../src/modules/facilities/infrastructure/facility-import';

/** A few real records from assets/facilities.json, plus edge cases the sample data lacks. */
export const FACILITIES: readonly SourceFacility[] = [
  {
    id: 'facility-001',
    name: 'City Fitness Central',
    address: '123 Market St, Sydney, NSW 2000',
    location: { latitude: -33.8703, longitude: 151.208 },
    facilities: ['Pool', 'Sauna', '24/7 Access', 'Yoga Classes'],
  },
  {
    id: 'facility-002',
    name: 'Suburban Strength & Co',
    address: '456 High St, Parramatta, NSW 2150',
    location: { latitude: -33.815, longitude: 151.0031 },
    facilities: ['Free Weights', '24/7 Access', 'Parking'],
  },
  {
    id: 'facility-900',
    name: 'Café Électrique Gym',
    address: '1 Rue St, Melbourne, VIC 3000',
    location: { latitude: -37.8136, longitude: 144.9631 },
    facilities: ['Olympic Pool'],
  },
];
