import { config } from './config/index.js';
import { createApp } from './app.js';

const app = createApp();
app.listen(config.port, () => {
  console.log(`FaunTrail backend listening on port ${config.port} (${config.env})`);
});
