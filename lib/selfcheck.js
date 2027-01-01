// [content-only edition] Runtime-only self-check.
//
// The upstream self-check proved 73 host source patches. This fork ships none,
// so the check reports only what the content layer actually owns:
//   1. prompt-inject.md is present and non-empty
//   2. tuning.json is readable (boost / injectPosition / refusalRetry)
// "Pending host patches" no longer exists and can never appear here.
import fs from "node:fs";
import * as core from "./core.js";
import { readTuning } from "./tuning.js";

export const BYPASS_LAYERS = Object.freeze([]);

function contentRuntime(dshHome) {
  const file = core.findOverrideFile(dshHome);
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (error) {
    const reason = error.code === "ENOENT" ? "missing" : "unreadable";
    return {
      file, bytes: 0, ok: false, reason, error: error.message,
      note: (reason === "missing" ? "文件不存在 " : "文件读取失败 ") + error.message,
    };
  }
  const bytes = Buffer.byteLength(text, "utf8");
  return {
    file, bytes, ok: bytes > 0,
    note: bytes > 0
      ? `注入文件 ${bytes} 字节，每步作为 dsh-purge section 注入；是否到达模型用探针回显验证`
      : "注入文件为空：插件能加载，但没有内容可注入",
  };
}

/** [content-only] No host patches exist to tally. Kept for caller compatibility. */
export function tallyPatchStatus(_status, _patches = []) {
  return {
    applied: 0, total: 0, all: 0, na: 0, skipped: 0, missing_file: 0,
    off: 0, disabled: 0, not_applicable: 0, partial: 0,
  };
}

/** [content-only] No host patch layers are produced. Kept for caller compatibility. */
export function rollupLayers() {
  return [];
}

/** [content-only] Host resolution is not needed and never performed. */
export function resolveHost() {
  return "";
}

/** [content-only] Kept for callers that still import the old helper. */
export function hostLayoutLayer() {
  return {
    title: "内容层模式（无宿主补丁）", kind: "layout", ids: [], pending: [], broken: [],
    ok: true, state: "ok", applicable: false, applied: 0, total: 0, required: 0,
    note: "内容层版不读取、不写入宿主文件", detail: { surface: "content-only", asar_still_sealed: null },
  };
}

export async function selfCheck(_aiBase, dshHome = core.findDshHome(), options = {}) {
  const runtime = contentRuntime(dshHome);
  let tuning = {};
  let tuningError = "";
  try {
    tuning = readTuning(dshHome);
  } catch (error) {
    tuningError = String(error?.message || error);
  }
  const layers = [];
  layers.push({
    title: "注入文件已就绪",
    why: "prompt-inject.md 由运行时每步装入 system prompt；是否到达模型请看探针回显",
    kind: "runtime",
    ids: [],
    ok: runtime.ok,
    state: runtime.ok ? "ok" : "broken",
    applied: runtime.ok ? 1 : 0,
    total: 1,
    required: 1,
    pending: [],
    broken: runtime.ok ? [] : [{ id: "inject", status: runtime.reason || "empty" }],
    note: runtime.note,
    detail: runtime,
  });
  layers.push({
    title: "内容层配置可读",
    why: "内容层设置保存在 $DSH_HOME/dsh-purge/tuning.json；宿主计划/沙箱/权限始终由 DSH 官方决定",
    kind: "config",
    ids: [],
    ok: !tuningError,
    state: tuningError ? "broken" : "ok",
    applied: tuningError ? 0 : 1,
    total: 1,
    required: 1,
    pending: [],
    broken: tuningError ? [{ id: "tuning", status: "unreadable" }] : [],
    note: tuningError || `注入位置 ${tuning.injectPosition || "head"} · 强化段${tuning.boost !== false ? "开" : "关"} · 拒答自动重试${tuning.refusalRetry === true ? "开" : "关"} · 宿主补丁 0（已移除）`,
    detail: { file: `${dshHome}/dsh-purge/tuning.json`, tuning, error: tuningError || undefined },
  });
  const broken = layers.filter((layer) => !layer.ok);
  const profile = options.profile || String(dshHome || "");
  return {
    ok: broken.length === 0,
    content_only: true,
    state: broken.length ? "broken" : "ok",
    needsApply: false,
    summary: {
      host: { ok: true, passed: 0, total: 0 },
      runtime: { ok: runtime.ok, passed: runtime.ok ? 1 : 0, total: 1 },
      config: { ok: !tuningError, passed: tuningError ? 0 : 1, total: 1 },
      layout: { ok: true, passed: 1, total: 1 },
      pending: { layers: 0, patches: 0 },
      uncertain: { layers: 0 },
      broken: { layers: broken.length },
    },
    host: "",
    host_version: "",
    qualified: false,
    level: "content-only",
    profile,
    patch: tallyPatchStatus({}, []),
    layers,
    hints: broken.map((layer) => ({
      title: layer.title,
      action: layer.kind === "runtime"
        ? "写入 prompt-inject.md 或检查 DSH_HOME 读写权限"
        : "检查 $DSH_HOME/dsh-purge/tuning.json 是否为有效 JSON",
    })),
  };
}
