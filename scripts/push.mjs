import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, TIME_ZONE, config, dateInShanghai, reportDate, timeInShanghai } from '../lib/config.mjs';
import { buildCard, cardToPlainText } from '../lib/format.mjs';
import { findLarkRunJs, sendMessage, sendWithRetry } from '../lib/lark.mjs';
import { readJson, recordPush, shouldSkipToday, withPushLock, writeJson } from '../lib/state.mjs';
import { sortTrending } from '../lib/trending.mjs';

async function makeCard(args, cfg, date) {
  const inputFile = path.resolve(ROOT, args.input ?? path.join(cfg.outDir, 'trending-' + date + '.json'));
  const data = await readJson(inputFile);
  if (!data?.items?.length) throw new Error('没有可推送的数据，请先运行 npm run collect');
  if (data.date && data.date !== date) throw new Error('榜单日期与推送日期不同，请检查 --date 和 --input');
  if (!args.dry && data.source === 'fixture') throw new Error('离线样例仅供 --dry 预览');

  const introFile = path.resolve(ROOT, args.intro ?? path.join(cfg.outDir, 'intros-' + date + '.json'));
  const intros = await readJson(introFile);
  if (intros !== null && (typeof intros !== 'object' || Array.isArray(intros))) {
    throw new Error('介绍文件需要是以 owner/repo 为键的 JSON 对象');
  }
  const items = sortTrending(data.items.filter(({ stars_today }) => Number.isFinite(stars_today)))
    .map((item) => {
      const intro = intros?.[item.repo_full_name];
      return { ...item, one_liner: typeof intro === 'string' ? intro.trim() : '' };
    });
  if (items.length === 0) throw new Error('榜单里没有包含今日新增 Star 的条目');
  if (!args.dry && data.parsed_count > items.length) {
    throw new Error('正式播报需要完整榜单，请去掉 --top 后重新采集');
  }
  const now = new Date();
  const timeLabel = dateInShanghai(now) + ' ' + timeInShanghai(now) + '（' + TIME_ZONE + '）';
  return buildCard({ date, items, timeLabel });
}

async function main() {
  const { values: args } = parseArgs({ options: {
    dry: { type: 'boolean' },
    force: { type: 'boolean' },
    input: { type: 'string' },
    intro: { type: 'string' },
    date: { type: 'string' },
  } });
  const cfg = config();
  const date = reportDate(args.date);
  if (args.dry) {
    console.log(cardToPlainText(await makeCard(args, cfg, date)));
    return;
  }

  await withPushLock(cfg.stateDir, async () => {
    const stateFile = path.join(cfg.stateDir, 'last-push.json');
    const failureFile = path.join(cfg.stateDir, 'failed-' + date + '.json');
    let card;
    let accepted;
    try {
      const state = await readJson(stateFile);
      if (shouldSkipToday(state, date, args.force)) {
        console.log('[push] ' + date + ' 已推送，跳过。加 --force 可重推。');
        return;
      }

      card = await makeCard(args, cfg, date);
      if (!cfg.chatId) throw new Error('缺少 FEISHU_CHAT_ID，请运行 node scripts/setup.mjs');
      const runJs = findLarkRunJs(cfg.larkRunJs);
      if (!runJs) throw new Error('找不到 lark-cli，请运行 node scripts/setup.mjs');

      accepted = await sendWithRetry(() => sendMessage({ message: card, date, chatId: cfg.chatId, runJs }));
      // 飞书已接受消息时，即使状态写入失败也不重试发送。
      await writeJson(stateFile, recordPush(state, {
        date,
        pushedAt: new Date().toISOString(),
        messageId: accepted.messageId,
        count: card.elements[1].rows.length,
      }));
      console.log('[push] 已发送，message_id = ' + (accepted.messageId ?? '未返回'));
    } catch (error) {
      await writeJson(failureFile, {
        date,
        failedAt: new Date().toISOString(),
        error: error.message,
        accepted: Boolean(accepted),
        messageId: accepted?.messageId,
        message: card,
      });
      throw new Error('详见 ' + path.relative(ROOT, failureFile) + '。' + error.message);
    }
  });
}

try {
  await main();
} catch (error) {
  console.error('[push] 失败：' + error.message);
  process.exitCode = 1;
}
