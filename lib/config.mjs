import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TIME_ZONE = 'Asia/Shanghai';
export const TRENDING_URL = 'https://github.com/trending?since=daily&spoken_language_code=';

export function config(env = process.env) {
  let local = {};
  try {
    const contents = readFileSync(path.resolve(ROOT, '.env'), 'utf8').replace(/^\uFEFF/, '');
    // 兼容 Node 20 早期版本，仅读取本技能使用的两个单行设置。
    for (const line of contents.split(/\r?\n/)) {
      const setting = /^\s*(?:export\s+)?(FEISHU_CHAT_ID|LARK_CLI_RUNJS)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^#]*))\s*(?:#.*)?$/.exec(line);
      if (setting) local[setting[1]] = (setting[2] ?? setting[3] ?? setting[4]).trim();
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const entry = (env.LARK_CLI_RUNJS ?? local.LARK_CLI_RUNJS)?.trim();
  return {
    chatId: (env.FEISHU_CHAT_ID ?? local.FEISHU_CHAT_ID)?.trim(),
    larkRunJs: entry ? path.resolve(ROOT, entry) : undefined,
    outDir: path.resolve(ROOT, 'out'),
    stateDir: path.resolve(ROOT, 'state'),
  };
}

export function dateInShanghai(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return [fields.year, fields.month, fields.day].join('-');
}

export function timeInShanghai(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function reportDate(value) {
  if (value === undefined) return dateInShanghai();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value) return value;
  }
  throw new Error('--date 需要有效的 YYYY-MM-DD 日期');
}
