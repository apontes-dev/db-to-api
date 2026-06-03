import { createApp } from './app.js';
import { registerDataset } from './registry.js';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const PORT = Number(process.env.PORT ?? 3000);
const CONFIG_PATH =
  process.env.DB_API_CONFIG ?? path.resolve(process.cwd(), 'config.js');

async function loadConfig() {
  if (!existsSync(CONFIG_PATH)) {
    console.warn(
      `[db-to-api] No config at ${CONFIG_PATH}. Copy config.sample.js to config.js`,
    );
    return;
  }

  const configUrl = pathToFileURL(CONFIG_PATH).href;
  await import(configUrl);
}

export { registerDataset };

const app = createApp();

await loadConfig();

app.listen(PORT, () => {
  console.log(`[db-to-api] listening on http://localhost:${PORT}`);
});
