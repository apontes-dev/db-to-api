import path from 'node:path';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DATASETS_PATH = path.join(DATA_DIR, 'datasets.json');
export const ADMIN_PATH = path.join(DATA_DIR, 'admin.json');
export const LOGS_PATH = path.join(DATA_DIR, 'logs.jsonl');
