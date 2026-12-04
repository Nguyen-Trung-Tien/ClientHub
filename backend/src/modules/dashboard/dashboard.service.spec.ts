import { describe, expect, it } from 'vitest';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  it('returns empty KPIs when non-admin user has no accessible projects', async () => {
    let callIndex = 0;
    const mockDb = {
      select: () => ({
        from: () => ({
          where: () => {
            callIndex += 1;
            if (callIndex === 1) {
              // getAccessibleProjectIds -> empty
              return Promise.resolve([]);
            }
            // getRecentActivity -> empty
            return {
              orderBy: () => ({
                limit: async () => [],
              }),
            };
          },
        }),
      }),
    };

    const service = new DashboardService(mockDb as never);
    const result = await service.getStats({
      id: 'client-1',
      email: 'client@acme.local',
      role: 'CLIENT',
      fullName: 'Client User',
    });

    expect(result.kpis.activeProjectsCount).toBe(0);
    expect(result.kpis.pendingApprovalsCount).toBe(0);
    expect(result.kpis.onTimeApprovalRate).toBeNull();
    expect(result.pendingApprovals).toEqual([]);
    expect(result.recentDeliverables).toEqual([]);
  });

  it('returns empty search results when query is whitespace', async () => {
    const service = new DashboardService({} as never);
    const result = await service.searchGlobal(
      {
        id: 'admin-1',
        email: 'admin@clienthub.local',
        role: 'SUPER_ADMIN',
        fullName: 'Admin',
      },
      '   ',
    );
    expect(result).toEqual({ projects: [], deliverables: [] });
  });
});
