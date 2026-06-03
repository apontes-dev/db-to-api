import bcrypt from 'bcryptjs';
import { readJson, writeJson } from './fileStore.js';
import { ADMIN_PATH } from './paths.js';

const DEFAULT_USERNAME = process.env.ADMIN_USERNAME ?? 'admin';
const DEFAULT_PASSWORD = process.env.ADMIN_PASSWORD ?? 'admin';

export async function ensureAdminUser() {
  let admin = await readJson(ADMIN_PATH, null);
  if (!admin?.passwordHash) {
    admin = {
      username: DEFAULT_USERNAME,
      passwordHash: await bcrypt.hash(DEFAULT_PASSWORD, 12),
      createdAt: new Date().toISOString(),
      mustChangePassword: true,
    };
    await writeJson(ADMIN_PATH, admin);
  }
  return admin;
}

export async function getAdminUser() {
  return readJson(ADMIN_PATH, null);
}

export async function verifyAdminCredentials(username, password) {
  const admin = await ensureAdminUser();
  if (admin.username !== username) {
    return { ok: false };
  }
  const valid = await bcrypt.compare(password, admin.passwordHash);
  return { ok: valid, admin };
}

export async function updateAdminPassword(username, currentPassword, newPassword) {
  const check = await verifyAdminCredentials(username, currentPassword);
  if (!check.ok) {
    return false;
  }
  const admin = await getAdminUser();
  admin.passwordHash = await bcrypt.hash(newPassword, 12);
  admin.mustChangePassword = false;
  admin.updatedAt = new Date().toISOString();
  await writeJson(ADMIN_PATH, admin);
  return true;
}
