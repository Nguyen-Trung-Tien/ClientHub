import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
import type { PaginatedResult } from '../../common/utils/cursor-pagination.util';
import {
  AddProjectMemberDto,
  CreateProjectDto,
  ListProjectsQueryDto,
  UpdateProjectDto,
} from './dto/projects.dto';
import {
  type ProjectMemberDto,
  ProjectsService,
  type ProjectSummaryDto,
} from './projects.service';

@ApiTags('Projects')
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  @ApiOperation({ summary: 'List projects accessible to the current user' })
  async list(
    @Query() query: ListProjectsQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PaginatedResult<ProjectSummaryDto>> {
    return this.projectsService.listProjects(query, user);
  }

  @Post()
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Create a new project (SUPER_ADMIN only)' })
  async create(
    @Body() dto: CreateProjectDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<ProjectSummaryDto> {
    return this.projectsService.createProject(dto, user, req.ip);
  }

  @Get(':projectId')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Get project details' })
  async detail(
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ): Promise<ProjectSummaryDto> {
    return this.projectsService.getProject(projectId);
  }

  @Patch(':projectId')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Update project metadata or status' })
  async update(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: UpdateProjectDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<ProjectSummaryDto> {
    return this.projectsService.updateProject(projectId, dto, user, req.ip);
  }

  @Delete(':projectId')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Soft-delete a project (SUPER_ADMIN only)' })
  async remove(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<{ deleted: true }> {
    return this.projectsService.deleteProject(projectId, user, req.ip);
  }

  @Get(':projectId/members')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'List active members of a project' })
  async listMembers(
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ): Promise<ProjectMemberDto[]> {
    return this.projectsService.listMembers(projectId);
  }

  @Post(':projectId/members')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Add a user to a project' })
  async addMember(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: AddProjectMemberDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<ProjectMemberDto> {
    return this.projectsService.addMember(projectId, dto, user, req.ip);
  }

  @Delete(':projectId/members/:userId')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Remove a member from a project (soft-delete)' })
  async removeMember(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<{ removed: true }> {
    return this.projectsService.removeMember(projectId, userId, user, req.ip);
  }
}
