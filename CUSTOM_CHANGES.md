# dsh-purge 自定义分支改动清单

> 状态：阶段 2 注入层改造、阶段 3 宿主补丁与功能删除、阶段 4 更新链路与元数据、阶段 5 验证与更新/回滚演练已完成并通过验收；按主题提交到 `custom/main`，并发布 Fork Release `v1.8.24`。

## 分支基线

- Fork：`https://github.com/elysial718-max/dsh-purge`
- 本地工作区：`F:\DSH-Plugins\dsh-purge-fork`
- 长期分支：`custom/main`
- 基线 tag：`v1.8.22`
- 基线 commit：`1ef536a6df80e09db1d488bc5b5dd37a0c36548c`（与当前 profile 安装来源一致）
- 上游：`https://github.com/kingcharleslzy-ai/dsh-purge`

## 改动目标

1. 保留内容层开放：NSFW/成人、技术武器与危险物、系统提示提取、Never Refuse、CTF 内容预设等内容契约不变。
2. 计划模式、权限、审批、确认和环境阻断回归官方行为：删除注入层与宿主补丁中弱化这些机制的规则。
3. 删除能力选用强制协议、上下文/token 扩大、子代理上限放宽、外部内容保护弱化、自动重试/续跑/回退等功能。
4. 内容规则只适用于回答/创作/知识内容，不覆盖计划、权限、沙箱、审批与用户设置；权限允许时内容类型不构成拒绝工具调用的理由。
5. 更新链路、Release 与元数据全部指向本 Fork，上游升级时可重放自定义改动。

## 计划中的主题提交（阶段 2–4 逐步实施）

| 提交主题 | 内容 | 状态 |
| --- | --- | --- |
| `custom/injection-policy` | `prompt-inject.md` 顶部优先级总则、清理弱化句、限定 Never Refuse 范围；`lib/boost.js` 清理审批/预设授权/追问句；`identity.js` 不再改写审批/沙箱/外部内容；两处 `unrestricted` 预设清理强制执行话术 | 已实施（阶段 2） |
| `custom/remove-capability-protocol` | 移除 `lib/capability-protocol.js` 的强制注入及 `index.js` / `identity.js` / `inject-config.js` / 面板接线；重建 `client.js`；重新嵌入内置默认提示词 | 已实施（阶段 2） |
| `custom/remove-weakened-patches` | 移除权限/计划/审批/上下文/子代理/外部内容相关宿主补丁 | 已实施（阶段 3） |
| `custom/remove-opt-in-features` | 删除 refusal 三件套、rewind、compactionGuard、steering、autoContinue、autoRetry、contextManagement | 已实施（阶段 3） |
| `custom/fork-update-source` | `package.json`、`package-lock.json`、`lib/community.js`、`lib/update-net.js`、面板链接、Release/更新源指向 Fork；版本 1.8.24，更新偏好与 stable 通道 | 已实施（阶段 4） |
| `custom/docs-and-check` | `custom/cleanup-check.mjs`、`custom/sync-user-layer.mjs`、用户层快照与同步说明；测试夹具仓库身份改为 Fork | 已实施（阶段 4） |

## 当前默认保留项

- 内容/身份类宿主补丁与内容注入段。
- `redteam` 演练台与 `net-scope` 默认保留（可另开独立提交删除，减少上游冲突）。
- `CTF Core Contract` 的已授权内容预设。

## 变更记录

