import { config } from './config/index.js';
import { createApp } from './app.js';
import { closePool } from './database/pool.js';

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`FaunTrail backend listening on port ${config.port} (${config.env})`);
});

// Graceful shutdown: stop accepting requests, then close the database pool.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  });
}
