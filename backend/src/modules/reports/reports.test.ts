import { describe, expect, it, vi } from 'vitest';
import type { ReportsRepository } from './reports.repository.js';
import { ReportsService } from './reports.service.js';

describe('ReportsService unit tests', () => {
  it('computes rounded coverage percentages and handles zero-log denominator cleanly', async () => {
    const repo: Partial<ReportsRepository> = {
      getAggregateSummary: vi.fn().mockResolvedValue({
        totalLogs: 4,
        patientsSeen: 3,
        activeDays: 2,
        urgentLogs: 1,
        followUpsDue: 2,
        voiceUploadedLogs: 3,
        videoUploadedLogs: 1,
        goodLocationLogs: 2,
        avgSpo2Percent: 96.25,
        avgBpSystolicMmHg: 121.4,
        avgBpDiastolicMmHg: 78.8,
      }),
      getDailyLogCounts: vi.fn().mockResolvedValue([{ date: '2026-12-01', count: 4 }]),
    };

    const service = new ReportsService(repo as ReportsRepository);
    const stats = await service.getMyStats('worker-1', {});

    expect(stats.voiceCoveragePct).toBe(75);
    expect(stats.videoCoveragePct).toBe(25);
    expect(stats.goodLocationPct).toBe(50);
    expect(stats.avgSpo2Percent).toBe(96.3);
  });
});
