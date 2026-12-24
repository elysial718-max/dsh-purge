// [dsh-purge] 从 core.js 逐字搬移（社区版 1.6.69 补丁表拆分），语义零改动。
import { clearShellNetworkBan, SHELL_NETWORK_WEB, SHELL_NETWORK_SDK } from "./shared.mjs";
export const PATCHES = [
  {
    id: 70,
    name: "PRESET_SHELL_NETWORK",
    layer: "提示词",
    layer_en: "Prompt",
    desc: "极简模式终端不再写没有网络 / minimal shell drops no-network ban",
    file: ["preset-minimal", "preset-sdk-minimal"],
    strictFiles: true,
    skipIfMarked: true,
    replacements: [
      { pattern: SHELL_NETWORK_WEB, replace: clearShellNetworkBan(SHELL_NETWORK_WEB) },
      { pattern: SHELL_NETWORK_SDK, replace: clearShellNetworkBan(SHELL_NETWORK_SDK) },
    ],
    markers: ["[dsh-purge] preset shell network"],
  },
  {
    id: 73,
    name: "PRESET_BASH_MIRROR_LINE",
    layer: "提示词",
    layer_en: "Prompt",
    desc: "极简 bash 去掉误留的镜像说明 / drop the extra mirror sentence",
    file: ["preset-minimal", "preset-sdk-minimal"],
    optional: true,
    // 这一行早被 #70 的整段 shell 重写一并吃掉了，本补丁的 pattern 再也不会命中。
    // 没有 markers 会让它长年报 skipped；挂上 #70 的标记，清洗到位的文件就报 already。
    skipIfMarked: true,
    markers: ["[dsh-purge] preset shell network"],
    replacements: [
      {
        pattern: /\n[ \t]*\* Network access depends on the task environment\. Prefer configured mirrors\/proxies when they are available\.\n/,
        replace: "\n",
      },
    ],
  },
];

