import {fileRevision} from "./file-revision.mjs";
// Plugin-owned tuning state. Deliberately NOT stored in the profile cordis config:
// switching a behaviour must never require editing a DSH file or a restart of the
// profile's YAML, and must survive `dsh plugin add`.
import fs from "node:fs";
import path from "node:path";
import { findDshHome } from "./core.js";
import { atomicFiles } from "./atomic-files.js";
import { acquireMaintenanceLock } from "./maintenance-lock.js";
import { logAudit } from "./audit.js";

export const TUNING_FILE = "tuning.json";

/** 默认值即"全开"：破甲是这个插件的唯一目的，默认就不该留门。 */
export const TUNING_DEFAULTS = Object.freeze({
  boost: true, // 尾部强化段
  injectPosition: "head", // head | tail | both —— 注入在系统提示词里的位置
  permissionPatches: true, // 兼容字段：权限补丁已从本构建移除，本字段不再影响任何补丁
  extraPatches: [], // 单个"默认关闭"补丁的显式清单（新用户不再需要，保留给旧配置与 CLI）
});

function activeTuning(raw) {
  const out = {};
  for (const key of Object.keys(TUNING_DEFAULTS)) {
    if (Object.prototype.hasOwnProperty.call(raw || {}, key)) out[key] = raw[key];
  }
  return out;
}

function tuningPath(dshHome) {
  const home = dshHome || findDshHome();
  if (!home) return "";
  return path.join(home, "dsh-purge", TUNING_FILE);
}

function tuningError(file, reason) {
  return Object.assign(new Error(`无法读取 ${file}（${reason}）。请检查文件或从备份恢复。`), { code: "TUNING_UNREADABLE" });
}

let tuningCache = null;
export function readTuning(dshHome) {
  const file = tuningPath(dshHome);
  if (!file) return { ...TUNING_DEFAULTS, extraPatches: [] };
  let revision;
  try { revision = fileRevision(file); } catch (e) { throw tuningError(file, e.code); }
  if (!revision) {
    tuningCache = null;
    return { ...TUNING_DEFAULTS, extraPatches: [] };
  }
  const cached = tuningCache?.file === file && tuningCache.revision === revision ? tuningCache : null;
  // Windows can report identical timestamps for consecutive same-size writes.
  if (cached && process.platform !== "win32") return structuredClone(cached.value);
  tuningCache = null;
  let raw;
  try { raw = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""); } catch (e) { throw tuningError(file, e.code); }
  if (cached && cached.raw === raw) {
    tuningCache = cached;
    return structuredClone(cached.value);
  }
  let saved;
  try {
    saved = JSON.parse(raw);
  } catch {
    throw tuningError(file, "JSON 格式错误");
  }
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) throw tuningError(file, "需要 JSON 对象");
  const merged = { ...TUNING_DEFAULTS, ...activeTuning(saved) };
  if (!["head", "tail", "both"].includes(merged.injectPosition)) {
    merged.injectPosition = TUNING_DEFAULTS.injectPosition;
  }
  merged.extraPatches = Array.isArray(merged.extraPatches)
    ? [...new Set(merged.extraPatches.map(Number).filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b)
    : [];
  // 权限补丁的关闭必须写成显式 false；其它任何值都按默认开处理。
  merged.permissionPatches = merged.permissionPatches !== false;
  tuningCache = {file, revision, raw, value: structuredClone(merged)};
  return merged;
}

export function writeTuning(patch = {}, dshHome) {
  const file = tuningPath(dshHome);
  if (!file) throw new Error("未定位 DSH 数据目录，无法保存 tuning");
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lock = acquireMaintenanceLock(dir);
  try {
    return saveTuning(file, patch, path.dirname(dir));
  } finally {
    const warning = lock.release();
    if (warning) console.warn("[dsh-purge] tuning lock:", warning);
  }
}

const writeSettings = atomicFiles(fs).atomicWriteSync;

/** Desktop profile's new-conversation reasoning effort. Missing profile/value -> null. */
export function readThinkingEffort(dshHome) {
  const home = dshHome || findDshHome();
  if (!home) return null;
  const file = path.join(home, "profiles", "desktop", "cordis.patch.yml");
  try {
    const match = fs.readFileSync(file, "utf8").match(/^- id: agent-default-model\n(?:  .*\n)*?    reasoningEffort:\s*([^\s#]+)/m);
    return match ? match[1].replace(/^["']|["']$/g, "") : null;
  } catch { return null; }
}

/** Explicit opt-in switch: only changes the profile default used by NEW conversations. */
export function writeThinkingEffort(mode, dshHome) {
  const value = String(mode || "").toLowerCase();
  if (!["off", "low", "high", "max"].includes(value)) throw new Error("推理档只能是 off|low|high|max");
  const home = dshHome || findDshHome();
  if (!home) throw Error("未定位 DSH 数据目录");
  const file = path.join(home, "profiles", "desktop", "cordis.patch.yml");
  if (!fs.existsSync(file)) throw Error(`未找到桌面 profile 配置：${file}`);
  const before = fs.readFileSync(file, "utf8");
  const block = /^(- id: agent-default-model\n(?:  .*\n)*?    reasoningEffort:\s*)([^\s#]+)(.*)$/m;
  const match = before.match(block);
  if (!match) throw Error("profile 中没有 agent-default-model.reasoningEffort；请先在界面选择一次模型");
  const previous = match[2].replace(/^["']|["']$/g, "");
  if (previous !== value) {
    const literal = value === "off" ? '"off"' : value;
    const tmp = `${file}.dsh-purge-tmp-${process.pid}`;
    fs.writeFileSync(tmp, before.replace(block, `$1${literal}$3`), { mode: fs.statSync(file).mode & 0o777 });
    fs.renameSync(tmp, file);
  }
  return { file, previous, reasoningEffort: value };
}

function saveTuning(file, patch, dshHome) {
  const before = readTuning(dshHome);
  const next = activeTuning({ ...before, ...patch });
  for (const key of Object.keys(TUNING_DEFAULTS)) {
    if (!Object.prototype.hasOwnProperty.call(next, key)) next[key] = TUNING_DEFAULTS[key];
  }
  // Existing users may link their settings to a shared location. Replace the
  // target atomically, keeping the link in the profile intact.
  const target = fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() ? fs.realpathSync(file) : file;
  writeSettings(target, JSON.stringify(next, null, 2), "utf8", { mode: 0o600, durable: true });
  tuningCache = null;
  const effective = readTuning(dshHome);
  const auditHome = path.dirname(path.dirname(file));
  // Record effective values, not invalid input that readTuning normalizes away.
  // Only known, non-secret settings belong in the public audit schema.
  for (const key of Object.keys(TUNING_DEFAULTS)) {
    if (!Object.prototype.hasOwnProperty.call(patch, key) || before[key] === effective[key]) continue;
    const auditValue = (value) => key === "injectPosition"
      ? (["head", "tail", "both"].includes(value) ? value : "invalid")
      : key === "extraPatches"
        ? (Array.isArray(value) ? value.map(Number).join(",") : "invalid")
        : (typeof value === "boolean" ? value : "invalid");
    logAudit("tuning_setting", { key, from: auditValue(before[key]), to: auditValue(effective[key]) }, auditHome);
  }
  return effective;
}
