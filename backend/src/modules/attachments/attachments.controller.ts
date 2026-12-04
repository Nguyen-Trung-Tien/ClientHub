import type { Readable } from 'node:stream';
import {
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AppException } from '../../common/exceptions/app.exception';
import { ProjectAccessGuard } from '../../common/guards/project-member.guard';
import {
  type AttachmentDto,
  AttachmentsService,
} from './attachments.service';

@ApiTags('Attachments')
@Controller()
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post('deliverables/:deliverableId/attachments')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER', 'MEMBER')
  @UseGuards(ProjectAccessGuard)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload an attachment to a deliverable' })
  async upload(
    @Param('deliverableId', ParseUUIDPipe) deliverableId: string,
    @Req() req: FastifyRequest,
    @CurrentUser() user: AuthUser,
  ): Promise<AttachmentDto> {
    let filePart;
    try {
      filePart = await req.file();
    } catch (error) {
      const err = error as { code?: string; statusCode?: number };
      if (err.code === 'FST_REQ_FILE_TOO_LARGE' || err.statusCode === 413) {
        throw new AppException(
          'FILE_TOO_LARGE',
          HttpStatus.PAYLOAD_TOO_LARGE,
          'Uploaded file exceeds the maximum allowed size.',
        );
      }
      throw new AppException(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'Invalid multipart upload request.',
      );
    }

    if (!filePart) {
      throw new AppException(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'File field is required.',
      );
    }

    let buffer: Buffer;
    try {
      buffer = await filePart.toBuffer();
    } catch (error) {
      const err = error as { code?: string; statusCode?: number };
      if (err.code === 'FST_REQ_FILE_TOO_LARGE' || err.statusCode === 413) {
        throw new AppException(
          'FILE_TOO_LARGE',
          HttpStatus.PAYLOAD_TOO_LARGE,
          'Uploaded file exceeds the maximum allowed size.',
        );
      }
      throw error;
    }

    return this.attachmentsService.uploadAttachment({
      deliverableId,
      buffer,
      originalFilename: filePart.filename,
      actor: user,
      ipAddress: req.ip,
    });
  }

  @Get('attachments/:attachmentId/download')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Download or inline-preview an attachment' })
  async download(
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Query('disposition') disposition: string | undefined,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<StreamableFile> {
    const result = await this.attachmentsService.downloadAttachment({
      attachmentId,
      disposition: disposition === 'inline' ? 'inline' : 'attachment',
      actor: user,
    });

    reply.header('Content-Type', result.mimeType);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header(
      'Content-Disposition',
      `${result.disposition}; filename="${result.filename}"`,
    );

    return new StreamableFile(result.stream as Readable, {
      type: result.mimeType,
      length: result.sizeBytes,
    });
  }

  @Delete('attachments/:attachmentId')
  @Roles('SUPER_ADMIN', 'PROJECT_MANAGER', 'MEMBER')
  @UseGuards(ProjectAccessGuard)
  @ApiOperation({ summary: 'Soft-delete an attachment (DRAFT only)' })
  async remove(
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Promise<{ deleted: true }> {
    return this.attachmentsService.deleteAttachment({
      attachmentId,
      actor: user,
      ipAddress: req.ip,
    });
  }
}
