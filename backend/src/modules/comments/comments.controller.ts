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
import { ProjectAccessGuard } from '../../common/guards/project-member.guard';
import type { PaginatedResult } from '../../common/utils/cursor-pagination.util';
import {
  type CommentDto,
  CommentsService,
  type CommentThreadDto,
} from './comments.service';
import {
  CreateCommentDto,
  ListCommentsQueryDto,
  UpdateCommentDto,
} from './dto/comments.dto';

@ApiTags('Comments')
@Controller()
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Get('deliverables/:deliverableId/comments')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'List version-scoped threaded comments' })
  async list(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @Query() query: ListCommentsQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PaginatedResult<CommentThreadDto>> {
    return this.commentsService.listComments(deliverableId, query, user);
  }

  @Post('deliverables/:deliverableId/comments')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Create a comment on a deliverable version' })
  async create(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<CommentDto> {
    return this.commentsService.createComment(
      deliverableId,
      dto,
      user,
      req.ip,
    );
  }

  @Patch('comments/:commentId')
  @ApiOperation({ summary: 'Update own comment (or Super Admin)' })
  async update(
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Body() dto: UpdateCommentDto,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<CommentDto> {
    return this.commentsService.updateComment(commentId, dto, user, req.ip);
  }

  @Delete('comments/:commentId')
  @ApiOperation({ summary: 'Delete own comment (or Super Admin)' })
  async remove(
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<{ deleted: true }> {
    return this.commentsService.deleteComment(commentId, user, req.ip);
  }
}
