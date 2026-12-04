import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import {
  DashboardService,
  type DashboardStatsDto,
  type GlobalSearchResultDto,
} from './dashboard.service';

@ApiTags('Dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get role-aware Bento dashboard KPIs & lists' })
  async stats(@CurrentUser() user: AuthUser): Promise<DashboardStatsDto> {
    return this.dashboardService.getStats(user);
  }

  @Get('search')
  @ApiOperation({ summary: 'Global search for Command Palette (projects & deliverables)' })
  @ApiQuery({ name: 'q', required: false, type: String })
  async search(
    @CurrentUser() user: AuthUser,
    @Query('q') q = '',
  ): Promise<GlobalSearchResultDto> {
    return this.dashboardService.searchGlobal(user, q);
  }
}
