import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { sanitizeRequestUrl } from '../http/sanitize-request-url.util';
import { translateErrorMessage } from '../i18n/error-message.util';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { id?: string }>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = exception instanceof HttpException ? exception.getResponse() : null;
    const rawMessage =
      typeof body === 'object' && body && 'message' in body
        ? (body as { message: string | string[] }).message
        : exception instanceof Error
          ? exception.message
          : 'Internal server error';
    const message = translateErrorMessage(rawMessage, status);
    const code =
      typeof body === 'object' &&
      body &&
      'code' in body &&
      typeof (body as { code?: unknown }).code === 'string'
        ? (body as { code: string }).code
        : undefined;
    const maintenance =
      code === 'MAINTENANCE_MODE' &&
      typeof body === 'object' &&
      body &&
      'maintenance' in body &&
      typeof (body as { maintenance?: unknown }).maintenance === 'object'
        ? (body as { maintenance: Record<string, unknown> }).maintenance
        : undefined;
    const safePath = sanitizeRequestUrl(request.url);
    const errorLog = {
      requestId: request.id ?? request.header('x-request-id'),
      status,
      method: request.method,
      path: safePath,
      message: rawMessage,
      stack:
        process.env.NODE_ENV !== 'production' && exception instanceof Error
          ? exception.stack
          : undefined,
    };

    if (code === 'MAINTENANCE_MODE') {
      this.logger.debug(
        JSON.stringify({
          event: 'maintenance_request_blocked',
          status,
          method: request.method,
          path: safePath,
        }),
      );
    } else if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(JSON.stringify(errorLog));
    } else {
      this.logger.warn(JSON.stringify(errorLog));
    }

    response.status(status).json({
      success: false,
      statusCode: status,
      ...(code ? { code } : {}),
      ...(maintenance ? { maintenance } : {}),
      message,
      path: safePath,
      timestamp: new Date().toISOString(),
    });
  }
}
