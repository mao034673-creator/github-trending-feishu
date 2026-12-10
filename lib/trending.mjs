import { setTimeout as sleep } from 'node:timers/promises';
import { load } from 'cheerio/slim';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

/**
 * 把 "1,234" / "45.6k" / "2.3m" 这类文本解析为整数。解析不了返回 null。
 */
export function parseCount(text) {
  if (text === null || text === undefined) return null;
  const cleaned = String(text).replace(/,/g, '').replace(/\s+/g, ' ').trim();
  const match = cleaned.match(/([\d.]+)\s*([kKmM])?/);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  const suffix = (match[2] || '').toLowerCase();
  const multiplier = suffix === 'k' ? 1_000 : suffix === 'm' ? 1_000_000 : 1;
  return Math.round(value * multiplier);
}

/**
 * 解析 GitHub Trending 页面 HTML，返回条目数组。
 * 缺「今日新增 Star」的条目会被丢弃（无法参与排序）。
 */
export function parseTrending(html) {
  const $ = load(html);
  const items = [];

  $('article.Box-row').each((_, el) => {
    const $item = $(el);
    const href = ($item.find('h2 a').first().attr('href') || '').trim();
    const fullName = /^\/([a-z0-9-]+\/[a-z0-9_.-]+)\/?$/i.exec(href)?.[1];
    if (!fullName) return;

    const description = $item.find('p.col-9').first().text().trim() || null;
    const language =
      $item.find('[itemprop="programmingLanguage"]').first().text().trim() || null;
    const todayText = $item.find('span.d-inline-block.float-sm-right')
      .filter((_, span) => /\bstars?\s+today\s*$/i.test($(span).text()))
      .last().text().trim();
    const starsToday = parseCount(todayText);
    if (starsToday === null) return;

    items.push({
      repo_full_name: fullName,
      repo_url: `https://github.com/${fullName}`,
      description,
      language,
      stars_today: starsToday,
      stars_total: parseCount($item.find('a[href$="/stargazers"]').first().text()),
      forks: parseCount($item.find('a[href$="/forks"]').first().text()),
    });
  });

  return items;
}

/**
 * 排序：今日新增 Star 降序 → 总 Star 降序 → 仓库名字典序升序（稳定）。
 */
export function sortTrending(items) {
  return items.slice().sort((a, b) => {
    const byToday = b.stars_today - a.stars_today;
    if (byToday !== 0) return byToday;
    const byTotal = (b.stars_total ?? 0) - (a.stars_total ?? 0);
    if (byTotal !== 0) return byTotal;
    return a.repo_full_name.localeCompare(b.repo_full_name, 'en');
  });
}

/**
 * 抓取 Trending 页面，失败按 5s / 15s / 30s 退避重试。
 */
export async function fetchTrendingHtml(
  url,
  { timeoutMs = 20_000, delays = [5_000, 15_000, 30_000], fetchImpl = globalThis.fetch, wait = sleep } = {},
) {
  let lastError;
  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    try {
      const res = await fetchImpl(url, {
        headers: {
          'user-agent': USER_AGENT,
          accept: 'text/html,application/xhtml+xml',
          'accept-language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`GitHub 返回 HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      lastError = err;
      if (attempt < delays.length) {
        await wait(delays[attempt]);
      }
    }
  }
  throw new Error(
    `抓取 GitHub Trending 失败（已重试 ${delays.length} 次）：${lastError?.message || lastError}`,
  );
}
