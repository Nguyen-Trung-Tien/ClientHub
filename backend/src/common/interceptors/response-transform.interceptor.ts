import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { SSE_METADATA } from '@nestjs/common/constants';
import { type Observable, map } from 'rxjs';

export interface SuccessEnvelope<T> {
  success: true;
  data: T;
  meta: Record<string, unknown>;
}

interface PaginatedPayload<T> {
  data: T;
  meta: Record<string, unknown>;
}

function isPaginatedPayload(
  value: unknown,
): value is PaginatedPayload<unknown> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return (
    'data' in obj &&
    'meta' in obj &&
    typeof obj['meta'] === 'object' &&
    obj['meta'] !== null &&
    Object.keys(obj).length === 2
  );
}

@Injectable()
export class ResponseTransformInterceptor<T>
  implements NestInterceptor<T, SuccessEnvelope<T> | T>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<SuccessEnvelope<T> | T> {
    const isSse = Boolean(
      Reflect.getMetadata(SSE_METADATA, context.getHandler()),
    );
    if (isSse) {
      return next.handle();
    }

    return next.handle().pipe(
      map((payload) => {
        if (payload instanceof StreamableFile) {
          return payload;
        }

        const timestamp = new Date().toISOString();

        if (isPaginatedPayload(payload)) {
          return {
            success: true as const,
            data: payload.data as T,
            meta: {
              ...payload.meta,
              timestamp,
            },
          };
        }

        return {
          success: true as const,
          data: payload,
          meta: {
            timestamp,
          },
        };
      }),
    );
  }
}
