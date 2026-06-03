import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { LOGS_PATH } from '../storage/paths.js';

const MAX_MEMORY_LOGS = 2000;
const logs = [];
const logsById = new Map();

export function logRequest(entry) {
  const record = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    ...entry,
  };
  logs.unshift(record);
  logsById.set(record.id, record);
  if (logs.length > MAX_MEMORY_LOGS) {
    const removed = logs.pop();
    if (removed) {
      logsById.delete(removed.id);
    }
  }
  appendLogFile(record).catch(() => {});
  return record;
}

async function appendLogFile(record) {
  await fs.mkdir(path.dirname(LOGS_PATH), { recursive: true });
  await fs.appendFile(LOGS_PATH, `${JSON.stringify(record)}\n`, 'utf8');
}

export function getLogById(id) {
  return logsById.get(id) ?? null;
}

export function getLogs({ limit = 100, level, dataset, type, search } = {}) {
  let filtered = [...logs];
  if (level) {
    filtered = filtered.filter((l) => l.level === level);
  }
  if (dataset) {
    filtered = filtered.filter((l) => l.dataset === dataset);
  }
  if (type) {
    filtered = filtered.filter((l) => l.type === type);
  }
  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter((l) => logMatchesSearch(l, q));
  }
  return filtered.slice(0, Math.min(limit, 500));
}

function logMatchesSearch(log, q) {
  const haystack = [
    log.path,
    log.url,
    log.method,
    log.dataset,
    log.message,
    log.requestId,
    log.userAgent,
    log.ip,
    JSON.stringify(log.query),
    JSON.stringify(log.params),
    JSON.stringify(log.headers),
    JSON.stringify(log.body),
    JSON.stringify(log.responseBody),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

export async function loadLogsFromDisk() {
  if (!existsSync(LOGS_PATH)) {
    return;
  }
  const raw = await fs.readFile(LOGS_PATH, 'utf8');
  const lines = raw.trim().split('\n').filter(Boolean);
  const tail = lines.slice(-500);
  for (const line of tail.reverse()) {
    try {
      const record = JSON.parse(line);
      logs.push(record);
      logsById.set(record.id, record);
    } catch {
      /* skip corrupt lines */
    }
  }
  logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  if (logs.length > MAX_MEMORY_LOGS) {
    logs.length = MAX_MEMORY_LOGS;
  }
}
