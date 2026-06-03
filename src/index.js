import { createApp } from './app.js';
import { registerDataset } from './registry.js';
import { loadPersistedDatasets } from './storage/datasetStore.js';
import { ensureAdminUser } from './storage/adminStore.js';
import { loadLogsFromDisk } from './admin/logger.js';
import { seedSampleDatabaseIfEmpty } from './bootstrap/sampleDatabase.js';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const PORT = Number(process.env.PORT ?? 3000);
const CONFIG_PATH =
  process.env.DB_API_CONFIG ?? path.resolve(process.cwd(), 'config.js');

async function loadConfigFile() {
  if (!existsSync(CONFIG_PATH)) {
    return;
  }
  const configUrl = pathToFileURL(CONFIG_PATH).href;
  await import(configUrl);
}

export { registerDataset };

async function bootstrap() {
  await loadPersistedDatasets();
  await loadConfigFile();
  await seedSampleDatabaseIfEmpty();
  await ensureAdminUser();
  await loadLogsFromDisk();

  const app = createApp();
  app.listen(PORT, () => {
    console.log(`[db-to-api] API: http://localhost:${PORT}`);
    console.log(`[db-to-api] Admin GUI: http://localhost:${PORT}/admin/`);
    console.log(
      `[db-to-api] Default admin: ${process.env.ADMIN_USERNAME ?? 'admin'} / ${process.env.ADMIN_PASSWORD ? '(from env)' : 'admin'}`,
    );
  });
}

bootstrap().catch((err) => {
  console.error('[db-to-api] Failed to start:', err);
  process.exit(1);
});
