import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export async function readJson(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function writeJson(file, value, { compact = false } = {}) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = file + '.' + randomUUID() + '.tmp';
  try {
    await fs.writeFile(temporary, JSON.stringify(value, null, compact ? undefined : 2) + '\n', 'utf8');
    await fs.rename(temporary, file);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}

export function shouldSkipToday(state, date, force = false) {
  return !force && (state?.date === date || Object.hasOwn(state?.byDate ?? {}, date));
}

export function recordPush(state, entry) {
  const byDate = { ...state?.byDate };
  if (state?.date && !Object.hasOwn(byDate, state.date)) {
    const { byDate: _history, ...previous } = state;
    byDate[state.date] = previous;
  }
  byDate[entry.date] = entry;
  return { ...entry, byDate };
}

export async function withPushLock(dir, work) {
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, 'push.lock');
  let lock;
  try {
    lock = await fs.open(file, 'wx');
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('已有推送占用 state/push.lock，请在它结束后重试');
    throw error;
  }

  try {
    return await work();
  } finally {
    await lock.close();
    await fs.unlink(file);
  }
}
