import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { sanitizeRequestUrl } from '../http/sanitize-request-url.util';

type RequestWithUser = Request & {
  id?: string;
  startedAtNs?: bigint;
  user?: {
    id?: string;
    sub?: string;
    role?: string;
  };
};

@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RequestLoggingMiddleware.name);

  use(request: RequestWithUser, response: Response, next: NextFunction): void {
    const requestId =
      request.header('x-request-id') ||
      request.header('x-correlation-id') ||
      randomUUID();
    request.id = requestId;
    response.setHeader('x-request-id', requestId);

    const startedAt = process.hrtime.bigint();
    request.startedAtNs = startedAt;

    response.on('finish', () => {
      const durationMs =
        Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      const userId = request.user?.id ?? request.user?.sub ?? 'anonymous';
      const role = request.user?.role ?? 'guest';

      this.logger.log(
        JSON.stringify({
          requestId,
          method: request.method,
          url: sanitizeRequestUrl(request.originalUrl),
          status: response.statusCode,
          responseTimeMs: Math.round(durationMs),
          userId,
          role,
        }),
      );
    });

    next();
  }
}
