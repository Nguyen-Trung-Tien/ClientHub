import { ApiError, KNOWN_ERROR_CODES, type KnownErrorCode } from '@/lib/api-client';

const knownCodeSet = new Set<string>(KNOWN_ERROR_CODES);

export function isKnownErrorCode(code: string): code is KnownErrorCode {
  return knownCodeSet.has(code);
}

export function mapErrorToMessage(
  error: unknown,
  tErrors: (key: KnownErrorCode) => string,
): string {
  if (error instanceof ApiError) {
    if (isKnownErrorCode(error.errorCode)) {
      return tErrors(error.errorCode);
    }
    return tErrors('INTERNAL_SERVER_ERROR');
  }

  return tErrors('INTERNAL_SERVER_ERROR');
}
