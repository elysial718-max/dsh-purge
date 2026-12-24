# 上游同步与发布流程

> 状态：阶段 2 注入层改造、阶段 3 宿主补丁与功能删除、阶段 4 更新链路与元数据、阶段 5 验证与更新/回滚演练已完成并通过验收；按主题提交到 `custom/main`，并发布 Fork Release `v1.8.24`。配合 `CUSTOM_CHANGES.md` 使用。

## 远端与基线

| 名称 | URL | 用途 |
| --- | --- | --- |
| `origin` | `https://github.com/elysial718-max/dsh-purge.git` | 本 Fork，发布 Release 与安装包 |
| `upstream` | `https://github.com/kingcharleslzy-ai/dsh-purge.git` | 只读上游 |

- 长期分支：`custom/main`，基线 `v1.8.22`（`1ef536a6df80e09db1d488bc5b5dd37a0c36548c`）。
- 克隆时上游 `master` 已到 1.8.23（文档显示其已调整部分功能），但本分支固定在当前运行的 1.8.22；后续同步上游时重新评估这些差异。

## 上游发布新版本时

1. 获取引用与标签：
   ```powershell
   git fetch origin --prune --tags
   git fetch upstream --tags
   ```
2. 以新的上游 tag 建立同步分支：
   ```powershell
   git switch -c sync/upstream-vX.Y.Z vX.Y.Z
   ```
3. 按 `CUSTOM_CHANGES.md` 记录的主题提交逐项重放（cherry-pick）到同步分支，并按文档处理冲突。
4. 运行静态校验（`custom/cleanup-check.mjs`）、`node --check` 与插件加载测试。
5. 全部通过后再更新 `custom/main`，打 Fork 版本标签并发布 Fork Release + tarball；未通过不得发版，避免 updater 拉取坏包。
6. 更新 profile 安装源到 Fork Release 后，按阶段 5 方案做回归测试与回滚演练。

## DSH 宿主升级时

1. 更新 `package.json` 的 `dsh.compatibility` / `dshReleases` 前先在本机 DSH 实测加载与补丁锚点。
2. 检查保留的宿主补丁锚点是否 0 命中；锚点漂移先修复再发版。
3. 静态校验和运行时校验（新会话系统提示、计划模式、权限提示、内容回归）全部通过后才发布。

## 回滚

- 插件安装回滚：从阶段 0 备份 `F:\DSH-Plugins\backups\20261224-183546` 恢复，或重装上游 `github:kingcharleslzy-ai/dsh-purge#1ef536a6...`。
- 用户层文件回滚：恢复备份中的 `prompt-inject.md`、`.agent-presets`、`dsh-purge`、`redteam`。

## Fork 标签规则（阶段 4 确定）

- 更新器 `lib/update.js` 的 `FORK_RELEASE_RE` 只接受 `^v\d+\.\d+\.\d+$`，`-custom.N` 标签会被过滤；因此 Fork 发行使用普通三段 semver 标签，不带预发布后缀。
- 当前 Fork 发行版本从 `v1.8.24` 开始（上游已占用 `v1.8.23`）。每次发版须同步 `package.json`、`package-lock.json`、`docs/releases/<version>.md`、`release-notes.md`、README/AGENTS/维护与安装文档，并运行 `npm run check:docs`。
- Release 必须创建在本 Fork（`elysial718-max/dsh-purge`）并附上 `dsh-purge-community-<version>.tgz` 与校验文件；更新器只读取本 Fork 的 releases。发布后不要回退到上游更新源。

## 自维护脚本

- `npm run check:custom`（即 `node custom/cleanup-check.mjs`）：静态检查 Fork 元数据、版本、已删除模块、注入层标记、用户层快照与发行文档；失败退出 1，不访问网络、不改文件。
- `node custom/sync-user-layer.mjs`：默认只读比较 `custom/prompt-inject.local.md` → `$DSH_HOME/prompt-inject.md`、`custom/presets/unrestricted/agent.cordis.yml` → `$DSH_HOME/.agent-presets/unrestricted/agent.cordis.yml`；有差异退出 1。`--apply` 会先备份到 `$DSH_HOME/dsh-purge/user-layer-backups/<timestamp>/`（含 manifest）再原子写入。脚本不重启 DSH，也不自动运行；DSH_HOME 默认 `~/.dsh`，可用环境变量覆盖。

## 阶段 5 验证记录

- 真实 DSH 0.42.1 headless + Fork link 插件的系统提示捕获、只读沙箱拒绝回归、聚焦单测与更新/回滚演练均见 `CUSTOM_CHANGES.md` 阶段 5 记录。
- 更新演练仅在隔离 synthetic home 进行，不改官方 profile；验收后已 commit/tag/push 并发布 Fork Release `v1.8.24`，线上更新源可用。
- 实际 profile 从旧 1.8.22 切换到 Fork 1.8.24，需重启 DSH 后生效；发布过程不自动点“应用”。
