/** 千分位数字，用于「今日新增 Star」 */
export function formatNumber(value) {
  if (value === null || value === undefined) return '—';
  return Number(value).toLocaleString('en-US');
}

/** 总 Star 用 k 缩写，如 45.6k */
export function formatStars(value) {
  if (value === null || value === undefined) return '—';
  if (value < 1000) return String(value);
  return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
}

const LANGUAGE_COLORS = ['blue', 'green', 'orange', 'purple', 'turquoise', 'wathet', 'indigo'];

/** 按语言名稳定地取一个标签颜色 */
function languageColor(language) {
  let hash = 0;
  for (const char of language) hash = (hash * 31 + char.codePointAt(0)) % 997;
  return LANGUAGE_COLORS[hash % LANGUAGE_COLORS.length];
}

/**
 * 组装飞书交互卡片（interactive）：对齐列的表格 + 底部来源。
 * 表格最多 10 行/页，超过自动分页。
 */
export function buildCard({ date, items, timeLabel = '09:00' }) {
  const header = {
    template: 'blue',
    title: { tag: 'plain_text', content: `🔥 GitHub 每日趋势 · ${date}` },
  };

  const table = {
    tag: 'table',
    page_size: 10,
    row_height: 'low',
    freeze_first_column: false,
    header_style: {
      text_align: 'left',
      text_size: 'normal',
      background_style: 'grey',
      text_color: 'grey',
      bold: true,
      lines: 1,
    },
    columns: [
      { name: 'rank', display_name: '#', data_type: 'number', width: '80px', horizontal_align: 'center' },
      { name: 'repo', display_name: '项目', data_type: 'lark_md', width: 'auto' },
      { name: 'intro', display_name: '一句话', data_type: 'text', width: '280px' },
      { name: 'lang', display_name: '语言', data_type: 'options', width: '80px' },
      {
        name: 'today',
        display_name: '今日新增',
        data_type: 'number',
        width: '100px',
        format: { precision: 0, separator: true },
      },
      { name: 'total', display_name: '总 Star', data_type: 'text', width: '90px', horizontal_align: 'right' },
    ],
    rows: items.map((item, index) => ({
      rank: index + 1,
      repo: `[${item.repo_full_name}](${item.repo_url})`,
      intro: item.one_liner || item.description || '（暂无介绍）',
      lang: item.language ? [{ text: item.language, color: languageColor(item.language) }] : '',
      today: item.stars_today,
      total: formatStars(item.stars_total),
    })),
  };

  return {
    config: { wide_screen_mode: true },
    header,
    elements: [
      {
        tag: 'div',
        text: {
          tag: 'lark_md',
          content: `**按今日新增 Star 排序 · 共 ${items.length} 条**`,
        },
      },
      table,
      {
        tag: 'note',
        elements: [
          {
            tag: 'plain_text',
            content: `数据来源：GitHub Trending（Daily，全语言）· 生成于 ${timeLabel}`,
          },
        ],
      },
    ],
  };
}

/** 去掉 lark_md 链接语法，保留文字 */
function plainRepo(cell) {
  const match = /^\[(.+?)\]\((.+?)\)$/.exec(cell);
  return match ? `${match[1]} (${match[2]})` : cell;
}

/** 把卡片渲染成纯文本，用于本地预览和日志 */
export function cardToPlainText(card) {
  const lines = [card.header.title.content, ''];
  for (const element of card.elements) {
    if (element.tag === 'div') lines.push(element.text.content);
    else if (element.tag === 'note') lines.push(element.elements[0].content);
    else if (element.tag === 'table') {
      for (const row of element.rows) {
        const lang = Array.isArray(row.lang) ? row.lang.map((b) => b.text).join('/') : row.lang;
        const fields = [
          `${row.rank}. ${plainRepo(row.repo)}`,
          lang ? `· ${lang}` : '',
          `· +${formatNumber(row.today)} 今日`,
          `· ${row.total} 总`,
        ]
          .filter(Boolean)
          .join(' ');
        lines.push(fields);
        lines.push(row.intro);
      }
    }
  }
  return lines.join('\n');
}
