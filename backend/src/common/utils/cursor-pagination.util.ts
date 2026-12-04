import { HttpStatus } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { z } from 'zod';
import { AppException } from '../exceptions/app.exception';

const cursorSchema = z.object({
  createdAt: z.string().datetime(),
  id: z.string().uuid(),
});

export interface DecodedCursor {
  createdAt: Date;
  id: string;
}

export interface CursorMeta {
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: CursorMeta;
}

export class PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Opaque base64 cursor for keyset pagination' })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

/**
 * Encodes a (createdAt, id) pair into an opaque base64url cursor.
 */
export function encodeCursor(item: {
  createdAt: Date | string;
  id: string;
}): string {
  const isoDate =
    item.createdAt instanceof Date
      ? item.createdAt.toISOString()
      : item.createdAt;
  return Buffer.from(
    JSON.stringify({ createdAt: isoDate, id: item.id }),
    'utf8',
  ).toString('base64url');
}

/**
 * Decodes and validates a base64/base64url pagination cursor.
 */
export function decodeCursor(cursor: string): DecodedCursor {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = cursorSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      throw new Error('Invalid cursor structure');
    }
    const createdAt = new Date(parsed.data.createdAt);
    if (Number.isNaN(createdAt.getTime())) {
      throw new Error('Invalid cursor date');
    }
    return { createdAt, id: parsed.data.id };
  } catch {
    throw new AppException(
      'VALIDATION_FAILED',
      HttpStatus.BAD_REQUEST,
      'Invalid pagination cursor.',
    );
  }
}

/**
 * Slices a `limit + 1` query result into `{ data, meta }` for ResponseTransformInterceptor.
 */
export function buildPaginatedResult<
  T extends { id: string; createdAt: Date },
>(rows: T[], limit: number): PaginatedResult<T> {
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  const lastItem = data.at(-1);

  return {
    data,
    meta: {
      nextCursor: hasMore && lastItem ? encodeCursor(lastItem) : null,
      hasMore,
      limit,
    },
  };
}
