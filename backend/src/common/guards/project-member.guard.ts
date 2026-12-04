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
import { projectMembers } from '../../database/schema';
import type { ProjectMemberRole } from '../../database/schema/enums';
import type { AuthUser } from '../decorators/current-user.decorator';
import { AppException } from '../exceptions/app.exception';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ProjectMembershipContext {
  projectId: string;
  projectRole: ProjectMemberRole;
}

@Injectable()
export class ProjectMemberGuard implements CanActivate {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDB) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<
      FastifyRequest & {
        user?: AuthUser;
        params?: Record<string, string>;
        projectMembership?: ProjectMembershipContext;
      }
    >();

    const user = request.user;
    if (!user) {
      throw new AppException(
        'AUTH_TOKEN_EXPIRED',
        HttpStatus.UNAUTHORIZED,
        'Authentication required.',
      );
    }

    if (user.role === 'SUPER_ADMIN') {
      return true;
    }

    const projectId = request.params?.['projectId'];
    if (!projectId || !UUID_REGEX.test(projectId)) {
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
    return true;
  }
}

export { ProjectMemberGuard as ProjectAccessGuard };
