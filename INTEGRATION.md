# 夜航酒馆（Night Voyage Tavern）集成说明

本文记录把「夜航酒馆」10 屏设计从独立原型（`night-voyage-tavern-prototype`）融入上游 `dsh-tavern` 源码的完整改动，供构建、安装与 QA 验收使用。上游插件的通用机制（cordis 集成、安全模型、数据目录、安装依赖）仍以 [`README.md`](./README.md) 为准，本文只讲**集成新增/变更**部分。

> 行为准绳：所有新功能按用户本地 dist 编译产物 `dsh-tavern-personal/dist/dsh-tavern/lib/{client.js,index.js,index.d.ts}` 的实际行为还原，逐项对照过路由、字段与提示词文案，不是凭空设计。

---

## 1. 改了什么

集成分七步完成，工作树累计约 +3600 行（T1–T6 功能代码 + 回归测试）。

### 数据模型与存储（T2）
- `src/types.ts`：新增 `PlayerProfile` / `GroupReplyConfig` / `MemoryEntry` / `CharacterMemory` / `StoryPoint` / `PlayCheckpoint` 等类型；`Play`、`PlaySummary`、`TavernState` 扩展 `playerProfileId(s)` / `characterMemories` / `groupReply` / `presetId` / `authorNote` / `contextExclusions` / `branchOrigin` / `checkpoints` 字段。
- `src/library.ts` + `src/storage.ts`：新增 `playerProfiles` 与 `checkpoints` 两个 collection（每条记录一个 JSON 文件）；存储门面新增 10 个方法（档案 CRUD / checkpoint CRUD），删除会话时级联清理其 checkpoint；`src/index.ts` 透传列表方法。

### 后端 REST API 与会话运行时（T3）
- `src/api.ts`：新增 8 条 REST 路由，均带 host 凭据与 DNS-rebinding 双重防护：
  - `GET/POST/PUT/DELETE /tavern/player-profiles`（玩家档案）
  - `GET /tavern/plays/:id/checkpoints`、`POST /tavern/plays/:id/checkpoints/:cpId`（存档点列表 / 打开）
  - `POST /tavern/plays/:id/messages/checkpoint`、`POST /tavern/plays/:id/messages/branch`（存档 / 开分支）
  - `PUT /tavern/plays/:id/memories/:characterId`、`POST /tavern/plays/:id/memory-draft`（经历保存 / 草稿）
  - `POST /tavern/plays/:id/enter`、`POST /tavern/plays/:id/group-send`（点名接话 / 群聊发送）
  - `state` 快照透出 `playerProfiles` + `groupReply`。
- `src/play.ts`：多 agent 导演新增 `tavern_review_memory` 工具（随正常回复按 interval 轮次检查经历、校验失败两次自动暂停、仅自动条目支持 `supersedes`）；经历作为动态上下文注入角色系统提示；存档点复用现有 `rebasePlaySession`（session fork），存档只记 `StoryPoint` 而非完整事件尾巴；群聊按 `groupReply` 决策自动接话。
- `src/prompt.ts`：`renderPlayerProfile` 把档案 `description` 展开为 `{{user}}`（经 `stripPromptVariables` 与提示词围栏处理），插在角色块之后；`renderAuthorNote` 在世界书之后、收尾规则之前注入作者注。

### 前端壳与令牌层（T4）
- `src/client/TavernView.tsx`：从顶部 5 tab 改为「左侧 64px 图标栏 + 主区」的 **10 屏壳**；`panel` 扩为 10 值（plays/chat/characters/character-detail/lorebook/presets/memory/player-profiles/import/settings），`renderPanel()` 用 switch 路由。
- `src/client/TavernView.module.css`：新增 `--nvt-*` 夜航语义令牌层，与既有 `--tv-*` 并存，默认都落到 `--dsw-*`（跟随 DSH 主题）；经典夜航 `[data-style='nvt']` 绑定暖金配色（背景 `#171512` / 表面 `#1f1c17` / 强调 `#d9b25a` / 文字 `#f3eedf` / 边框 `#2e2a22`）、圆形光晕母题、8pt 栅格、卡片 12px / 按钮 8px 圆角。
- 新增组件：`Sidebar` / `TopBar` / `Avatar` / `CastBar` / `Toggle` / `PlayList` / `CharacterDetail`。原有 5 个面板原样挂进新壳，props 不变。

### 六个特色功能前端（T5）
- 新增三个主屏（替换占位屏）：`MemoryView`（经历记忆）、`PlayerProfilesView`（玩家档案）、`SettingsView`（设置，含样式三态切换）。
- `ChatPanel` 接线：玩家档案下拉、群聊选项（main/others 两行各 auto/click 两态）、在场人物头像栏（点头像请该角色接话）、剧情存档点（存档 / 回到 / 开分支）、`BackgroundBar`（背景亮度 / 文字透明度 / 适配 / 全屏，纯 localStorage）、`ThinkingBlock` 可注入翻译接口（原文/译文切换，技术内容 `notranslate`）。
- `src/client/api.ts`：新增 12 个方法覆盖上述后端路由，沿用既有 fetch 风格。

### 视觉对齐与响应式（T6）
- 两栏屏（经历 / 档案 / 设置）的 `.screenBody` 改为 `stretch`，左右列表与详情各自占满高度并独立滚动，对齐静态稿的 `.v-memory .content` 两栏行为。
- 新增 900px / 560px 两档窄屏断点：窄窗下左栏 64→52→44px 逐级收窄、两栏屏改为上下堆叠（列表限高、详情吃掉剩余高度）、状态行/栏头/顶栏允许折行（样式切换器与删除按钮不丢失）、消息气泡放宽到 95%、网格列宽自适应收缩。

