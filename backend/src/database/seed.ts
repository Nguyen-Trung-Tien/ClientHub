import 'dotenv/config';
import crypto from 'node:crypto';
import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

const DEV_PASSWORD = 'ClientHub@2026';

async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

async function main(): Promise<void> {
  const databaseUrl =
    process.env.DATABASE_URL ??
    'postgresql://postgres:123456@localhost:5433/clienthub';

  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema });

  try {
    console.log('Starting ClientHub database seed...');

    const passwordHash = await hashPassword(DEV_PASSWORD);

    const seedUsers: Array<{
      email: string;
      fullName: string;
      role: 'SUPER_ADMIN' | 'PROJECT_MANAGER' | 'MEMBER' | 'CLIENT';
    }> = [
      {
        email: 'admin@clienthub.dev',
        fullName: 'Nguyễn Minh Quân',
        role: 'SUPER_ADMIN',
      },
      {
        email: 'pm@clienthub.dev',
        fullName: 'Trần Thảo Vy',
        role: 'PROJECT_MANAGER',
      },
      {
        email: 'member@clienthub.dev',
        fullName: 'Lê Hoàng Nam',
        role: 'MEMBER',
      },
      {
        email: 'client@acme.com',
        fullName: 'Sarah Jenkins',
        role: 'CLIENT',
      },
    ];

    const userMap = new Map<string, string>();

    for (const u of seedUsers) {
      const existing = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.email, u.email))
        .limit(1);

      if (existing[0]) {
        userMap.set(u.email, existing[0].id);
        console.log(`User exists: ${u.email}`);
      } else {
        const id = crypto.randomUUID();
        await db.insert(schema.users).values({
          id,
          email: u.email,
          fullName: u.fullName,
          passwordHash,
          role: u.role,
          status: 'ACTIVE',
        });
        userMap.set(u.email, id);
        console.log(`Created user: ${u.email} (${u.role})`);
      }
    }

    const adminId = userMap.get('admin@clienthub.dev')!;
    const pmId = userMap.get('pm@clienthub.dev')!;
    const memberId = userMap.get('member@clienthub.dev')!;
    const clientId = userMap.get('client@acme.com')!;

    // Project 1: PRJ-001
    const existingPrj1 = await db
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .where(eq(schema.projects.code, 'PRJ-001'))
      .limit(1);

    if (!existingPrj1[0]) {
      const prj1Id = crypto.randomUUID();
      await db.transaction(async (tx) => {
        await tx.insert(schema.projects).values({
          id: prj1Id,
          code: 'PRJ-001',
          name: 'Acme E-Commerce Redesign',
          description:
            'Complete storefront redesign, design system, and responsive frontend handoff for Acme Corp.',
          clientOrganization: 'Acme Corp',
          status: 'ACTIVE',
          startDate: new Date('2026-11-01T00:00:00.000Z'),
          targetEndDate: new Date('2027-01-31T00:00:00.000Z'),
          createdBy: adminId,
        });

        await tx.insert(schema.projectMembers).values([
          {
            id: crypto.randomUUID(),
            projectId: prj1Id,
            userId: pmId,
            projectRole: 'PROJECT_MANAGER',
            addedBy: adminId,
          },
          {
            id: crypto.randomUUID(),
            projectId: prj1Id,
            userId: memberId,
            projectRole: 'MEMBER',
            addedBy: adminId,
          },
          {
            id: crypto.randomUUID(),
            projectId: prj1Id,
            userId: clientId,
            projectRole: 'CLIENT',
            addedBy: adminId,
          },
        ]);

        const ms1Id = crypto.randomUUID();
        const ms2Id = crypto.randomUUID();
        const ms3Id = crypto.randomUUID();

        await tx.insert(schema.milestones).values([
          {
            id: ms1Id,
            projectId: prj1Id,
            title: 'Discovery',
            description: 'User research, sitemap, and information architecture.',
            status: 'COMPLETED',
            sortOrder: 1,
            dueDate: new Date('2026-11-15T00:00:00.000Z'),
          },
          {
            id: ms2Id,
            projectId: prj1Id,
            title: 'UI/UX Design',
            description: 'Wireframes, design tokens, and high-fidelity mockups.',
            status: 'IN_PROGRESS',
            sortOrder: 2,
            dueDate: new Date('2026-12-20T00:00:00.000Z'),
          },
          {
            id: ms3Id,
            projectId: prj1Id,
            title: 'Frontend Handoff',
            description: 'Component library, responsive specs, and QA checklist.',
            status: 'PLANNED',
            sortOrder: 3,
            dueDate: new Date('2027-01-20T00:00:00.000Z'),
          },
        ]);

        const dlv1Id = crypto.randomUUID();
        const dlv2Id = crypto.randomUUID();
        const dlv3Id = crypto.randomUUID();
        const dlv4Id = crypto.randomUUID();

        const now = new Date();

        await tx.insert(schema.deliverables).values([
          {
            id: dlv1Id,
            projectId: prj1Id,
            milestoneId: ms1Id,
            code: 'DLV-001',
            title: 'Information Architecture & Sitemap',
            description: 'Complete navigation tree and user flow diagrams.',
            status: 'APPROVED',
            currentVersion: 1,
            createdBy: memberId,
            assignedTo: memberId,
            submittedToClientAt: new Date(now.getTime() - 5 * 86400000),
            approvedAt: new Date(now.getTime() - 3 * 86400000),
            approvedBy: clientId,
          },
          {
            id: dlv2Id,
            projectId: prj1Id,
            milestoneId: ms2Id,
            code: 'DLV-002',
            title: 'Homepage High-Fidelity Design',
            description: 'Desktop and mobile responsive homepage layouts.',
            status: 'CLIENT_REVIEW',
            currentVersion: 1,
            createdBy: memberId,
            assignedTo: memberId,
            submittedToClientAt: new Date(now.getTime() - 1 * 86400000),
          },
          {
            id: dlv3Id,
            projectId: prj1Id,
            milestoneId: ms2Id,
            code: 'DLV-003',
            title: 'Checkout Flow Prototype',
            description: 'Interactive 3-step checkout flow with validation states.',
            status: 'INTERNAL_REVIEW',
            currentVersion: 1,
            createdBy: memberId,
            assignedTo: memberId,
          },
          {
            id: dlv4Id,
            projectId: prj1Id,
            milestoneId: ms3Id,
            code: 'DLV-004',
            title: 'Design System Token Specification',
            description: 'Color, typography, spacing, and elevation tokens.',
            status: 'DRAFT',
            currentVersion: 1,
            createdBy: memberId,
            assignedTo: memberId,
          },
        ]);

        const ver1Id = crypto.randomUUID();
        const ver2Id = crypto.randomUUID();
        const ver3Id = crypto.randomUUID();
        const ver4Id = crypto.randomUUID();

        await tx.insert(schema.deliverableVersions).values([
          {
            id: ver1Id,
            deliverableId: dlv1Id,
            versionNumber: 1,
            releaseNotes: 'Finalized sitemap covering 18 core customer journeys.',
            createdBy: memberId,
          },
          {
            id: ver2Id,
            deliverableId: dlv2Id,
            versionNumber: 1,
            releaseNotes:
              'Updated hero section typography and product card grid.',
            createdBy: memberId,
          },
          {
            id: ver3Id,
            deliverableId: dlv3Id,
            versionNumber: 1,
            releaseNotes: 'Ready for internal PM review.',
            createdBy: memberId,
          },
          {
            id: ver4Id,
            deliverableId: dlv4Id,
            versionNumber: 1,
            releaseNotes: 'Initial draft of Tailwind v4 CSS variables.',
            createdBy: memberId,
          },
        ]);

        await tx.insert(schema.comments).values([
          {
            id: crypto.randomUUID(),
            projectId: prj1Id,
            deliverableId: dlv2Id,
            versionId: ver2Id,
            authorId: pmId,
            body: 'Published v1 for Acme team review. Please check the new promo banner placement.',
          },
          {
            id: crypto.randomUUID(),
            projectId: prj1Id,
            deliverableId: dlv1Id,
            versionId: ver1Id,
            authorId: clientId,
            body: 'Looks clean and covers all product categories. Approved!',
          },
        ]);

        await tx.insert(schema.auditLogs).values([
          {
            id: crypto.randomUUID(),
            projectId: prj1Id,
            actorId: adminId,
            action: 'PROJECT_CREATED',
            entityType: 'PROJECT',
            entityId: prj1Id,
            afterState: { code: 'PRJ-001', status: 'ACTIVE' },
          },
          {
            id: crypto.randomUUID(),
            projectId: prj1Id,
            actorId: clientId,
            action: 'DELIVERABLE_APPROVED',
            entityType: 'DELIVERABLE',
            entityId: dlv1Id,
            beforeState: { status: 'CLIENT_REVIEW' },
            afterState: { status: 'APPROVED' },
          },
        ]);
      });
      console.log('Created sample project: PRJ-001');
    } else {
      console.log('Project exists: PRJ-001');
    }

    // Project 2: PRJ-002
    const existingPrj2 = await db
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .where(eq(schema.projects.code, 'PRJ-002'))
      .limit(1);

    if (!existingPrj2[0]) {
      const prj2Id = crypto.randomUUID();
      await db.transaction(async (tx) => {
        await tx.insert(schema.projects).values({
          id: prj2Id,
          code: 'PRJ-002',
          name: 'FinTech Mobile Portal MVP',
          description:
            'Mobile-first client wealth portal MVP with KYC onboarding.',
          clientOrganization: 'Nova Capital',
          status: 'ON_HOLD',
          startDate: new Date('2026-11-10T00:00:00.000Z'),
          targetEndDate: new Date('2027-02-28T00:00:00.000Z'),
          createdBy: adminId,
        });

        await tx.insert(schema.projectMembers).values([
          {
            id: crypto.randomUUID(),
            projectId: prj2Id,
            userId: pmId,
            projectRole: 'PROJECT_MANAGER',
            addedBy: adminId,
          },
          {
            id: crypto.randomUUID(),
            projectId: prj2Id,
            userId: memberId,
            projectRole: 'MEMBER',
            addedBy: adminId,
          },
        ]);

        const ms21Id = crypto.randomUUID();
        const ms22Id = crypto.randomUUID();

        await tx.insert(schema.milestones).values([
          {
            id: ms21Id,
            projectId: prj2Id,
            title: 'KYC Onboarding Flow',
            status: 'IN_PROGRESS',
            sortOrder: 1,
          },
          {
            id: ms22Id,
            projectId: prj2Id,
            title: 'Portfolio Dashboard',
            status: 'PLANNED',
            sortOrder: 2,
          },
        ]);

        const dlv21Id = crypto.randomUUID();
        const dlv22Id = crypto.randomUUID();

        await tx.insert(schema.deliverables).values([
          {
            id: dlv21Id,
            projectId: prj2Id,
            milestoneId: ms21Id,
            code: 'DLV-001',
            title: 'KYC Document Upload Screens',
            description: 'ID card capture and liveness check UI.',
            status: 'CHANGES_REQUESTED',
            currentVersion: 1,
            createdBy: memberId,
            assignedTo: memberId,
          },
          {
            id: dlv22Id,
            projectId: prj2Id,
            milestoneId: ms22Id,
            code: 'DLV-002',
            title: 'Asset Allocation Chart Specs',
            description: 'Interactive chart states and dark mode palette.',
            status: 'DRAFT',
            currentVersion: 1,
            createdBy: memberId,
            assignedTo: memberId,
          },
        ]);

        await tx.insert(schema.deliverableVersions).values([
          {
            id: crypto.randomUUID(),
            deliverableId: dlv21Id,
            versionNumber: 1,
            releaseNotes: 'Initial KYC capture screens.',
            clientFeedback:
              'Please add explicit error state for blurry passport scans and increase button contrast.',
            createdBy: memberId,
          },
          {
            id: crypto.randomUUID(),
            deliverableId: dlv22Id,
            versionNumber: 1,
            releaseNotes: 'Draft chart specs.',
            createdBy: memberId,
          },
        ]);

        await tx.insert(schema.auditLogs).values({
          id: crypto.randomUUID(),
          projectId: prj2Id,
          actorId: adminId,
          action: 'PROJECT_CREATED',
          entityType: 'PROJECT',
          entityId: prj2Id,
          afterState: { code: 'PRJ-002', status: 'ON_HOLD' },
        });
      });
      console.log('Created sample project: PRJ-002');
    } else {
      console.log('Project exists: PRJ-002');
    }

    console.log('ClientHub database seed completed!');
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
