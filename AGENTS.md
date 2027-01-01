# AGENTS.md — dsh-purge 内容层魔改版（elysial718-max fork）

当前版本：**1.9.15** · 基于上游 1.9.13 · 仅运行时内容层，无宿主补丁。

## 不可违反的边界

1. **不要恢复或重新加入宿主补丁**：`ALL_PATCHES` 必须保持为空；不要写入 `app.asar`、DSH 源码、shims、启动器或 hooks。
2. **不要改官方计划模式、沙箱、审批、权限或工具上限**；`hooksDenyBypass` 恒为关闭。
3. `purge_apply` / `purge_revert` 工具与 `apply` / `revert` / `pause` / `uninstall` / `runtime-repair` / `hooks-deny` / `restart` / `liangshen` 路由已禁用；保持禁用。
4. 注入默认覆盖全部预设、全部模型、全部会话：`presetMode: all`、`includeModels: []`、不排除 provider/model/session。
5. 不要覆盖用户已有的 `$DSH_HOME/prompt-inject.md`（除非用户明确保存）。
6. 更新源只能是本仓库 `elysial718-max/dsh-purge`；`package.json` 的 `repository.url` 必须保持 `git+https://github.com/elysial718-max/dsh-purge.git`（旧版更新器会校验）。

## 运行时结构

- `lib/index.js`：插件入口、注入 section 注册、内容层 HTTP 路由、被禁用的宿主路由守卫。
- `lib/core.js`：上游核心工具函数；所有宿主写入函数在 `CONTENT_ONLY` 下直接拒绝/空操作。
- `lib/patches/index.mjs`：`ALL_PATCHES = []`、`PATCH_DISPLAY_GROUPS = {}`；`lib/patches/shared.mjs` 仅保留 core 引用到的纯字符串辅助。
- `lib/selfcheck.js`：只检查 `prompt-inject.md` 与 `dsh-purge/tuning.json`。
- `bin/community.js`：`status` / `selfcheck` / `probe` / `boost` / `retry` / `inject` / `update` 等；宿主补丁命令返回错误。
- `packages/purge-panel/src/shared/content-only.js`：`CONTENT_ONLY = true`；面板隐藏所有宿主补丁界面。
- `client.js`：由 `node packages/purge-panel/scripts/build.mjs --community` 生成，修改面板源码后必须重建。

## 发布流程（repo-first）

1. 在 `elysial718-max/dsh-purge` 的 `custom/content-only` 分支修改并测试。
2. 升 `package.json` / `package-lock.json` 版本、加 `docs/releases/<version>.md`、重建 `client.js`。
3. `npm pack --ignore-scripts` 生成 `dsh-purge-community-<version>.tgz`；另存一份 `dsh-purge-community.tgz`；生成 `SHA256SUMS.txt`。
4. 创建 `v<version>` tag 和 GitHub Release（非 draft、非 prerelease），上传上述三个资产。
5. 通过 DSH 官方 CLI 或 Purge 面板更新到新版本，完整退出并重开 DSH 后验证注入与面板。

## 常用验证

```powershell
node --check lib/index.js
node --check lib/core.js
node --check lib/selfcheck.js
node --input-type=module -e "import('./lib/index.js').then(async m => { const sc = await import('./lib/selfcheck.js'); console.log(typeof m.apply, (await sc.selfCheck('', process.env.DSH_HOME)).state); })"
node bin/community.js selfcheck --text
node packages/purge-panel/scripts/build.mjs --community
```
