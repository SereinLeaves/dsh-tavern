# 夜航酒馆集成 · QA 验收报告

日期：2026-12-12 · 分支：`feature/night-voyage-ui` · 验收人：team-lead（自动化）

## 结论

**静态验收（构建层）全部通过；真实 GUI 端到端走查因环境额度限制未能完成**，留待人工按 `INTEGRATION.md` 第 5 节执行。

| 验收层 | 状态 | 说明 |
|---|---|---|
| 构建与产物 | ✅ PASS | build 三产物齐全，六功能代码进入产物 |
| 全量 verify | ✅ PASS | 退出码 0，118 项断言 + 28 个 node:test 全过，0 fail |
| 前后端契约 | ✅ PASS | 5 个契约测试钉死 12 个前端方法的 path/method/body |
| 环境准备 | ✅ PASS | 旧快照已备份，新 `lib/` 已同步进 DSH profile 并校验 |
| GUI 端到端（P0 闭环 + 六功能 + 视觉） | ⏸ BLOCKED | 视觉决策工具额度耗尽（HTTP 429），无法自动获取点击坐标 |

## 静态验收明细（已通过）

### 1. 构建与产物
- `npm run build`：绿。产物 `lib/index.js` 260KB（宿主）、`lib/client.js` 251KB（浏览器）、`lib/index.d.ts` 54KB。
- 产物抽查（`grep lib/client.js`）：`player-profiles` 7 处、`memory-draft`/`group-send`/`messages/checkpoint`/`messages/branch` 各 1 处、中文文案「总结经历」3 /「群聊发送」3 /「在场人物」2 /「剧情存档」2 /「玩家档案」8 /「背景亮度」1，全部进入产物。
- 响应式断点：`@media (width<=900px)` 与 `(width<=560px)` 已编译进产物（构建工具把 `max-width` 优化成 `width<=` 语法）。
- 三态配色：`data-style` 绑定、`--nvt-accent` 暖金值、圆形光晕 gradient 均在产物中。

### 2. 全量 verify
- `npm run verify` 退出码 0。
- 5 组 node:test：5/5、2/2、8/8、8/8、5/5，全 pass。
- 118 行 PASS 断言，0 fail。
- typecheck：仅剩宿主缺 `.d.ts` 的历史级联错误（TS7016/TS7006），为已知环境约束，无新增错误。

### 3. 前后端契约（`scripts/verify/client-api-t5.mjs`，本次新增）
用 mock fetch 捕获真实 `tavernApi` 单例发出的请求，逐方法断言：
- 玩家档案 CRUD：`POST/PUT/DELETE /tavern/player-profiles[/:id]`
- 存档点 + 分支：checkpoints 列表 / 打开 / messages/checkpoint / messages/branch，含 URL 编码校验
- 经历：`PUT .../memories/:id` + `POST .../memory-draft`
- 群聊：`POST .../enter` + `POST .../group-send`
- state 快照与样式设置无回归
5 个测试全绿，已挂进 `verify:regressions`，随 `npm run verify` 一起跑。

## 环境准备明细（已通过）

1. **本机环境探测**：`dsh` CLI 不在 PATH；DSH 为桌面应用 `/Applications/DeepSeek Harness.app`（0.2.2-rc.5），profile 目录 `~/.dsh/profiles/desktop`，加载路径已由进程参数确认（`...dsh-desktop-host ... /Users/lihengliang/.dsh/profiles/desktop`）。
2. **旧快照备份**：`~/.dsh/profiles/desktop/node_modules/dsh-tavern/lib` → `~/.dsh/profiles/desktop/node_modules/dsh-tavern.lib.bak-20261212-182753`（3.5MB，含用户原有多个 .bak 文件，完整保留）。
3. **同步新 lib**：`DSH_HOME=~/.dsh DSH_TAVERN_PROFILE=desktop node scripts/sync-profile.mjs` 成功。校验 profile 内 `lib/client.js` 已为 250940 bytes（新版），含 12 处新功能关键词、`data-style` 绑定、900px 断点。

> 数据目录 `~/.dsh/tavern` 与 `~/.dsh/night-voyage-tavern` 全程未触碰。

## GUI 端到端阻塞说明

- DSH 应用已成功启动（PID 3265/3299），窗口存在（CGWindowList 确认 layer=0 的正常窗口），并已在屏幕前台显示，可见 SillyTavern 工作区与既有会话列表。
- 但自动化点击依赖的视觉决策服务返回 `HTTP 429 额度已用尽`，无法获取界面元素的点击坐标；按工具约束不允许自行读图猜测坐标操作。
- 这是账户资源问题，与代码无关。

## 人工验收路径（待执行）

按 `INTEGRATION.md` 第 5 节操作，重点：

1. **P0 闭环**：角色库多选登场（第 1 位主角★）→ 进入会话 → 发送消息收到回复；左侧 10 屏均可切换。
2. **六功能**：玩家档案 CRUD 与 `{{user}}` 展开；经历「总结经历」草稿流与自动条目撤回；存档点存档/回到/开分支；群聊策略与在场人物点名接话；背景亮度滑块刷新后保留；思维链原文/译文切换。
3. **视觉与响应式**：设置屏切换三态配色（跟随 DSH / 经典酒馆 / 经典夜航）即时生效；窗口缩至 900px / 560px 以下，左栏逐级收窄、两栏屏堆叠、无横向滚动条。
4. 验收通过后即可提交（提交策略由用户决定）。

## 回滚（如需）

若需恢复验收前的插件副本：
```bash
rm -rf ~/.dsh/profiles/desktop/node_modules/dsh-tavern/lib
mv ~/.dsh/profiles/desktop/node_modules/dsh-tavern.lib.bak-20261212-182753 \
   ~/.dsh/profiles/desktop/node_modules/dsh-tavern/lib
```
