import { HttpException, HttpStatus } from '@nestjs/common';

export type ErrorCode =
  | 'AUTH_INVALID_CREDENTIALS'
  | 'AUTH_ACCOUNT_SUSPENDED'
  | 'AUTH_TOKEN_EXPIRED'
  | 'AUTH_TOKEN_REUSED'
  | 'AUTH_INVITE_INVALID'
  | 'FORBIDDEN_ROLE'
  | 'FORBIDDEN_PROJECT_ACCESS'
  | 'FORBIDDEN_DELIVERABLE_VISIBILITY'
  | 'VALIDATION_FAILED'
  | 'RESOURCE_NOT_FOUND'
  | 'RESOURCE_CONFLICT'
  | 'DELIVERABLE_INVALID_TRANSITION'
  | 'DELIVERABLE_LOCKED'
  | 'DELIVERABLE_EMPTY_CONTENT'
  | 'FILE_TYPE_NOT_ALLOWED'
  | 'FILE_TOO_LARGE'
  | 'RATE_LIMIT_EXCEEDED'
  | 'INTERNAL_SERVER_ERROR';

export class AppException extends HttpException {
  public readonly errorCode: ErrorCode;
  public readonly details: Record<string, unknown> | null;

  constructor(
    errorCode: ErrorCode,
    statusCode: HttpStatus,
    message?: string,
    details?: Record<string, unknown> | null,
  ) {
    super(
      {
        errorCode,
        message: message ?? errorCode,
        details: details ?? null,
      },
      statusCode,
    );
    this.errorCode = errorCode;
    this.details = details ?? null;
  }
}
