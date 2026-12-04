import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/utils/cursor-pagination.util';

export class ListProjectsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'],
  })
  @IsOptional()
  @IsEnum(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'])
  status?: 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(180)
  search?: string;
}

export class CreateProjectDto {
  @ApiProperty({ example: 'PRJ-003' })
  @IsString()
  @MinLength(2)
  @MaxLength(24)
  @Matches(/^[A-Z0-9-]+$/, {
    message: 'code must contain only uppercase letters, numbers, and hyphens',
  })
  code!: string;

  @ApiProperty({ example: 'Enterprise Design System' })
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiProperty({ example: 'Acme Corp' })
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  clientOrganization!: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  targetEndDate?: string;
}

export class UpdateProjectDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @ApiPropertyOptional({
    enum: ['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'],
  })
  @IsOptional()
  @IsEnum(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'])
  status?: 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  targetEndDate?: string | null;
}

export class AddProjectMemberDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId!: string;

  @ApiProperty({ enum: ['PROJECT_MANAGER', 'MEMBER', 'CLIENT'] })
  @IsEnum(['PROJECT_MANAGER', 'MEMBER', 'CLIENT'])
  projectRole!: 'PROJECT_MANAGER' | 'MEMBER' | 'CLIENT';
}
