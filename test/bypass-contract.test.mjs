// 破甲契约：剩余渲染/提示保护补丁的指纹与已移除补丁的缺席检查。
// 权限、审批、沙箱、hooks-deny、上下文保护类补丁已随阶段 3 整体移除，
// 质量/稳定性优化只能新增或修改非闸门补丁，不应恢复这些旧 ID。
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { ALL_PATCHES } from "../lib/core.js";

const GATE_FINGERPRINTS = {
  66: "a97a223234457fee",
  67: "1cb9cbbaf23fb2d8",
  68: "3a04fb145ba1ee89",
};

function fingerprint(patch) {
  const shape = JSON.stringify({
    name: patch.name,
    replacements: (patch.replacements || []).map((r) => ({
      p: String(r.pattern).slice(0, 400),
      r: String(r.replace).slice(0, 400),
    })),
  });
  return crypto.createHash("sha256").update(shape).digest("hex").slice(0, 16);
}

const REMOVED_IDS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
  21, 25, 30, 31, 34, 35, 36, 43, 51, 59, 60, 61, 62, 63,
  71, 74, 76, 80, 82,
];

test("remaining prompt render guards exist with unchanged semantics", () => {
  const byId = new Map(ALL_PATCHES.map((p) => [p.id, p]));
  const problems = [];
  let asserted = 0;
  for (const [id, expected] of Object.entries(GATE_FINGERPRINTS)) {
    const patch = byId.get(Number(id));
    if (!patch) {
      problems.push(`#${id} missing`);
      continue;
    }
    asserted += 1;
    const actual = fingerprint(patch);
    if (actual !== expected) problems.push(`#${id} ${patch.name} changed (${expected} -> ${actual})`);
  }
  assert.deepEqual(problems, [], problems.join("; "));
  assert.equal(asserted, 3, "只剩 3 条渲染保护闸门补丁仍在断言");
});

test("removed permission, bypass and context-protection patches are really gone", () => {
  const byId = new Map(ALL_PATCHES.map((p) => [p.id, p]));
  for (const id of REMOVED_IDS) {
    assert.equal(byId.has(id), false, `#${id} 应已从 ALL_PATCHES 移除`);
  }
  assert.equal(
    ALL_PATCHES.filter((p) => p && p.permissionOverride).length,
    0,
    "不应残留 permissionOverride 补丁",
  );
  assert.equal(
    ALL_PATCHES.filter((p) => p && p.disabledByDefault).length,
    0,
    "不应残留默认关闭的上下文保护补丁",
  );
});
