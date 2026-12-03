import { type ArgumentsHost, Catch, type ExceptionFilter, Logger } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { PROBLEM_CONTENT_TYPE, toProblemResponse } from './problem-details';

/** Catches everything, so no error can escape with Nest's or Fastify's default body. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();

    const { problem, headers, isServerFault } = toProblemResponse(exception, {
      instance: request.url,
      requestId: request.id,
    });

    if (isServerFault) {
      this.logger.error({ err: exception, requestId: request.id }, 'request failed');
    }

    void reply.status(problem.status).headers(headers).type(PROBLEM_CONTENT_TYPE).send(problem);
  }
}
