import { describe, expect, it, vi } from 'vitest';
import type { MapsRepository } from './maps.repository.js';
import { MapsService, parseBbox } from './maps.service.js';

describe('MapsService unit tests', () => {
  it('parses valid bbox and rejects malformed bbox', () => {
    expect(parseBbox('77.5,12.9,77.7,13.0')).toEqual({
      minLng: 77.5,
      minLat: 12.9,
      maxLng: 77.7,
      maxLat: 13.0,
    });
    expect(() => parseBbox('invalid')).toThrow();
    expect(() => parseBbox('78,12,77,13')).toThrow();
  });

  it('scopes getWorkerMapLogs to authenticated workerId and formats GeoJSON FeatureCollection', async () => {
    const workerId = '01950000-0000-7000-8000-000000000201';
    const repo: Partial<MapsRepository> = {
      listMapLogs: vi.fn().mockResolvedValue([
        {
          id: '01950000-0000-7000-8200-000000000001',
          patientId: '01950000-0000-7000-8100-000000000001',
          patientName: 'Lakshmi Narayanan',
          healthWorkerId: workerId,
          clientCreatedAt: new Date('2026-12-01T09:00:00Z'),
          isUrgent: false,
          followUpRequired: false,
          spo2Percent: 98,
          bpSystolicMmHg: 120,
          bpDiastolicMmHg: 80,
          heartRateBpm: 72,
          latitude: 12.9352,
          longitude: 77.6245,
        },
      ]),
    };
    const service = new MapsService(repo as MapsRepository);
    const result = await service.getWorkerMapLogs(workerId, {});

    expect(repo.listMapLogs).toHaveBeenCalledWith(expect.objectContaining({ workerId }));
    expect(result.type).toBe('FeatureCollection');
    expect(result.features[0]?.geometry.coordinates).toEqual([77.6245, 12.9352]);
  });
});
