/**
 * Deterministic synthetic dataset for benchmarks (same --seed ⇒ same file).
 *   pnpm seed:generate --count 100000
 *
 * Realistic on purpose: names reuse a small vocabulary ("Fitness", "Gym", suburbs), so common
 * queries like "fit" match a large share of rows — the worst case for search, unlike copying
 * the 100 sample records.
 */
import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import type { SourceFacility } from '../src/modules/facilities/infrastructure/facility-import';

const SAMPLE_FILE = 'fp-web-challenge/facility-search-api/assets/facilities.json';

const PREFIXES = [
  'City',
  'Harbour',
  'Urban',
  'Peak',
  'Iron',
  'Zenith',
  'Pulse',
  'Core',
  'Summit',
  'Metro',
  'Coastal',
  'Northside',
  'Southside',
  'Elite',
  'Prime',
  'Vital',
  'Active',
  'Bay',
  'River',
  'Park',
  'Café',
  'Élan',
  "Gold's",
  'Anytime',
];
const CORES = [
  'Fitness',
  'Gym',
  'Health Club',
  'Strength',
  'Wellness',
  'Athletics',
  'Training',
  'Performance',
  'Yoga',
  'Boxing',
  'CrossFit',
  'Pilates',
  'Aquatic Centre',
  'Lifting',
  'Fit',
];
const SUFFIXES = [
  '',
  '',
  '',
  'Central',
  'Express',
  'Studio',
  '& Co',
  '24/7',
  'Club',
  'Lab',
  'House',
  'Hub',
];
const STREETS = [
  'Market',
  'High',
  'George',
  'King',
  'Queen',
  'Collins',
  'Chapel',
  'Beach',
  'Station',
  'Victoria',
  'Church',
  'Park',
];
const STREET_TYPES = ['St', 'Rd', 'Ave', 'Pde', 'Ln'];
const SUBURBS = [
  { name: 'Sydney', state: 'NSW', postcode: '2000', lat: -33.8688, lng: 151.2093 },
  { name: 'Parramatta', state: 'NSW', postcode: '2150', lat: -33.815, lng: 151.0011 },
  { name: 'Bondi', state: 'NSW', postcode: '2026', lat: -33.8915, lng: 151.2767 },
  { name: 'Newtown', state: 'NSW', postcode: '2042', lat: -33.8978, lng: 151.1795 },
  { name: 'Chatswood', state: 'NSW', postcode: '2067', lat: -33.7969, lng: 151.1835 },
  { name: 'Melbourne', state: 'VIC', postcode: '3000', lat: -37.8136, lng: 144.9631 },
  { name: 'Richmond', state: 'VIC', postcode: '3121', lat: -37.8183, lng: 144.9984 },
  { name: 'St Kilda', state: 'VIC', postcode: '3182', lat: -37.8676, lng: 144.9801 },
  { name: 'Fitzroy', state: 'VIC', postcode: '3065', lat: -37.7986, lng: 144.9784 },
  { name: 'Brisbane', state: 'QLD', postcode: '4000', lat: -27.4698, lng: 153.0251 },
  { name: 'Perth', state: 'WA', postcode: '6000', lat: -31.9505, lng: 115.8605 },
  { name: 'Adelaide', state: 'SA', postcode: '5000', lat: -34.9285, lng: 138.6007 },
] as const;

/** mulberry32: tiny, fast, seedable PRNG. Not for crypto; perfect for reproducible fixtures. */
function prng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      count: { type: 'string', default: '100000' },
      seed: { type: 'string', default: '42' },
      out: { type: 'string' },
    },
  });
  const count = Number.parseInt(values.count, 10);
  if (!Number.isInteger(count) || count < 1) throw new Error('--count must be a positive integer');
  const out = values.out ?? `data/generated/facilities-${count}.json`;

  const random = prng(Number.parseInt(values.seed, 10));
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;
  const sample = JSON.parse(await readFile(SAMPLE_FILE, 'utf8')) as SourceFacility[];
  const amenities = [...new Set(sample.flatMap((facility) => facility.facilities))].sort();

  await mkdir(dirname(out), { recursive: true });
  const stream = createWriteStream(out);
  const write = async (chunk: string) => {
    if (!stream.write(chunk)) await once(stream, 'drain');
  };

  await write('[\n');
  for (let index = 0; index < count; index += 1) {
    const suburb = pick(SUBURBS);
    const parts = [pick(PREFIXES), pick(CORES), random() < 0.3 ? suburb.name : pick(SUFFIXES)];
    const facility: SourceFacility = {
      id: `facility-${String(index + 1).padStart(7, '0')}`,
      name: parts.filter((part) => part !== '').join(' '),
      address: `${1 + Math.floor(random() * 999)} ${pick(STREETS)} ${pick(STREET_TYPES)}, ${suburb.name}, ${suburb.state} ${suburb.postcode}`,
      location: {
        latitude: Number((suburb.lat + (random() - 0.5) * 0.1).toFixed(6)),
        longitude: Number((suburb.lng + (random() - 0.5) * 0.1).toFixed(6)),
      },
      facilities: amenities.filter(() => random() < 0.15),
    };
    await write(`${JSON.stringify(facility)}${index < count - 1 ? ',' : ''}\n`);
  }
  await write(']\n');
  stream.end();
  await once(stream, 'finish');
  console.log(`Wrote ${count} facilities to ${out}`);
}

void main();