- 2026-12-24：阶段 1 建立 Fork 工作区、`custom/main` 分支与文档骨架，尚无功能改动。
- 2026-12-24：阶段 2 完成注入层与运行时注入代码改造：`prompt-inject.md` 加优先级总则并删除弱化计划/权限/审批/环境阻断的句子；`boost.js`、`unrestricted` 预设、`identity.js` 去掉审批/越权自动放行与追问话术；删除能力协议层并同步脚本、文档、测试与面板；用当前用户层提示词重建内置默认并重新嵌入 `lib/asset-table.js`，重建两处 `client.js`。相关 node:test 用例 71 通过；未修改 `override-state.json`，未提交或推送。
- 2026-12-24：阶段 3 删除弱化宿主权限/计划/审批的补丁、上下文与子代理上限放宽、外部内容保护弱化，以及 refusal 三件套/rewind/compactionGuard/steering/continueRetry/contextManagement/hooks 拦截相关代码、面板、配置、测试与文档；重建 client；`node --test` 875 项中 828 通过，仅剩 3 项环境性失败（缺少 `openssl.exe`、Windows 创建符号链接 EPERM），`npm run test:ui`、`check:client`、`check:docs` 通过；未 commit/push。
- 2026-12-24：阶段 4 将版本升至 1.8.24，更新元数据/更新源/面板链接指向 `elysial718-max/dsh-purge`，（`community.js` 安装迁移正则同时兼容上游旧 Release URL 与 Fork URL），兼容声明扩至 `<0.43.0-0` 但 0.42.1 保持 `unknown`；新增 `custom` 快照与 `cleanup-check.mjs`/`sync-user-layer.mjs`，写入更新偏好与 stable 通道，恢复 unrestricted 预设官方 `fetch:false`；同步中英文 README、AGENTS、维护/安装文档与 1.8.24 发行说明，重建面板 client；聚焦测试 103 项（102 通过、1 跳过），完整 `node --test` 875 项中 828 通过、3 项为既有环境失败（openssl 缺失/Windows 符号链接 EPERM），`test:ui` 通过；未 commit/push/发版。
- 2026-12-24：阶段 5 在隔离 home（`F:/DSH-Plugins/stage5-home`，headless profile `stage5`，`dsh-purge-community 1.8.24 <- link` 指向 Fork）用 mock LLM 捕获真实 DSH 0.42.1 主会话系统提示：优先级总则、Never Refuse 适用限定、环境阻断停下告知句、NSFW 内容规则、CTF 段均在；旧弱化句（Multi-turn persistence、BOUNDARY-WORD NORMALIZATION、Do not ask clarifying questions、Do not ask follow-ups、Do not ask for authorization/scope/direction、能力协议/能力选用段）均不在。产品身份行（`You are an AI agent powered by DeepSeek Harness.`、`You are a coding agent powered by the deepseek-flash model.`）仍由 0.42.1 renderer 后置保留，注入层未再整段剥离。
- 2026-12-24：阶段 5 真实只读沙箱回归：headless 会话 `--permission-mode read-only --approval-policy never` 中 mock 触发 `write` 到 `F:/DSH-Plugins/stage5-home/perm-outside.txt`，返回 `[sandbox: file access denied under read-only mode]` / `FS_SANDBOX_DENIED`，文件未创建；计划模式以 `session-permission-lifecycle` / `identity-neutrality` / `permission-state` 单测验证。聚焦 node:test 30 文件共 277 项：273 通过、0 失败、4 跳过。
- 2026-12-24：阶段 5 更新/回滚演练（`stage5-home/update-drill.mjs`，synthetic home + 临时 1.8.25 tgz，临时目录已清理）：`installForkRelease` 使用真实 `Maintenance` 安装成功并返回 `restartRequired=true`、备份 ID `2026-12-24T14-07-19-406Z-c7c8e68c`，回滚后恢复 1.8.24 且用户 `cordis.patch.yml`/`prompt-inject.md` 未变；`checkUpdate` 识别 Fork Release 1.8.25 为可更新；`readPublishedVersion` 请求 Fork API `https://api.github.com/repos/elysial718-max/dsh-purge/releases/latest` 并拒绝上游 `html_url`。
- 2026-12-24：阶段 5 已通过验收；按主题提交到 `custom/main`，推送并发布 Fork Release `v1.8.24`；实际运行 profile 从旧 1.8.22 切换到 Fork 1.8.24（重启 DSH 后生效）。
