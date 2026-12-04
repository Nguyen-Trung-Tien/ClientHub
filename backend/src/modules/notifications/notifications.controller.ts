import {
  Controller,
  Get,
  type MessageEvent,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Sse,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { type Observable, Subject, takeUntil } from 'rxjs';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { ListNotificationsQueryDto } from './dto/notifications.dto';
import {
  type NotificationsPaginatedResult,
  NotificationsService,
} from './notifications.service';
import { NotificationsStreamService } from './notifications.stream.service';

@ApiTags('Notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly notificationsStreamService: NotificationsStreamService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List current user notifications (cursor-paginated)' })
  async list(
    @Query() query: ListNotificationsQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<NotificationsPaginatedResult> {
    return this.notificationsService.listNotifications(user, query);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark a notification as read' })
  async markRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<{ id: string; isRead: true }> {
    return this.notificationsService.markAsRead(id, user);
  }

  @Post('read-all')
  @ApiOperation({ summary: 'Mark all unread notifications as read' })
  async markAllRead(
    @CurrentUser() user: AuthUser,
  ): Promise<{ updatedCount: number }> {
    return this.notificationsService.markAllAsRead(user);
  }

  @Sse('stream')
  @ApiOperation({ summary: 'Subscribe to real-time SSE notifications' })
  stream(
    @CurrentUser() user: AuthUser,
    @Req() req: FastifyRequest,
  ): Observable<MessageEvent> {
    const close$ = new Subject<void>();
    const onClose = (): void => {
      if (!close$.closed) {
        close$.next();
        close$.complete();
      }
      req.raw.off('close', onClose);
    };

    req.raw.on('close', onClose);

    return this.notificationsStreamService
      .subscribe(user.id)
      .pipe(takeUntil(close$));
  }
}
