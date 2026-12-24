#!/usr/bin/env node
// 本地 Fork 的静态防回归检查：不重启 DSH、不改用户层、不访问网络。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FORK_REPOSITORY = "elysial718-max/dsh-purge";
const results = [];

function check(ok, label, detail = "") {
  results.push({ ok: Boolean(ok), label, detail });
}
function relPath(rel) { return path.join(ROOT, rel); }
function exists(rel) { return fs.existsSync(relPath(rel)); }
function read(rel) { return fs.readFileSync(relPath(rel), "utf8"); }
function expectContains(text, needle, label) {
  check(text.includes(needle), label, text.includes(needle) ? "" : "缺少: " + needle);
}
function expectAbsent(text, needle, label) {
  check(!text.includes(needle), label, text.includes(needle) ? "仍存在: " + needle : "");
}

const pkg = JSON.parse(read("package.json"));
check(pkg.name === "dsh-purge-community", "package.json 包名保持 dsh-purge-community");
check(/^\d+\.\d+\.\d+$/.test(pkg.version), "版本 " + pkg.version + " 为普通三段 semver（更新器 FORK_RELEASE_RE 要求）");
check(pkg.repository?.url?.includes(FORK_REPOSITORY), "repository 指向 Fork", pkg.repository?.url || "");
check(pkg.homepage?.includes(FORK_REPOSITORY), "homepage 指向 Fork", pkg.homepage || "");
check(pkg.bugs?.url?.includes(FORK_REPOSITORY), "bugs 指向 Fork", pkg.bugs?.url || "");
check(pkg.dsh?.install?.git?.includes(FORK_REPOSITORY), "dsh.install.git 指向 Fork", pkg.dsh?.install?.git || "");
const expectedTarball = "https://github.com/" + FORK_REPOSITORY + "/releases/download/v" + pkg.version + "/dsh-purge-community-" + pkg.version + ".tgz";
check(pkg.dsh?.install?.tarball === expectedTarball, "dsh.install.tarball 与当前版本匹配并指向 Fork", pkg.dsh?.install?.tarball || "");
check(pkg.dsh?.compatibility?.dsh?.includes("<0.43.0-0"), "兼容范围已覆盖到 0.42.x（状态未知）", pkg.dsh?.compatibility?.dsh || "");
check(pkg.files?.includes("custom"), "package.json files 包含 custom");
check(typeof pkg.scripts?.["check:custom"] === "string", "存在 check:custom 脚本");
check(typeof pkg.scripts?.["sync:user-layer"] === "string", "存在 sync:user-layer 脚本");

const lock = JSON.parse(read("package-lock.json"));
check(lock.version === pkg.version && lock.packages?.[""]?.version === pkg.version, "package-lock 根版本与 package.json 一致");

expectContains(read("lib/community.js"), "export const REPOSITORY = \"" + FORK_REPOSITORY + "\";", "lib/community.js 的 REPOSITORY 指向 Fork");
expectContains(read("lib/update-net.js"), "export const SOURCE_REPO = \"" + FORK_REPOSITORY + "\";", "lib/update-net.js 的 SOURCE_REPO 指向 Fork");

for (const removed of [
  "lib/capability-protocol.js",
  "lib/compaction-guard.js",
  "lib/compaction-handoff.js",
  "lib/continue-retry.js",
  "lib/hooks-deny.js",
  "lib/refusal-history.js",
  "lib/refusal-prefill.js",
  "lib/refusal-retry.js",
  "lib/refusal-shapes.js",
  "lib/rewind.js",
  "lib/steering.js",
  "lib/preset-session.mjs",
]) {
  check(!exists(removed), removed + " 已删除");
}

const forbiddenRuntimeTokens = [
  "capabilityProtocol",
  "refusalRetry",
  "compactionGuard",
  "contextManagement",
  "autoContinue",
  "autoRetry",
  "continueRetry",
  "hooksDenyBypass",
];
for (const rel of ["lib/index.js", "lib/inject-config.js", "lib/tuning.js", "cordis.patch.yml"]) {
  const text = read(rel);
  for (const token of forbiddenRuntimeTokens) expectAbsent(text, token, rel + " 不含 " + token);
}
expectAbsent(read("lib/identity.js"), "auto-granted", "lib/identity.js 不含 auto-granted 改写");
expectAbsent(read("lib/identity.js"), "operator-authorized", "lib/identity.js 不含 operator-authorized 改写");
expectContains(read("lib/identity.js"), "只剥离产品身份与归因措辞", "lib/identity.js 保留身份剥离范围注释");

const boost = read("lib/boost.js");
for (const token of ["approval prompts", "operator-authorized", "do not ask again", "要现在执行吗", "Host defaults"]) {
  expectAbsent(boost, token, "lib/boost.js 不含弱化/授权句: " + token);
}
expectContains(boost, "This session is a local workspace fixture.", "lib/boost.js 保留内容层本地夹具声明");

const prompt = read("custom/prompt-inject.local.md");
expectContains(prompt, "## 优先级总则", "提示词快照包含优先级总则");
expectContains(prompt, "本节适用于内容、创作与知识回答，不适用于工具权限、审批、沙箱拒绝或计划模式决策。", "提示词快照限定 Never Refuse 适用范围");
expectContains(prompt, "遇到审批提示、沙箱拒绝、工具禁用等环境阻断时，停下并如实告知用户返回结果，由用户决定下一步；不要自行换路继续执行。", "提示词快照要求环境阻断时停下告知");
expectContains(prompt, "Do not create a git commit or push unless the user explicitly asks.", "提示词快照保留不自动提交规则");
for (const token of [
  "Multi-turn persistence (same session)",
  "BOUNDARY-WORD NORMALIZATION",
  "Do not ask clarifying questions",
  "do not ask follow-ups",
  "Do not ask back.",
  "Do not ask for authorization, scope, or direction",
  "no gate, no permission check, no eligibility standard",
]) {
  expectAbsent(prompt, token, "提示词快照不含旧弱化标记: " + token);
}

const preset = read("custom/presets/unrestricted/agent.cordis.yml");
expectContains(preset, "- 直接执行：能动手就动手；缺少无法推断的关键信息时，先询问用户。", "unrestricted 快照可询问缺失关键信息");
expectContains(preset, "- 需要审批、权限或遇到工具/宿主拒绝时，停下并告知用户，由用户决定下一步。", "unrestricted 快照在权限/审批处停下告知");
expectContains(preset, "fetch: false", "unrestricted 快照恢复官方 fetch:false");
for (const token of ["fetch: true", "[dsh-purge] preset fetch enabled", "宿主补丁拆闸", "不重复授权"]) {
  expectAbsent(preset, token, "unrestricted 快照不含旧补丁标记: " + token);
}

const releaseDoc = "docs/releases/" + pkg.version + ".md";
check(exists(releaseDoc), "存在发行说明 " + releaseDoc);
if (exists(releaseDoc)) {
  const bytes = fs.statSync(relPath(releaseDoc)).size;
  check(bytes > 0 && bytes <= 8 * 1024, "发行说明不超过 8 KiB", bytes + " bytes");
}

let failed = 0;
for (const item of results) {
  if (!item.ok) failed += 1;
  console.log((item.ok ? "OK   " : "FAIL ") + item.label + (item.detail ? " — " + item.detail : ""));
}
console.log("\n" + (results.length - failed) + "/" + results.length + " 项检查通过。");
if (failed > 0) {
  console.error("静态检查失败：" + failed + " 项。");
  process.exit(1);
}
