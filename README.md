# GitHub Trending 飞书每日播报

采集 GitHub Trending 每日榜的全语言条目，依次按今日新增 Star 降序、总 Star 降序、仓库全名升序排列。Agent 生成简体中文介绍，脚本用飞书机器人发送可分页的表格卡片。默认播报时间为北京时间 09:00。

## 安装

通过 Skills CLI 安装，将 `<owner>` 替换为发布者的 GitHub 用户名或组织名。

```bash
npx skills add <owner>/github-trending-feishu
```

也可以克隆到 Agent 的用户技能目录。

```bash
git clone https://github.com/<owner>/github-trending-feishu.git ~/.agents/skills/github-trending-feishu
```

使用 Node.js 20 或更新版本，在装好的技能目录执行以下命令。

```bash
npm ci
node scripts/setup.mjs
```

按检查结果安装和登录飞书 CLI，并查找目标群。

```bash
npm install -g @larksuite/cli
lark-cli auth login
lark-cli im +chat-search --query "<群名>"
```

把 `.env.example` 复制成 `.env`（PowerShell 可用 `Copy-Item .env.example .env`），将搜到的 `chat_id` 填入 `FEISHU_CHAT_ID`，并将已登录应用的机器人加入目标群。CLI 入口默认从 `npm root -g` 查找，可用 `LARK_CLI_RUNJS` 指定其他位置。环境变量优先于 `.env`。脚本参数和配置中的相对路径均从技能根目录解析。

## 运行

1. 执行 `npm run collect`，脚本会输出 `out/trending-YYYY-MM-DD.json`。默认保留全部条目。
2. 让 Agent 根据榜单为每个仓库写一句 15–40 字的简体中文介绍。将介绍保存为 `out/intros-YYYY-MM-DD.json`，以 `owner/repo` 为键，介绍字符串为值。缺少介绍时使用原英文描述。
3. 执行 `node scripts/push.mjs --dry --intro out/intros-YYYY-MM-DD.json` 预览。确认目标群并准备正式发送时，去掉 `--dry`。文件名中的日期使用采集输出的日期。

脚本以 bot 身份发送，并把成功日期和消息 ID 存到 `state/last-push.json`。同日再次执行会跳过，`--force` 可重推。失败详情写入 `state/failed-YYYY-MM-DD.json`。如果 `accepted` 为真，说明飞书已经接收了消息，先在群里核对。若进程异常终止并遗留 `state/push.lock`，确认没有其他推送进程、核对当天的群消息后，再删除该锁文件。

需要定时播报时，在支持执行 Agent 的调度器内每天 `Asia/Shanghai` 09:00 运行 [SKILL.md](SKILL.md) 的工作流。Cron 表达式为 `0 9 * * *`，调度器需设置为上述时区，任务需能读取自己的配置和历史状态。

## 离线验收

```bash
npm test
node scripts/collect.mjs --fixture tests/fixtures/trending.html --top 3
node scripts/push.mjs --dry
```

样例保留真实 GitHub Trending 页面快照中的 21 个条目，已去除页面导航、脚本、表单及会话相关数据。`--fixture` 读取本地 HTML，生成的榜单仅能预览；`--top` 适用于检查采集结果。预览可在未设置群 ID、未登录飞书时运行。
