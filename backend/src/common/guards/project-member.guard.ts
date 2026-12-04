import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { DRIZZLE, type DrizzleDB } from '../../database/database.module';
import {
  deliverableAttachments,
  deliverables,
  milestones,
  projectMembers,
} from '../../database/schema';
import type { ProjectMemberRole } from '../../database/schema/enums';
import type { AuthUser } from '../decorators/current-user.decorator';
import { AppException } from '../exceptions/app.exception';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ProjectMembershipContext {
  projectId: string;
  projectRole: ProjectMemberRole;
}

export interface ProjectScopedRequest extends FastifyRequest {
  user?: AuthUser;
  projectMembership?: ProjectMembershipContext;
  resolvedProjectId?: string;
}

@Injectable()
export class ProjectMemberGuard implements CanActivate {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDB) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<ProjectScopedRequest>();
    const user = request.user;

    if (!user) {
      throw new AppException(
        'AUTH_TOKEN_EXPIRED',
        HttpStatus.UNAUTHORIZED,
        'Authentication required.',
      );
    }

    const projectId = await this.resolveProjectId(
      request.params as Record<string, string> | undefined,
    );

    if (user.role === 'SUPER_ADMIN') {
      if (projectId) {
        request.resolvedProjectId = projectId;
      }
      return true;
    }

    if (!projectId) {
      throw new AppException(
        'FORBIDDEN_PROJECT_ACCESS',
        HttpStatus.FORBIDDEN,
        'Access to this project is denied.',
      );
    }

    const [membership] = await this.db
      .select({
        projectId: projectMembers.projectId,
        projectRole: projectMembers.projectRole,
      })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, projectId),
          eq(projectMembers.userId, user.id),
          isNull(projectMembers.deletedAt),
        ),
      )
      .limit(1);

    if (!membership) {
      throw new AppException(
        'FORBIDDEN_PROJECT_ACCESS',
        HttpStatus.FORBIDDEN,
        'Access to this project is denied.',
      );
    }

    request.projectMembership = membership;
    request.resolvedProjectId = projectId;
    return true;
  }

  private async resolveProjectId(
    params: Record<string, string> | undefined,
  ): Promise<string | null> {
    if (!params) {
      return null;
    }

    const directProjectId = params['projectId'];
    if (directProjectId) {
      return UUID_REGEX.test(directProjectId) ? directProjectId : null;
    }

    const milestoneId = params['milestoneId'];
    if (milestoneId) {
      if (!UUID_REGEX.test(milestoneId)) {
        return null;
      }
      const [milestone] = await this.db
        .select({ projectId: milestones.projectId })
        .from(milestones)
        .where(and(eq(milestones.id, milestoneId), isNull(milestones.deletedAt)))
        .limit(1);
      return milestone?.projectId ?? null;
    }

    const deliverableId = params['deliverableId'] ?? params['id'];
    if (deliverableId) {
      if (!UUID_REGEX.test(deliverableId)) {
        return null;
      }
      const [deliverable] = await this.db
        .select({ projectId: deliverables.projectId })
        .from(deliverables)
        .where(
          and(
            eq(deliverables.id, deliverableId),
            isNull(deliverables.deletedAt),
          ),
        )
        .limit(1);
      return deliverable?.projectId ?? null;
    }

    const attachmentId = params['attachmentId'];
    if (attachmentId) {
      if (!UUID_REGEX.test(attachmentId)) {
        return null;
      }
      const [attachment] = await this.db
        .select({ projectId: deliverables.projectId })
        .from(deliverableAttachments)
        .innerJoin(
          deliverables,
          eq(deliverableAttachments.deliverableId, deliverables.id),
        )
        .where(
          and(
            eq(deliverableAttachments.id, attachmentId),
            isNull(deliverableAttachments.deletedAt),
            isNull(deliverables.deletedAt),
          ),
        )
        .limit(1);
      return attachment?.projectId ?? null;
    }

    return null;
  }
}

export { ProjectMemberGuard as ProjectAccessGuard };
