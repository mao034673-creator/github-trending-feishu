import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCard, formatNumber, formatStars, cardToPlainText } from '../lib/format.mjs';

const items = [
  {
    repo_full_name: 'microsoft/markitdown',
    repo_url: 'https://github.com/microsoft/markitdown',
    language: 'Python',
    stars_today: 1234,
    stars_total: 45600,
    one_liner: '把 PDF、Word、Excel 等文件一键转成 Markdown 的 Python 工具。',
  },
  {
    repo_full_name: 'owner/empty-lang',
    repo_url: 'https://github.com/owner/empty-lang',
    language: null,
    stars_today: 12,
    stars_total: 800,
    one_liner: '一个演示项目。',
  },
];

test('数字格式化', () => {
  assert.equal(formatNumber(1234), '1,234');
  assert.equal(formatStars(45600), '45.6k');
  assert.equal(formatStars(999), '999');
  assert.equal(formatStars(null), '—');
});

test('buildCard 生成表格卡片，首行标注总数', () => {
  const card = buildCard({ date: '2026-12-09', items, timeLabel: '09:00' });
  assert.match(card.header.title.content, /2026-12-09/);
  assert.equal(card.header.template, 'blue');
  assert.match(card.elements[0].text.content, /共 2 条/);

  const table = card.elements[1];
  assert.equal(table.tag, 'table');
  assert.equal(table.page_size, 10);
  assert.equal(table.freeze_first_column, false);
  assert.deepEqual(table.columns.map((column) => [column.data_type, column.width]), [
    ['number', '80px'], ['lark_md', 'auto'], ['text', '280px'],
    ['options', '80px'], ['number', '100px'], ['text', '90px'],
  ]);
  assert.equal(table.columns[0].horizontal_align, 'center');
  assert.deepEqual(table.columns[4].format, { precision: 0, separator: true });
  assert.equal(table.columns[5].horizontal_align, 'right');
  assert.equal(card.elements.at(-1).tag, 'note');
  assert.match(card.elements.at(-1).elements[0].content, /GitHub Trending.*09:00/);
  assert.deepEqual(
    table.columns.map((column) => column.name),
    ['rank', 'repo', 'intro', 'lang', 'today', 'total'],
  );
  assert.equal(table.rows.length, 2);
  assert.equal(table.rows[0].rank, 1);
  assert.equal(table.rows[0].repo, '[microsoft/markitdown](https://github.com/microsoft/markitdown)');
  assert.equal(table.rows[0].today, 1234);
  assert.equal(table.rows[0].total, '45.6k');
  assert.deepEqual(table.rows[0].lang, [{ text: 'Python', color: table.rows[0].lang[0].color }]);
  assert.equal(table.rows[1].lang, '');
});

test('buildCard 推送全部条目，不截断', () => {
  const many = Array.from({ length: 25 }, (_, index) => ({
    repo_full_name: `owner/repo-${index}`,
    repo_url: `https://github.com/owner/repo-${index}`,
    language: 'Go',
    stars_today: 100 - index,
    stars_total: 1000,
    one_liner: '示例。',
  }));
  const card = buildCard({ date: '2026-12-09', items: many });
  const table = card.elements.find((element) => element.tag === 'table');
  assert.equal(table.rows.length, 25);
});

test('cardToPlainText 包含标题、链接和介绍', () => {
  const card = buildCard({ date: '2026-12-09', items, timeLabel: '09:00' });
  const text = cardToPlainText(card);
  assert.match(text, /GitHub 每日趋势 · 2026-12-09/);
  assert.match(text, /microsoft\/markitdown/);
  assert.match(text, /把 PDF/);
  assert.match(text, /\+1,234 今日/);
});

test('缺少中文介绍时回退到英文描述', () => {
  const item = { ...items[0], one_liner: '', description: 'Convert office files to Markdown.' };
  const card = buildCard({ date: '2026-12-09', items: [item] });
  assert.equal(card.elements[1].rows[0].intro, item.description);
});
