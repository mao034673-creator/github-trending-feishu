import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/config.mjs';
import { fetchTrendingHtml, parseCount, parseTrending, sortTrending } from '../lib/trending.mjs';

test('parseCount 解析千分位与 k/m 缩写', () => {
  assert.equal(parseCount('1,234'), 1234);
  assert.equal(parseCount('45.6k'), 45600);
  assert.equal(parseCount('2.3m'), 2300000);
  assert.equal(parseCount('1,234 stars today'), 1234);
  assert.equal(parseCount(''), null);
  assert.equal(parseCount(null), null);
});

test('parseTrending 能从真实页面样例中解析出条目', () => {
  const html = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'trending.html'), 'utf8');
  const items = parseTrending(html);

  assert.equal(items.length, 21);
  for (const item of items) {
    assert.match(item.repo_full_name, /^[^/]+\/[^/]+$/);
    assert.equal(item.repo_url, `https://github.com/${item.repo_full_name}`);
    assert.equal(typeof item.stars_today, 'number');
    assert.ok(item.stars_today >= 0);
  }
});

test('sortTrending 按今日新增 Star 降序，并列时按总 Star 降序', () => {
  const items = [
    { repo_full_name: 'b/b', stars_today: 100, stars_total: 1 },
    { repo_full_name: 'a/a', stars_today: 100, stars_total: 5 },
    { repo_full_name: 'c/c', stars_today: 300, stars_total: 1 },
    { repo_full_name: 'd/d', stars_today: 100, stars_total: 5 },
  ];
  const sorted = sortTrending(items).map((i) => i.repo_full_name);
  assert.deepEqual(sorted, ['c/c', 'a/a', 'd/d', 'b/b']);
});

test('缺少今日 Star 的条目丢弃，0 Star 保留', () => {
  const html = `<article class="Box-row"><h2><a href="/owner/missing">missing</a></h2>
    <span class="d-inline-block float-sm-right">2026</span></article>
    <article class="Box-row"><h2><a href="/owner/zero">zero</a></h2>
    <span class="d-inline-block float-sm-right">0 stars today</span></article>`;
  const items = parseTrending(html);
  assert.equal(items.length, 1);
  assert.equal(items[0].repo_full_name, 'owner/zero');
  assert.equal(items[0].stars_today, 0);
});

test('采集请求使用浏览器 UA 和超时信号，失败最多重试三次', async () => {
  const waits = [];
  let requests = 0;
  const html = await fetchTrendingHtml('https://example.invalid/trending', {
    fetchImpl: async (url, options) => {
      assert.equal(url, 'https://example.invalid/trending');
      assert.match(options.headers['user-agent'], /^Mozilla\/5\.0/);
      assert.ok(options.signal instanceof AbortSignal);
      requests += 1;
      if (requests === 4) return { ok: true, text: async () => 'fixture' };
      return { ok: false, status: 503 };
    },
    wait: async (delay) => waits.push(delay),
  });
  assert.equal(html, 'fixture');
  assert.equal(requests, 4);
  assert.deepEqual(waits, [5000, 15000, 30000]);
});
