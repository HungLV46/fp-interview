import { Global, Module } from '@nestjs/common';
import { HttpObservability } from './http-observability';
import { MetricsController } from './metrics.controller';
import { Metrics } from './metrics';

@Global()
@Module({
  controllers: [MetricsController],
  providers: [Metrics, HttpObservability],
  exports: [Metrics],
})
export class ObservabilityModule {}
