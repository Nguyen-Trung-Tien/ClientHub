import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { PaginatedResult } from '../../common/utils/cursor-pagination.util';
import type { UserStatus } from '../../database/schema/enums';
import {
  InviteUserDto,
  ListUsersQueryDto,
  UpdateUserStatusDto,
} from './dto/users.dto';
import { type UserListItem, UsersService } from './users.service';

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER')
  @ApiOperation({ summary: 'List users (PM scoped to shared projects)' })
  async list(
    @Query() query: ListUsersQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PaginatedResult<UserListItem>> {
    return this.usersService.listUsers(query, user);
  }

  @Post('invite')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER')
  @ApiOperation({ summary: 'Invite a new user via 48h token' })
  async invite(
    @Body() dto: InviteUserDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<{ userId: string; inviteExpiresAt: Date }> {
    return this.usersService.inviteUser(dto, user, req.ip);
  }

  @Patch(':id/status')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Activate or suspend a user account' })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<{ id: string; status: UserStatus }> {
    return this.usersService.updateUserStatus(id, dto, user, req.ip);
  }
}
