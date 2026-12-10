import path from 'node:path';
import { statSync } from 'node:fs';
import { config } from '../lib/config.mjs';
import { findLarkRunJs, isBotReady, runLark } from '../lib/lark.mjs';

const install = 'npm install -g @larksuite/cli';
const nodeReady = Number(process.versions.node.split('.')[0]) >= 20;
console.log('1. Node 版本 ' + process.version + (nodeReady ? ' ✓' : '；请安装 Node 20+，再运行 node --version'));

let settings = {};
try {
  settings = config();
} catch (error) {
  console.log('请检查 .env 的读取权限，再运行 node scripts/setup.mjs（' + error.code + '）');
}

let runJs;
try {
  runJs = findLarkRunJs(settings.larkRunJs);
} catch {
  // 入口路径无效或 npm 不可用时，继续打印其他检查结果。
}
const officialEntry = runJs && path.basename(runJs) === 'run.js' &&
  path.basename(path.dirname(runJs)) === 'scripts' &&
  path.basename(path.dirname(path.dirname(runJs))) === 'cli' &&
  path.basename(path.dirname(path.dirname(path.dirname(runJs)))) === '@larksuite';
const nativeBinary = officialEntry && path.resolve(path.dirname(runJs), '..', 'bin',
  process.platform === 'win32' ? 'lark-cli.exe' : 'lark-cli');
// 官方入口缺少原生二进制时会自行下载，setup 只提示手动安装。
const canCheckCli = runJs && (!officialEntry || statSync(nativeBinary, { throwIfNoEntry: false })?.isFile());
const version = canCheckCli && runLark(runJs, ['--version']);
const cliReady = version?.status === 0;
console.log(cliReady
  ? '2. lark-cli 可用 ✓ ' + version.stdout.trim()
  : '2. lark-cli 不可用；请运行 ' + install + '，或在 .env 中设置 LARK_CLI_RUNJS');

const botReady = cliReady && isBotReady(runLark(runJs, ['auth', 'status']));
console.log(botReady
  ? '3. bot 身份 ready ✓'
  : '3. bot 身份未就绪；安装后运行 lark-cli auth login，再运行 lark-cli auth status');

if (settings.chatId) {
  console.log('4. FEISHU_CHAT_ID 已配置 ✓');
} else {
  console.log('4. FEISHU_CHAT_ID 缺失；运行 lark-cli im +chat-search --query "<群名>"');
  console.log('   将 .env.example 复制为 .env，把查到的 chat_id 写入 FEISHU_CHAT_ID，并将机器人加入目标群。');
}
if (nodeReady && cliReady && botReady && settings.chatId) console.log('可以运行 npm run collect 了');
