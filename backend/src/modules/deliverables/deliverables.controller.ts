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
  ApproveDeliverableDto,
  CreateDeliverableDto,
  ListDeliverablesQueryDto,
  ReasonActionDto,
  ReleaseNotesActionDto,
  TransitionDeliverableDto,
  UpdateDeliverableDto,
} from './dto/deliverables.dto';
import {
  type DeliverableDetailDto,
  DeliverablesService,
  type DeliverableSummaryDto,
} from './deliverables.service';

@ApiTags('Deliverables')
@Controller()
export class DeliverablesController {
  constructor(private readonly deliverablesService: DeliverablesService) {}

  @Get('projects/:projectId/deliverables')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'List deliverables in a project (cursor-paginated)' })
  async listByProject(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: ListDeliverablesQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PaginatedResult<DeliverableSummaryDto>> {
    return this.deliverablesService.listDeliverables(projectId, query, user);
  }

  @Post('projects/:projectId/deliverables')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER', 'MEMBER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Create a new deliverable in DRAFT (v1)' })
  async create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateDeliverableDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<DeliverableDetailDto> {
    return this.deliverablesService.createDeliverable(
      projectId,
      dto,
      user,
      req.ip,
    );
  }

  @Get('deliverables/:deliverableId')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Get deliverable detail with versions & attachments' })
  async detail(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<DeliverableDetailDto> {
    return this.deliverablesService.getDeliverable(deliverableId, user);
  }

  @Patch('deliverables/:deliverableId')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER', 'MEMBER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Update deliverable metadata (DRAFT only)' })
  async update(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @Body() dto: UpdateDeliverableDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<DeliverableDetailDto> {
    return this.deliverablesService.updateDeliverable(
      deliverableId,
      dto,
      user,
      req.ip,
    );
  }

  @Post('deliverables/:deliverableId/transition')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({
    summary: 'Unified deliverable state transition endpoint',
  })
  async transition(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @Body() dto: TransitionDeliverableDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<DeliverableDetailDto> {
    return this.deliverablesService.transition(
      deliverableId,
      dto,
      user,
      req.ip,
    );
  }

  @Post('deliverables/:deliverableId/submit-internal')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER', 'MEMBER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Submit DRAFT -> INTERNAL_REVIEW' })
  async submitInternal(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @Body() dto: ReleaseNotesActionDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<DeliverableDetailDto> {
    return this.deliverablesService.transition(
      deliverableId,
      { targetStatus: 'INTERNAL_REVIEW', releaseNotes: dto.releaseNotes },
      user,
      req.ip,
    );
  }

  @Post('deliverables/:deliverableId/reject-internal')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Reject INTERNAL_REVIEW -> DRAFT' })
  async rejectInternal(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @Body() dto: ReasonActionDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<DeliverableDetailDto> {
    return this.deliverablesService.transition(
      deliverableId,
      { targetStatus: 'DRAFT', reason: dto.reason },
      user,
      req.ip,
    );
  }

  @Post('deliverables/:deliverableId/publish-client')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Publish INTERNAL_REVIEW -> CLIENT_REVIEW' })
  async publishClient(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @Body() dto: ReleaseNotesActionDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<DeliverableDetailDto> {
    return this.deliverablesService.transition(
      deliverableId,
      { targetStatus: 'CLIENT_REVIEW', releaseNotes: dto.releaseNotes },
      user,
      req.ip,
    );
  }

  @Post('deliverables/:deliverableId/approve')
  @Roles('CLIENT', 'SUPER_ADMIN')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Approve CLIENT_REVIEW -> APPROVED (locks forever)' })
  async approve(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @Body() dto: ApproveDeliverableDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<DeliverableDetailDto> {
    return this.deliverablesService.transition(
      deliverableId,
      { targetStatus: 'APPROVED', approvalNote: dto.approvalNote },
      user,
      req.ip,
    );
  }

  @Post('deliverables/:deliverableId/request-changes')
  @Roles('CLIENT', 'SUPER_ADMIN')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Request changes CLIENT_REVIEW -> CHANGES_REQUESTED' })
  async requestChanges(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @Body() dto: ReasonActionDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<DeliverableDetailDto> {
    return this.deliverablesService.transition(
      deliverableId,
      { targetStatus: 'CHANGES_REQUESTED', reason: dto.reason },
      user,
      req.ip,
    );
  }

  @Post('deliverables/:deliverableId/versions')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER', 'MEMBER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({
    summary: 'Create new version CHANGES_REQUESTED -> DRAFT (version + 1)',
  })
  async createVersion(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @Body() dto: ReleaseNotesActionDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<DeliverableDetailDto> {
    return this.deliverablesService.transition(
      deliverableId,
      { targetStatus: 'DRAFT', releaseNotes: dto.releaseNotes },
      user,
      req.ip,
    );
  }

  @Delete('deliverables/:deliverableId')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Soft-delete a deliverable (blocked if APPROVED)' })
  async remove(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<{ deleted: true }> {
    return this.deliverablesService.deleteDeliverable(
      deliverableId,
      user,
      req.ip,
    );
  }
}
