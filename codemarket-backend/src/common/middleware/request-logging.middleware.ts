import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { DatabaseObservabilityService } from '../database/database-observability.service';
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

  constructor(
    private readonly databaseObservability: DatabaseObservabilityService,
  ) {}

  use(request: RequestWithUser, response: Response, next: NextFunction): void {
    const requestId = safeRequestId(
      request.header('x-request-id') || request.header('x-correlation-id'),
    );
    request.id = requestId;
    response.setHeader('x-request-id', requestId);

    const startedAt = process.hrtime.bigint();
    request.startedAtNs = startedAt;
    const databaseContext =
      this.databaseObservability.createRequestContext(requestId);

    response.on('finish', () => {
      const durationMs =
        Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      const userId = request.user?.id ?? request.user?.sub ?? 'anonymous';
      const role = request.user?.role ?? 'guest';
      const databaseSummary = this.databaseObservability.summarizeRequest(
        databaseContext,
        {
          route: requestRoute(request),
          method: request.method,
          status: response.statusCode,
          durationMs,
        },
      );

      this.logger.log(
        JSON.stringify({
          event: databaseSummary?.event ?? 'http_request_completed',
          requestId,
          method: request.method,
          route: requestRoute(request),
          url: sanitizeRequestUrl(request.originalUrl),
          status: response.statusCode,
          responseTimeMs: Math.round(durationMs),
          userId,
          role,
          ...(databaseSummary
            ? {
                operation: databaseSummary.operation,
                dbQueryCount: databaseSummary.dbQueryCount,
                dbDurationMs: databaseSummary.dbDurationMs,
                transactionCount: databaseSummary.transactionCount,
                transactionDurationMs: databaseSummary.transactionDurationMs,
                transactions: databaseSummary.transactions,
                slowRequest: databaseSummary.slowRequest,
                slowOperationCount: databaseSummary.slowOperationCount,
                slowOperations: databaseSummary.slowOperations,
                cache: databaseSummary.cache,
                dbErrors: databaseSummary.errors,
              }
            : {}),
        }),
      );
    });

    this.databaseObservability.runWithRequest(databaseContext, next);
  }
}

function safeRequestId(candidate?: string): string {
  const value = candidate?.trim();
  return value && value.length <= 128 && /^[a-z0-9._:-]+$/i.test(value)
    ? value
    : randomUUID();
}

function requestRoute(request: Request): string {
  const route = request.route as { path?: unknown } | undefined;
  if (typeof route?.path !== 'string') return 'unmatched';
  return route.path.startsWith('/api') ? route.path : `/api${route.path}`;
}
