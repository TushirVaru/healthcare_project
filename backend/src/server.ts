import closeWithGrace from 'close-with-grace';
import { buildApp } from './app.js';
import { env } from './config/env.js';

async function start(): Promise<void> {
  const app = await buildApp({ env });

  const closeListeners = closeWithGrace({ delay: 10000 }, async ({ signal, err }) => {
    if (err) {
      app.log.error({ err }, 'Closing server due to unhandled error');
    } else if (signal) {
      app.log.info({ signal }, 'Received shutdown signal, closing server');
    }
    await app.close();
  });

  app.addHook('onClose', async () => {
    closeListeners.uninstall();
  });

  try {
    await app.listen({ port: env.PORT, host: env.HOST });
  } catch (err) {
    app.log.error({ err }, 'Failed to start server');
    closeListeners.uninstall();
    await app.close();
    process.exit(1);
  }
}

void start();
