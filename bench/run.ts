/**
 * HTTP load benchmark against a running instance (see bench/README.md for the protocol).
 *   pnpm bench --label 100k --connections 50 --duration 20
 *
 * Percentiles are computed from every response time (autocannon only reports p90/p97.5, and
 * p95 is the target metric). Results are written to bench/results/ for committing.
 */
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import autocannon from 'autocannon';

interface Scenario {
  readonly name: string;
  readonly path: string;
}

const SCENARIOS: readonly Scenario[] = [
  { name: 'search · common word "fit"', path: '/v1/facilities?q=fit' },
  { name: 'search · single char "a"', path: '/v1/facilities?q=a' },
  { name: 'search · two words "city fitness"', path: '/v1/facilities?q=city%20fitness' },
  { name: 'search · no match', path: '/v1/facilities?q=zzqxv' },
  {
    name: 'search · max length q',
    path: `/v1/facilities?q=${encodeURIComponent('fitness '.repeat(13).slice(0, 100))}`,
  },
  { name: 'search · broad amenity filter', path: '/v1/facilities?amenities=Parking' },
  { name: 'search · q + 2 amenities', path: '/v1/facilities?q=gym&amenities=Pool,Sauna' },
  { name: 'details', path: '/v1/facilities/facility-0000001' },
];

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return Number.NaN;
  return (
    sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] ?? Number.NaN
  );
}

async function login(baseUrl: string): Promise<string> {
  const response = await fetch(`${baseUrl}/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'bench@example.com', password: 'bench' }),
  });
  if (!response.ok)
    throw new Error(`Login failed (${response.status}); is AUTH_MOCK_LOGIN_ENABLED=true?`);
  return ((await response.json()) as { accessToken: string }).accessToken;
}

async function runScenario(
  baseUrl: string,
  scenario: Scenario,
  token: string,
  connections: number,
  duration: number,
) {
  const samples: number[] = [];
  const result = await new Promise<autocannon.Result>((resolve, reject) => {
    const instance = autocannon(
      {
        url: `${baseUrl}${scenario.path}`,
        connections,
        duration,
        headers: { authorization: `Bearer ${token}` },
      },
      (error, finished) => {
        if (error !== null) reject(error instanceof Error ? error : new Error(String(error)));
        else resolve(finished);
      },
    );
    instance.on('response', (_client, _status, _bytes, responseTime) => samples.push(responseTime));
  });
  samples.sort((a, b) => a - b);
  return {
    scenario: scenario.name,
    requestsPerSec: Math.round(result.requests.average),
    p50: percentile(samples, 50),
    p95: percentile(samples, 95),
    p99: percentile(samples, 99),
    non2xx: result.non2xx,
    errors: result.errors,
  };
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      'base-url': { type: 'string', default: 'http://localhost:3000' },
      connections: { type: 'string', default: '50' },
      duration: { type: 'string', default: '20' },
      label: { type: 'string', default: 'local' },
    },
  });
  const baseUrl = values['base-url'];
  const connections = Number(values.connections);
  const duration = Number(values.duration);

  // Warm the token cache first: we measure search, not the mock's 100–500 ms verify (reported separately).
  const token = await login(baseUrl);
  await fetch(`${baseUrl}/v1/amenities`, { headers: { authorization: `Bearer ${token}` } });

  const results = [];
  for (const scenario of SCENARIOS) {
    console.log(`→ ${scenario.name}`);
    results.push(await runScenario(baseUrl, scenario, token, connections, duration));
  }
  console.table(results);

  const file = `bench/results/${new Date().toISOString().slice(0, 19).replaceAll(':', '')}-${values.label}.json`;
  await writeFile(
    file,
    JSON.stringify(
      {
        label: values.label,
        connections,
        durationSeconds: duration,
        node: process.version,
        results,
      },
      null,
      2,
    ),
  );
  console.log(`Saved ${file}`);
}

void main();
