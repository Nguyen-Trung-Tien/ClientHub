import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ProjectAccessGuard } from '../../common/guards/project-member.guard';
import {
  CreateMilestoneDto,
  UpdateMilestoneDto,
} from './dto/milestones.dto';
import { type MilestoneDto, MilestonesService } from './milestones.service';

@ApiTags('Milestones')
@Controller()
export class MilestonesController {
  constructor(private readonly milestonesService: MilestonesService) {}

  @Get('projects/:projectId/milestones')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'List milestones for a project with progress %' })
  async listByProject(
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ): Promise<MilestoneDto[]> {
    return this.milestonesService.listByProject(projectId);
  }

  @Post('projects/:projectId/milestones')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Create a milestone in a project' })
  async create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateMilestoneDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<MilestoneDto> {
    return this.milestonesService.createMilestone(
      projectId,
      dto,
      user,
      req.ip,
    );
  }

  @Patch('milestones/:milestoneId')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Update a milestone' })
  async update(
    @Param('milestoneId', ParseUUIDPipe) milestoneId: string,
    @Body() dto: UpdateMilestoneDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<MilestoneDto> {
    return this.milestonesService.updateMilestone(
      milestoneId,
      dto,
      user,
      req.ip,
    );
  }

  @Delete('milestones/:milestoneId')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Soft-delete a milestone' })
  async remove(
    @Param('milestoneId', ParseUUIDPipe) milestoneId: string,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<{ deleted: true }> {
    return this.milestonesService.deleteMilestone(milestoneId, user, req.ip);
  }
}
