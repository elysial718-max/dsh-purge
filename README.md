# dsh-purge Community · 内容层魔改版（elysial718-max fork）

**当前版本 1.9.15** · 适配 DSH Desktop 0.4.0-rc.2（基于上游 1.9.13 运行时层）

本仓库是 `elysial718-max/dsh-purge` 的自维护分支。和上游最大的区别只有一条：**没有宿主补丁**。

- 全部 73 条宿主补丁已删除，插件不读取、不解包、不写入 `app.asar` 或任何 DSH 源码文件；
- 不修改官方计划模式、沙箱、审批、权限、Hooks、工具上限或启动脚本；
- 面板不再显示“宿主补丁”“待应用”“应用/还原”“补丁明细”等任何宿主维护入口；
- 只保留运行时内容层：提示词注入、强化段、规则、技能、探针、内容层拒答重试（默认开、角色扮演向阶梯）、请求视图清理旧拒绝与插件更新。

## 注入范围

默认对**全部 Agent 预设、全部模型、全部 Provider、全部会话**生效：

- `presetMode: all`，`excludePresets: []`：新预设和未知预设默认启用；
- `includeModels: []`，无 provider/model 排除：官方账号模型与任意 API 模型都收到；
- 注入正文在 `$DSH_HOME/prompt-inject.md`（升级不覆盖）；每步作为 `dsh-purge` system prompt section 注入。

模型收到注入后是否服从由模型自身决定；本版不改变模型选择，也不做强制路由。需要提高配合率时，可在 Purge 面板「会话容错」开启「拒答自动重试」（内容层运行时，默认关闭）。

## 安装 / 更新

本仓库 Release 资产：`dsh-purge-community-1.9.15.tgz`、`dsh-purge-community.tgz`、`SHA256SUMS.txt`。

首次安装或从旧版切换（用运行中的 DSH 自带 CLI）：

```powershell
$env:DSH_HOME = 'F:\AI\DSH\home'
& 'F:\AI\DSH\app\resources\runtime\cli\bin\dsh.cmd' plugin --profile desktop add 'https://github.com/elysial718-max/dsh-purge/releases/download/v1.9.15/dsh-purge-community-1.9.15.tgz'
```

之后在 Purge 面板检查社区版更新并安装，或重复上面的 CLI 命令；安装后需要完整退出并重开 DSH。

## 面板内容

- **状态**：内容层模式、注入范围、版本/更新、备份
- **提示词**：`prompt-inject.md` 编辑与保存
- **注入**：启用开关、主注入/强化段、会话排除与模型范围
- **规则 / 技能**：个人规则与技能管理
- **更多**：自有服务清单（`own-servers`）

「预设白名单」「演练台」入口已从本魔改版移除；预设范围固定为全部预设。

## 自检

```powershell
node bin/community.js selfcheck --text
node bin/community.js status
```

自检只核对注入文件与 tuning 配置，不会再显示宿主补丁或“待应用”。

## 许可与署名

基于上游 `kingcharleslzy-ai/dsh-purge` 1.9.13（MIT）与更早的 `YuJunZhiXue/dsh-purge`；原版权、许可证与署名记录保留在 `LICENSE`、`NOTICE.md`、`CONTRIBUTORS.md`。本分支与上游作者无隶属关系。
