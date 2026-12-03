import { type BeforeApplicationShutdown, Injectable } from '@nestjs/common';

/**
 * Flipped on SIGTERM, before the server stops accepting connections: readiness starts failing
 * so the load balancer drains this replica while in-flight requests complete.
 */
@Injectable()
export class ShutdownState implements BeforeApplicationShutdown {
  private draining = false;

  get isDraining(): boolean {
    return this.draining;
  }

  beforeApplicationShutdown(): void {
    this.draining = true;
  }
}
