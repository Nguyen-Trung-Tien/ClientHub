import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/utils/cursor-pagination.util';

export class ListUsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ['SUPER_ADMIN', 'PROJECT_MANAGER', 'MEMBER', 'CLIENT'],
  })
  @IsOptional()
  @IsEnum(['SUPER_ADMIN', 'PROJECT_MANAGER', 'MEMBER', 'CLIENT'])
  role?: 'SUPER_ADMIN' | 'PROJECT_MANAGER' | 'MEMBER' | 'CLIENT';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class InviteUserDto {
  @ApiProperty({ example: 'client@acme.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Sarah Jenkins' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @ApiProperty({
    enum: ['SUPER_ADMIN', 'PROJECT_MANAGER', 'MEMBER', 'CLIENT'],
  })
  @IsEnum(['SUPER_ADMIN', 'PROJECT_MANAGER', 'MEMBER', 'CLIENT'])
  role!: 'SUPER_ADMIN' | 'PROJECT_MANAGER' | 'MEMBER' | 'CLIENT';

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  projectId?: string;
}

export class UpdateUserStatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED'] })
  @IsEnum(['ACTIVE', 'SUSPENDED'])
  status!: 'ACTIVE' | 'SUSPENDED';
}
