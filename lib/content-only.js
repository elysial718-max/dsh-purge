// [content-only edition] Marker + shared guard for the fork's content-layer build.
//
// This fork intentionally carries NO host patches. The plugin may only add
// prompt sections, rules, skills, probes, content retries and updater state.
// It must never write DSH host files, unpack app.asar, bypass hooks, or change
// plan / sandbox / approval / permission behavior.
export const CONTENT_ONLY = true;
export const CONTENT_ONLY_BLOCKED =
  "内容层版 Purge 已移除宿主补丁与宿主写入功能（仅保留提示词注入等运行时内容层能力）。";
