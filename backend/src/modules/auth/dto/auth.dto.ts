import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@clienthub.dev' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'ClientHub@2026' })
  @IsString()
  @MinLength(1)
  password!: string;
}

export class LogoutDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  allDevices?: boolean;
}
