import type { Params } from 'nestjs-pino';
import type { AppConfig } from '../../config/app-config';

/**
 * Structured JSON logs. Access logging is done by our own Fastify hook (http-observability.ts)
 * so it can record the route *template* instead of the raw URL (no search terms or ids in logs).
 */
export function buildLoggerOptions(config: AppConfig): Params {
  return {
    pinoHttp: {
      level: config.log.level,
      autoLogging: false,
      // Defense in depth: nothing should log headers, but if anything does, credentials are masked.
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'res.headers["set-cookie"]',
          '*.token',
          '*.password',
        ],
        censor: '[REDACTED]',
      },
      serializers: {
        req: (req: { id?: string; method?: string }) => ({ id: req.id, method: req.method }),
      },
      base: { service: 'facility-search-api', version: config.build.version },
      ...(config.env === 'development'
        ? { transport: { target: 'pino-pretty', options: { singleLine: true } } }
        : {}),
    },
  };
}
