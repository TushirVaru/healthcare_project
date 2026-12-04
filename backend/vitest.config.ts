import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts', 'src/modules/**/*.test.ts'],
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      PORT: '3000',
      HOST: '127.0.0.1',
      PUBLIC_API_BASE: 'http://localhost:3000',
      LOG_LEVEL: 'silent',
      CORS_ORIGINS: 'http://localhost:5173',
      DATABASE_URL: 'postgres://app:app_dev_password@localhost:5432/healthcare_test',
      DATABASE_URL_TEST: 'postgres://app:app_dev_password@localhost:5432/healthcare_test',
      JWT_ACCESS_SECRET: 'test-jwt-access-secret-minimum-32-characters',
      JWT_ACCESS_TTL: '15m',
      REFRESH_TOKEN_TTL_DAYS: '30',
      STORAGE_DRIVER: 'local',
      STORAGE_DIR: './storage-data-test',
      STORAGE_SIGNING_SECRET: 'test-storage-signing-secret-min-32-chars',
    },
  },
});
