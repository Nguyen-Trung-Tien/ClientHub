import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppException, type ErrorCode } from '../exceptions/app.exception';

export interface ErrorEnvelope {
  statusCode: number;
  errorCode: ErrorCode;
  message: string;
  details: Record<string, unknown> | null;
  timestamp: string;
  path: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();
    const timestamp = new Date().toISOString();
    const path = request.url;

    const envelope = this.buildEnvelope(exception, timestamp, path);

    if (envelope.statusCode >= 500) {
      const errorMessage =
        exception instanceof Error ? exception.message : 'Unknown error';
      this.logger.error(
        `[${request.method}] ${path} -> 500: ${errorMessage}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    void reply.status(envelope.statusCode).send(envelope);
  }

  private buildEnvelope(
    exception: unknown,
    timestamp: string,
    path: string,
  ): ErrorEnvelope {
    if (exception instanceof AppException) {
      return {
        statusCode: exception.getStatus(),
        errorCode: exception.errorCode,
        message: exception.message,
        details: exception.details,
        timestamp,
        path,
      };
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const response = exception.getResponse();

      let message = exception.message;
      let details: Record<string, unknown> | null = null;

      if (typeof response === 'object' && response !== null) {
        const resObj = response as Record<string, unknown>;
        if (Array.isArray(resObj['message'])) {
          message = 'Validation failed';
          details = { fields: resObj['message'] };
        } else if (typeof resObj['message'] === 'string') {
          message = resObj['message'];
        }
      }

      return {
        statusCode,
        errorCode: this.mapHttpStatusToErrorCode(statusCode),
        message,
        details,
        timestamp,
        path,
      };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      errorCode: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected internal server error occurred.',
      details: null,
      timestamp,
      path,
    };
  }

  private mapHttpStatusToErrorCode(statusCode: number): ErrorCode {
    switch (statusCode) {
      case HttpStatus.BAD_REQUEST:
        return 'VALIDATION_FAILED';
      case HttpStatus.UNAUTHORIZED:
        return 'AUTH_TOKEN_EXPIRED';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN_ROLE';
      case HttpStatus.NOT_FOUND:
        return 'RESOURCE_NOT_FOUND';
      case HttpStatus.CONFLICT:
        return 'RESOURCE_CONFLICT';
      case HttpStatus.PAYLOAD_TOO_LARGE:
        return 'FILE_TOO_LARGE';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'RATE_LIMIT_EXCEEDED';
      default:
        return 'INTERNAL_SERVER_ERROR';
    }
  }
}
