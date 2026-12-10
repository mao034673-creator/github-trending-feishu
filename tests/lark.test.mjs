import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildLarkArgs, findLarkRunJs, isBotReady, parseLarkResult, sendWithRetry } from '../lib/lark.mjs';

test('发卡片命令的参数签名固定为 interactive 和 bot', () => {
  const chatId = '<CHAT_ID>';
  const contentFile = 'out/interactive-2026-12-09.json';
  assert.deepEqual(buildLarkArgs({ chatId, contentFile }), [
    'im', '+messages-send', '--as', 'bot', '--chat-id', chatId,
    '--msg-type', 'interactive', '--content', '@' + contentFile, '--format', 'json',
  ]);
});

test('按 stdout 的 ok 严格判定成功并读取 message_id', () => {
  const stdout = JSON.stringify({ ok: true, data: { message_id: '<MESSAGE_ID>' } });
  assert.deepEqual(parseLarkResult({ status: 1, stdout }), { messageId: '<MESSAGE_ID>' });
  assert.throws(() => parseLarkResult({ status: 0, stdout: '{"ok":"true"}' }), /飞书发送失败/);
});

test('失败时读取 stdout 或 stderr 中的错误码和提示', () => {
  const detail = JSON.stringify({
    ok: false,
    error: { code: 230002, message: 'Bot can NOT be out of the chat', hint: '先拉机器人入群' },
  });
  for (const stream of ['stdout', 'stderr']) {
    assert.throws(() => parseLarkResult({ status: 1, [stream]: detail }), /230002.*Bot can NOT.*先拉机器人入群/);
  }
  assert.throws(() => parseLarkResult({ status: 1, stdout: 'boom' }), /boom/);
});

test('CLI 入口先使用显式文件，再回退到 npm 全局包', async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'trending-cli-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const cli = path.join(temp, '@larksuite', 'cli', 'scripts', 'run.js');
  await mkdir(path.dirname(cli), { recursive: true });
  await writeFile(cli, '');
  assert.equal(findLarkRunJs(cli, () => assert.fail('不应执行 npm')), cli);
  assert.equal(findLarkRunJs(path.join(temp, 'missing.js'), () => ({ status: 0, stdout: temp + '\n' })), cli);
  assert.equal(findLarkRunJs(undefined, () => ({ status: 1 })), undefined);
});

test('setup 区分已就绪机器人和仅登录用户的状态', () => {
  assert.equal(isBotReady({ status: 0, stdout: '{"data":{"bot":{"status":"ready"}}}' }), true);
  assert.equal(isBotReady({ status: 0, stdout: '{"identities":["bot"]}' }), true);
  assert.equal(isBotReady({ status: 0, stdout: '{"ok":true,"data":{"identity":"user","ready":true}}' }), false);
  assert.equal(isBotReady({ status: 0, stdout: 'Bot: not ready' }), false);
  assert.equal(isBotReady({ status: 1, stdout: '{"ok":false,"error":{"type":"auth"}}' }), false);
});

test('发送最多尝试三次，间隔 5 秒和 15 秒', async () => {
  const waits = [];
  let tries = 0;
  await assert.rejects(sendWithRetry(async () => {
    tries += 1;
    throw new Error('offline');
  }, async (delay) => waits.push(delay)), /offline/);
  assert.equal(tries, 3);
  assert.deepEqual(waits, [5000, 15000]);

  let successes = 0;
  const sent = await sendWithRetry(async () => {
    successes += 1;
    return { messageId: '<MESSAGE_ID>' };
  }, () => assert.fail('成功后无需等待'));
  assert.equal(successes, 1);
  assert.equal(sent.messageId, '<MESSAGE_ID>');
});
