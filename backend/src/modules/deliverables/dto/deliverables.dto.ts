import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/utils/cursor-pagination.util';

export class ListDeliverablesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: [
      'DRAFT',
      'INTERNAL_REVIEW',
      'CLIENT_REVIEW',
      'APPROVED',
      'CHANGES_REQUESTED',
    ],
  })
  @IsOptional()
  @IsEnum([
    'DRAFT',
    'INTERNAL_REVIEW',
    'CLIENT_REVIEW',
    'APPROVED',
    'CHANGES_REQUESTED',
  ])
  status?:
    | 'DRAFT'
    | 'INTERNAL_REVIEW'
    | 'CLIENT_REVIEW'
    | 'APPROVED'
    | 'CHANGES_REQUESTED';

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  milestoneId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

export class CreateDeliverableDto {
  @ApiProperty({ example: 'Checkout Wireframes v1' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  description?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  milestoneId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  assignedTo?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  releaseNotes?: string;
}

export class UpdateDeliverableDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  description?: string | null;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  milestoneId?: string | null;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  assignedTo?: string | null;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  dueDate?: string | null;
}

export class TransitionDeliverableDto {
  @ApiProperty({
    enum: [
      'DRAFT',
      'INTERNAL_REVIEW',
      'CLIENT_REVIEW',
      'APPROVED',
      'CHANGES_REQUESTED',
    ],
  })
  @IsEnum([
    'DRAFT',
    'INTERNAL_REVIEW',
    'CLIENT_REVIEW',
    'APPROVED',
    'CHANGES_REQUESTED',
  ])
  targetStatus!:
    | 'DRAFT'
    | 'INTERNAL_REVIEW'
    | 'CLIENT_REVIEW'
    | 'APPROVED'
    | 'CHANGES_REQUESTED';

  @ApiPropertyOptional({
    description:
      'Required when transitioning to CHANGES_REQUESTED or rejecting INTERNAL_REVIEW -> DRAFT (10-2000 chars)',
  })
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  releaseNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  approvalNote?: string;
}

export class ReleaseNotesActionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  releaseNotes?: string;
}

export class ReasonActionDto {
  @ApiProperty({ minLength: 10, maxLength: 2000 })
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  reason!: string;
}

export class ApproveDeliverableDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  approvalNote?: string;
}
