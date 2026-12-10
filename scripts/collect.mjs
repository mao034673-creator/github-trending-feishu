import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, TRENDING_URL, config, reportDate } from '../lib/config.mjs';
import { fetchTrendingHtml, parseTrending, sortTrending } from '../lib/trending.mjs';
import { formatNumber, formatStars } from '../lib/format.mjs';
import { writeJson } from '../lib/state.mjs';

async function main() {
  const { values: args } = parseArgs({ options: {
    top: { type: 'string' },
    fixture: { type: 'string' },
    out: { type: 'string' },
    date: { type: 'string' },
  } });
  const top = args.top === undefined ? undefined : Number(args.top);
  if (args.top !== undefined && (!/^\d+$/.test(args.top) || !Number.isSafeInteger(top) || top < 1)) {
    throw new Error('--top 需要正整数');
  }
  const date = reportDate(args.date);
  const { outDir } = config();
  const html = args.fixture
    ? await readFile(path.resolve(ROOT, args.fixture), 'utf8')
    : await fetchTrendingHtml(TRENDING_URL);
  const parsed = parseTrending(html);
  if (parsed.length === 0) throw new Error('未解析到有今日新增 Star 的条目，请检查页面结构');

  const items = sortTrending(parsed).slice(0, top ?? parsed.length);
  const outFile = args.out
    ? path.resolve(ROOT, args.out)
    : path.join(outDir, 'trending-' + date + '.json');
  await writeJson(outFile, {
    date,
    fetchedAt: new Date().toISOString(),
    url: TRENDING_URL,
    source: args.fixture ? 'fixture' : 'github',
    parsed_count: parsed.length,
    items,
  });

  console.log('[collect] ' + date + ' 解析 ' + parsed.length + ' 条，输出 ' + items.length + ' 条');
  for (const [index, item] of items.entries()) {
    console.log((index + 1) + '. ' + item.repo_full_name + ' · +' + formatNumber(item.stars_today) +
      ' 今日 · ' + formatStars(item.stars_total) + ' 总');
  }
  console.log('[collect] 已写入 ' + outFile);
}

try {
  await main();
} catch (error) {
  console.error('[collect] 失败：' + error.message);
  process.exitCode = 1;
}
