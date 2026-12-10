import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { dateInShanghai, reportDate, timeInShanghai } from '../lib/config.mjs';
import { recordPush, shouldSkipToday, withPushLock } from '../lib/state.mjs';

test('当天已推送则跳过，force 可以重推', () => {
  const date = '2026-12-09';
  assert.equal(shouldSkipToday({ date }, date), true);
  assert.equal(shouldSkipToday({ date }, '2026-12-10'), false);
  assert.equal(shouldSkipToday(null, date), false);
  assert.equal(shouldSkipToday({ date }, date, true), false);
});

test('补推旧日期后仍能按日期去重，并兼容仅记录最近一天的状态', () => {
  const recent = { date: '2026-12-10', messageId: '<MESSAGE_ID>' };
  const old = { date: '2026-12-08' };
  const state = recordPush(recent, old);
  assert.equal(shouldSkipToday(state, recent.date), true);
  assert.equal(shouldSkipToday(state, old.date), true);
  assert.equal(state.byDate[recent.date].messageId, recent.messageId);
});

test('并发推送互斥，结束后可以再次加锁', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'trending-state-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await withPushLock(dir, async () => {
    await assert.rejects(withPushLock(dir, () => assert.fail('不应进入第二次推送')), /push\.lock/);
  });
  assert.equal(await withPushLock(dir, async () => 'released'), 'released');
});

test('日期和时间按上海时区计算，拒绝无效日期', () => {
  const date = new Date('2026-12-09T16:00:00Z');
  assert.equal(dateInShanghai(date), '2026-12-10');
  assert.equal(timeInShanghai(date), '00:00');
  assert.equal(reportDate('2028-02-29'), '2028-02-29');
  assert.throws(() => reportDate('2026-02-29'), /--date/);
});
