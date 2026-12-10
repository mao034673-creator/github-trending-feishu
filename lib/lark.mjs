import path from 'node:path';
import { statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { ROOT } from './config.mjs';
import { writeJson } from './state.mjs';

function isFile(file) {
  return Boolean(file && statSync(file, { throwIfNoEntry: false })?.isFile());
}

export function findLarkRunJs(override, spawn = spawnSync) {
  if (isFile(override)) return override;
  // Windows 上 npm 通过 cmd shim 启动。shell 只接收这里固定的命令。
  const windows = process.platform === 'win32';
  const command = windows ? 'npm root -g' : 'npm';
  const args = windows ? [] : ['root', '-g'];
  const result = spawn(command, args, {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 10_000,
    shell: windows,
    windowsHide: true,
  });
  const npmRoot = result.status === 0 ? result.stdout?.trim() : '';
  if (!npmRoot || !path.isAbsolute(npmRoot)) return undefined;
  const entry = path.join(npmRoot, '@larksuite', 'cli', 'scripts', 'run.js');
  return isFile(entry) ? entry : undefined;
}

export function runLark(runJs, args, spawn = spawnSync) {
  return spawn(process.execPath, [runJs, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 30_000,
    windowsHide: true,
  });
}

export function buildLarkArgs({ chatId, contentFile }) {
  return [
    'im', '+messages-send', '--as', 'bot', '--chat-id', chatId,
    '--msg-type', 'interactive', '--content', '@' + contentFile, '--format', 'json',
  ];
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function parseLarkResult({ status, stdout = '', stderr = '', error: processError }) {
  const payload = parseJson(stdout);
  if (payload?.ok === true) return { messageId: payload.data?.message_id ?? null };
  const error = payload?.error ?? parseJson(stderr)?.error;
  const message = error?.message || processError?.message || stderr.trim() || stdout.trim() ||
    'lark-cli 退出码 ' + status;
  const code = error?.code === undefined ? '' : '（code ' + error.code + '）';
  const hint = error?.hint ? '；提示：' + error.hint : '';
  throw new Error('飞书发送失败' + code + '：' + message + hint);
}

export function isBotReady({ status, stdout = '' }) {
  if (status !== 0) return false;
  const payload = parseJson(stdout);
  if (payload?.ok === false) return false;
  const data = payload?.data ?? payload;
  if (!data) return /^\s*(?:bot(?:\s+identity)?|机器人)\s*[:：]\s*(?:ready|已就绪)\s*$/im.test(stdout);

  const identities = data.identities;
  const bot = data.bot ?? identities?.bot ?? (Array.isArray(identities)
    ? identities.find((entry) => entry === 'bot' || (entry?.identity ?? entry?.type ?? entry?.name) === 'bot')
    : undefined);
  const botStatus = typeof bot === 'string' ? bot : bot?.status ?? bot?.state;
  return bot === true || bot === 'bot' || bot?.ready === true || botStatus === 'ready' ||
    data.bot_ready === true || data.botReady === true || data.bot_status === 'ready' ||
    (data.identity === 'bot' && (data.ready === true || data.status === 'ready'));
}

export async function sendMessage({ message, date, chatId, runJs, run = runLark }) {
  const contentFile = 'out/interactive-' + date + '.json';
  await writeJson(path.resolve(ROOT, contentFile), message, { compact: true });
  return parseLarkResult(run(runJs, buildLarkArgs({ chatId, contentFile })));
}

export async function sendWithRetry(send, wait = sleep) {
  const delays = [5_000, 15_000];
  for (const delay of delays) {
    try {
      return await send();
    } catch {
      await wait(delay);
    }
  }
  return send();
}
