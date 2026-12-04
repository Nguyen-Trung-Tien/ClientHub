import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/utils/cursor-pagination.util';

export class ListCommentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filter comments by version UUID' })
  @IsOptional()
  @IsUUID()
  versionId?: string;

  @ApiPropertyOptional({ description: 'Filter comments by version number' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  versionNumber?: number;
}

export class CreateCommentDto {
  @ApiProperty({ minLength: 1, maxLength: 2000 })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;

  @ApiPropertyOptional({ description: 'Target deliverable version UUID' })
  @IsOptional()
  @IsUUID()
  versionId?: string;

  @ApiPropertyOptional({ description: 'Target deliverable version number' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  versionNumber?: number;

  @ApiPropertyOptional({ description: 'Parent comment UUID for 2-level reply' })
  @IsOptional()
  @IsUUID()
  parentId?: string;
}

export class UpdateCommentDto {
  @ApiProperty({ minLength: 1, maxLength: 2000 })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}
