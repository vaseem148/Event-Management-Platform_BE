import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, '..', 'data', 'db.json');

const EMPTY = { users: [], venues: [], events: [], registrations: [], tasks: [] };

let cache = null;
let writeTimer = null;

function ensureFile() {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(DB_PATH)) fs.writeFileSync(DB_PATH, JSON.stringify(EMPTY, null, 2));
}

/** Read the whole database (cached in memory after first load). */
export function db() {
  if (cache) return cache;
  ensureFile();
  try {
    cache = { ...EMPTY, ...JSON.parse(fs.readFileSync(DB_PATH, 'utf8')) };
  } catch {
    cache = structuredClone(EMPTY);
  }
  return cache;
}

/** Persist to disk. Debounced so a burst of writes costs one flush. */
export function persist() {
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    ensureFile();
    fs.writeFileSync(DB_PATH, JSON.stringify(cache, null, 2));
  }, 40);
}

export function persistNow() {
  if (writeTimer) { clearTimeout(writeTimer); writeTimer = null; }
  ensureFile();
  fs.writeFileSync(DB_PATH, JSON.stringify(cache, null, 2));
}

export function replaceAll(next) {
  cache = { ...EMPTY, ...next };
  persistNow();
}

/** URL-safe id, sortable by creation time. */
export function id(prefix = '') {
  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 8);
  return prefix ? `${prefix}_${t}${r}` : `${t}${r}`;
}

/** Human-readable ticket code, e.g. TKT-8F2C-91A4 */
export function ticketCode() {
  const chunk = () => Math.random().toString(36).slice(2, 6).toUpperCase();
  return `TKT-${chunk()}-${chunk()}`;
}

export const collection = (name) => db()[name];

export function findById(name, recordId) {
  return db()[name].find((r) => r.id === recordId) || null;
}

export function insert(name, record) {
  db()[name].push(record);
  persist();
  return record;
}

export function update(name, recordId, patch) {
  const rows = db()[name];
  const i = rows.findIndex((r) => r.id === recordId);
  if (i === -1) return null;
  rows[i] = { ...rows[i], ...patch, id: rows[i].id, updatedAt: new Date().toISOString() };
  persist();
  return rows[i];
}

export function remove(name, recordId) {
  const rows = db()[name];
  const i = rows.findIndex((r) => r.id === recordId);
  if (i === -1) return false;
  rows.splice(i, 1);
  persist();
  return true;
}