---

## 2. 如何构建

与上游一致（详见 README「安装 / 开发与构建」），集成没有引入新的构建依赖或链接步骤：

```bash
# 依赖：@deepseek-ai/* 需用本机 dsh 安装里的那份（链接方法见 README）
pnpm install --ignore-scripts   # 或 npm ci + 重新建链接
npm run build                    # 产出 lib/index.js（宿主）+ lib/client.js（浏览器）
npm run verify                   # 全量断言 + 回归，退出码 0 即为绿
```

- `lib/` 是构建产物（`.gitignore` 已忽略），不进仓库。
- 类型解析依赖本机 `node_modules/@deepseek-ai` 链接；验证脚本直接用 Node 执行 `.ts`，需 Node ≥ 23.6（或 22.18+ 的类型擦除）。
- `npm run verify:ci` 是不需要宿主链接的免宿主子集，CI 跑的就是它。

---

## 3. 如何安装回 DSH

与上游插件安装方式完全相同（README「安装」一节），集成不改变安装流程：

```bash
# 在仓库根目录（web profile）
dsh plugin add -l .            # 安装 / 升级 bundle
# 重启 dsh web —— 安装或升级 bundle 后必须重启进程
```

- 一条 `cordis.patch.yml` 记录（`insert` 一行 `id: tavern`）同时带上宿主插件与浏览器 UI 两半。
- 开发迭代：如果 profile 里是安装时拷贝的快照（非指向本目录的 link），改完代码执行 `npm run dev:sync` 把 `lib/` 同步进 `$DSH_HOME/profiles/<profile>/node_modules/dsh-tavern/`，再刷新前端。
- 浏览器半通过宿主前端模块表加载，只请求 `react`、`react/jsx-runtime`、`@deepseek-ai/dsh-client-store`（均为宿主基线模块），其余 `@deepseek-ai/*` 引用是 type-only、转译期擦除。

---

## 4. 迁移注意事项

- **数据向后兼容**：新增的 `playerProfiles/` 与 `checkpoints/` collection 是增量目录；老会话没有这些字段时按缺省处理（`playerProfileId` 缺省、`groupReply` 缺省时不自动接话——只有显式设为 `'auto'` 才触发、`characterMemories` 缺省为空）。不需要迁移脚本，旧资料库直接可用。群聊策略只有 `auto`（自动接话）与 `click`（仅点击点名）两态，两个模式位必填。
- **偏好兼容**：样式偏好仍存 `$DSH_HOME/tavern/prefs.json` 的 `style` 字段，取值从原来的 `'dsh' | 'classic'` 扩展为 `'dsh' | 'classic' | 'nvt'`（新增「经典夜航」暖金）。旧值 `'dsh'`/`'classic'` 无需改动。
- **背景亮度是浏览器本地偏好**：`BackgroundBar` 的开关 / 亮度 / 透明度 / 适配 / 全屏状态存于浏览器 `localStorage`，不落库、不随会话或设备同步；换设备需重设。
- **存档点语义**：checkpoint 只保存一个 `StoryPoint`（定位到某条消息或某轮次），打开/分支时复用 `rebasePlaySession` 从该点 fork；它不是完整聊天记录的快照，删除会话会级联删除其 checkpoint。
- **经历自动检查**：自动经历由导演工具在后台按间隔轮次触发，校验失败两次会自动暂停并给出原因；手动条目与自动条目在经历屏分开展示，仅自动条目支持撤回（`supersedes`）。
- **首次启用新功能**：升级后需在设置屏确认模型/provider 与多 agent 开关；玩家档案、经历等新屏首次进入为空，属正常。

---

## 5. QA 验收路径

1. **构建绿**：`npm run build` + `npm run verify`（退出码 0，含新增的前端↔后端契约测试 5 项）。
2. **安装**：按第 3 节安装回本机 DSH web 并重启，浏览器打开酒馆页。
3. **P0 闭环**：角色库多选登场（第 1 位为主角★）→ 进入会话 → 发送消息收到回复；左侧 10 屏均可切换。
4. **六功能**：
   - 玩家档案：档案屏新建/编辑/删除；会话创建表单与设置中可选档案，发送时 `{{user}}` 展开为档案描述。
   - 经历记忆：经历屏选会话/角色 → 「总结经历」生成草稿并确认保存；开启自动检查后随回复积累条目；自动条目可撤回。
   - 剧情存档点：聊天区「存档到这里」→ 折叠区看到存档点 → 回到 / 从存档点开分支。
   - 群聊：新建会话设 main/others 策略；在场人物栏点头像请该角色接话；群聊发送按钮可用。
   - 背景亮度：开关 + 亮度滑块（10–70，默认 30）+ 文字透明度（0–100，默认 50）+ 适配切换 + 全屏；刷新后偏好保留。
   - 思考翻译：思维链展开后可切换原文/译文（未接入翻译组件时优雅回退原文）。
5. **视觉与响应式**：设置屏切换「跟随 DSH / 经典酒馆 / 经典夜航」三态，配色即时生效且互不串色；把窗口缩到 900px 与 560px 以下，左栏逐级收窄、两栏屏堆叠、无横向滚动条。
