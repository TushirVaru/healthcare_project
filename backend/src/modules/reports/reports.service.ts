import type {
  AdminSummaryData,
  DateRangeQuery,
  PatientReportData,
  WorkerLeaderboardRow,
  WorkerStatsData,
} from '@healthcare/contracts';
import { notFound } from '../../shared/errors.js';
import type { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../auth/auth.service.js';
import { toPatientLogDto } from '../patient-logs/patient-log.mapper.js';
import { toPatientDto } from '../patients/patients.service.js';
import type { ReportsRepository } from './reports.repository.js';

function roundPct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

function roundAvg(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  return Math.round(value * 10) / 10;
}

export class ReportsService {
  constructor(
    private readonly repo: ReportsRepository,
    private readonly audit?: AuditService,
  ) {}

  async getMyStats(workerId: string, query: DateRangeQuery): Promise<WorkerStatsData> {
    const [summary, dailyLogs] = await Promise.all([
      this.repo.getAggregateSummary({ workerId, from: query.from, to: query.to }),
      this.repo.getDailyLogCounts({ workerId, from: query.from, to: query.to }),
    ]);

    return {
      totalLogs: summary.totalLogs,
      patientsSeen: summary.patientsSeen,
      activeDays: summary.activeDays,
      voiceCoveragePct: roundPct(summary.voiceUploadedLogs, summary.totalLogs),
      videoCoveragePct: roundPct(summary.videoUploadedLogs, summary.totalLogs),
      goodLocationPct: roundPct(summary.goodLocationLogs, summary.totalLogs),
      urgentLogs: summary.urgentLogs,
      followUpsDue: summary.followUpsDue,
      avgSpo2Percent: roundAvg(summary.avgSpo2Percent),
      avgBpSystolicMmHg: roundAvg(summary.avgBpSystolicMmHg),
      avgBpDiastolicMmHg: roundAvg(summary.avgBpDiastolicMmHg),
      dailyLogs,
    };
  }

  async getAdminSummary(query: DateRangeQuery): Promise<AdminSummaryData> {
    const [summary, totals, dailyLogs] = await Promise.all([
      this.repo.getAggregateSummary({ from: query.from, to: query.to }),
      this.repo.getPatientAndWorkerTotals(),
      this.repo.getDailyLogCounts({ from: query.from, to: query.to }),
    ]);

    return {
      totalLogs: summary.totalLogs,
      totalPatients: totals.totalPatients,
      assignedPatients: totals.assignedPatients,
      unassignedPatients: totals.unassignedPatients,
      activeWorkers: totals.activeWorkers,
      urgentLogs: summary.urgentLogs,
      followUpsDue: summary.followUpsDue,
      voiceCoveragePct: roundPct(summary.voiceUploadedLogs, summary.totalLogs),
      videoCoveragePct: roundPct(summary.videoUploadedLogs, summary.totalLogs),
      goodLocationPct: roundPct(summary.goodLocationLogs, summary.totalLogs),
      dailyLogs,
    };
  }

  async getWorkerLeaderboard(query: DateRangeQuery): Promise<WorkerLeaderboardRow[]> {
    const rows = await this.repo.getWorkerLeaderboard({ from: query.from, to: query.to });
    return rows.map((row) => ({
      workerId: row.workerId,
      fullName: row.fullName,
      phone: row.phone,
      isActive: row.isActive,
      assignedPatients: row.assignedPatients,
      totalLogs: row.totalLogs,
      patientsSeen: row.patientsSeen,
      voiceCoveragePct: roundPct(row.voiceUploadedLogs, row.totalLogs),
      videoCoveragePct: roundPct(row.videoUploadedLogs, row.totalLogs),
      goodLocationPct: roundPct(row.goodLocationLogs, row.totalLogs),
      urgentLogs: row.urgentLogs,
    }));
  }

  async getPatientReport(
    patientId: string,
    query: DateRangeQuery,
    actor?: { userId: string; meta: RequestMeta },
  ): Promise<PatientReportData> {
    const { patient, logs, recordingsByLogId } = await this.repo.getPatientReportData(patientId, {
      from: query.from,
      to: query.to,
    });
    if (!patient) {
      throw notFound('Patient not found');
    }

    if (this.audit && actor) {
      await this.audit.log({
        actorUserId: actor.userId,
        action: 'report.patient.viewed',
        entityType: 'patient',
        entityId: patientId,
        ip: actor.meta.ip,
        userAgent: actor.meta.userAgent,
      });
    }

    return {
      patient: toPatientDto(patient),
      logs: logs.map((log) => toPatientLogDto(log, recordingsByLogId.get(log.id) ?? [])),
    };
  }
}
