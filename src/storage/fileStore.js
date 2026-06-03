import fs from 'node:fs/promises';
import path from 'node:path';
import { existsSync } from 'node:fs';

export async function readJson(filePath, fallback = null) {
  if (!existsSync(filePath)) {
    return fallback;
  }
  const raw = await fs.readFile(filePath, 'utf8');
  return JSON.parse(raw);
}

export async function writeJson(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}
