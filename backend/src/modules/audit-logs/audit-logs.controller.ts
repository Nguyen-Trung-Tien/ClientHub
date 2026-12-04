import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { PaginatedResult } from '../../common/utils/cursor-pagination.util';
import { ListAuditLogsQueryDto } from './dto/audit-logs.dto';
import { type AuditLogDto, AuditLogsService } from './audit-logs.service';

@ApiTags('Audit Logs')
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER')
  @ApiOperation({
    summary: 'Query immutable audit logs (cursor-paginated)',
  })
  async list(
    @Query() query: ListAuditLogsQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PaginatedResult<AuditLogDto>> {
    return this.auditLogsService.listAuditLogs(query, user);
  }
}
