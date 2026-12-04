import 'reflect-metadata';
import crypto from 'node:crypto';
import fastifyCookie from '@fastify/cookie';
import { ValidationPipe } from '@nestjs/common';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../app.module';
import { DRIZZLE, type DrizzleDB } from '../../database/database.module';
import {
  deliverableVersions,
  deliverables,
  projectMembers,
  projects,
  refreshTokens,
  users,
} from '../../database/schema';

function extractCookieHeader(
  setCookieHeader: string | string[] | undefined,
): string {
  if (!setCookieHeader) {
    return '';
  }
  const cookies = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : [setCookieHeader];
  return cookies
    .map((c) => c.split(';')[0]?.trim())
    .filter((c): c is string => Boolean(c))
    .join('; ');
}

describe('RBAC & Anti-IDOR Integration Tests (PostgreSQL)', () => {
  let app: NestFastifyApplication;
  let db: DrizzleDB;

  const runSuffix = crypto.randomUUID().slice(0, 8);
  const testPassword = 'TestPassword@2026';

  const adminId = crypto.randomUUID();
  const clientAId = crypto.randomUUID();
  const memberAId = crypto.randomUUID();

  const clientAEmail = `client-a-${runSuffix}@clienthub.test`;
  const memberAEmail = `member-a-${runSuffix}@clienthub.test`;
  const adminEmail = `admin-${runSuffix}@clienthub.test`;

  const projectAId = crypto.randomUUID();
  const projectBId = crypto.randomUUID();
  const deliverableAId = crypto.randomUUID();
  const deliverableBId = crypto.randomUUID();

  let clientACookie = '';
  let memberACookie = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ logger: false }),
    );
    await app.register(fastifyCookie);
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );

    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    db = app.get<DrizzleDB>(DRIZZLE);

    const passwordHash = await argon2.hash(testPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });

    await db.insert(users).values([
      {
        id: adminId,
        email: adminEmail,
        fullName: 'Test Admin',
        passwordHash,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
      },
      {
        id: clientAId,
        email: clientAEmail,
        fullName: 'Client A',
        passwordHash,
        role: 'CLIENT',
        status: 'ACTIVE',
      },
      {
        id: memberAId,
        email: memberAEmail,
        fullName: 'Member A',
        passwordHash,
        role: 'MEMBER',
        status: 'ACTIVE',
      },
    ]);

    await db.insert(projects).values([
      {
        id: projectAId,
        code: `TST-A-${runSuffix}`,
        name: 'Test Project A',
        clientOrganization: 'Org A',
        status: 'ACTIVE',
        createdBy: adminId,
      },
      {
        id: projectBId,
        code: `TST-B-${runSuffix}`,
        name: 'Test Project B',
        clientOrganization: 'Org B',
        status: 'ACTIVE',
        createdBy: adminId,
      },
    ]);

    await db.insert(projectMembers).values([
      {
        id: crypto.randomUUID(),
        projectId: projectAId,
        userId: clientAId,
        projectRole: 'CLIENT',
        addedBy: adminId,
      },
      {
        id: crypto.randomUUID(),
        projectId: projectAId,
        userId: memberAId,
        projectRole: 'MEMBER',
        addedBy: adminId,
      },
    ]);

    await db.insert(deliverables).values([
      {
        id: deliverableAId,
        projectId: projectAId,
        code: 'DLV-A1',
        title: 'Project A Deliverable',
        status: 'INTERNAL_REVIEW',
        currentVersion: 1,
        createdBy: memberAId,
        assignedTo: memberAId,
      },
      {
        id: deliverableBId,
        projectId: projectBId,
        code: 'DLV-B1',
        title: 'Project B Confidential Deliverable',
        status: 'CLIENT_REVIEW',
        currentVersion: 1,
        createdBy: adminId,
        assignedTo: adminId,
      },
    ]);

    await db.insert(deliverableVersions).values([
      {
        id: crypto.randomUUID(),
        deliverableId: deliverableAId,
        versionNumber: 1,
        releaseNotes: 'Project A v1',
        createdBy: memberAId,
      },
      {
        id: crypto.randomUUID(),
        deliverableId: deliverableBId,
        versionNumber: 1,
        releaseNotes: 'Project B v1',
        createdBy: adminId,
      },
    ]);

    const clientLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: clientAEmail, password: testPassword },
    });
    expect(clientLogin.statusCode).toBe(200);
    clientACookie = extractCookieHeader(clientLogin.headers['set-cookie']);
    expect(clientACookie).toContain('ch_access_token=');

    const memberLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: memberAEmail, password: testPassword },
    });
    expect(memberLogin.statusCode).toBe(200);
    memberACookie = extractCookieHeader(memberLogin.headers['set-cookie']);
    expect(memberACookie).toContain('ch_access_token=');
  });

  afterAll(async () => {
    if (db) {
      await db
        .delete(refreshTokens)
        .where(inArray(refreshTokens.userId, [adminId, clientAId, memberAId]));
      await db
        .delete(deliverableVersions)
        .where(
          inArray(deliverableVersions.deliverableId, [
            deliverableAId,
            deliverableBId,
          ]),
        );
      await db
        .delete(deliverables)
        .where(inArray(deliverables.id, [deliverableAId, deliverableBId]));
      await db
        .delete(projectMembers)
        .where(inArray(projectMembers.projectId, [projectAId, projectBId]));
      await db
        .delete(projects)
        .where(inArray(projects.id, [projectAId, projectBId]));
      await db
        .delete(users)
        .where(inArray(users.id, [adminId, clientAId, memberAId]));
    }
    if (app) {
      await app.close();
    }
  });

  it('allows Client A to read Project A', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/projects/${projectAId}`,
      headers: { cookie: clientACookie },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { data: { id: string } };
    expect(body.data.id).toBe(projectAId);
  });

  it('blocks Client A from reading Project B (IDOR -> 403 FORBIDDEN_PROJECT_ACCESS)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/projects/${projectBId}`,
      headers: { cookie: clientACookie },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      statusCode: 403,
      errorCode: 'FORBIDDEN_PROJECT_ACCESS',
    });
  });

  it('blocks Client A from listing Project B deliverables (403 FORBIDDEN_PROJECT_ACCESS)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/projects/${projectBId}/deliverables`,
      headers: { cookie: clientACookie },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      statusCode: 403,
      errorCode: 'FORBIDDEN_PROJECT_ACCESS',
    });
  });

  it('blocks Client A from reading Deliverable B (IDOR -> 403 FORBIDDEN_PROJECT_ACCESS)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/deliverables/${deliverableBId}`,
      headers: { cookie: clientACookie },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      statusCode: 403,
      errorCode: 'FORBIDDEN_PROJECT_ACCESS',
    });
  });

  it('blocks Client A from approving Deliverable B (IDOR -> 403 FORBIDDEN_PROJECT_ACCESS)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/deliverables/${deliverableBId}/approve`,
      headers: { cookie: clientACookie },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      statusCode: 403,
      errorCode: 'FORBIDDEN_PROJECT_ACCESS',
    });
  });

  it('blocks Client A from requesting changes on Deliverable B (IDOR -> 403 FORBIDDEN_PROJECT_ACCESS)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/deliverables/${deliverableBId}/request-changes`,
      headers: { cookie: clientACookie },
      payload: { reason: 'Cross-project IDOR attempt should be rejected' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      statusCode: 403,
      errorCode: 'FORBIDDEN_PROJECT_ACCESS',
    });
  });

  it('blocks MEMBER from publishing Deliverable A to client (RBAC -> 403 FORBIDDEN_ROLE)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/deliverables/${deliverableAId}/publish-client`,
      headers: { cookie: memberACookie },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      statusCode: 403,
      errorCode: 'FORBIDDEN_ROLE',
    });
  });

  it('blocks MEMBER from approving Deliverable B (RBAC -> 403 FORBIDDEN_ROLE)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/deliverables/${deliverableBId}/approve`,
      headers: { cookie: memberACookie },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      statusCode: 403,
      errorCode: 'FORBIDDEN_ROLE',
    });
  });
});
