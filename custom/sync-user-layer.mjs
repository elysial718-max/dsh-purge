#!/usr/bin/env node
// 将 Fork 内的 canonical 用户层快照同步到 DSH_HOME。默认只检查，绝不自动写入。
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAPPINGS = [
  { source: "custom/prompt-inject.local.md", target: "prompt-inject.md" },
  { source: "custom/presets/unrestricted/agent.cordis.yml", target: ".agent-presets/unrestricted/agent.cordis.yml" },
];

function sha256(data) { return crypto.createHash("sha256").update(data).digest("hex"); }
function usage() {
  console.log("用法: node custom/sync-user-layer.mjs [--check | --apply]");
  console.log("  --check  只比较（默认）；有差异时退出码 1");
  console.log("  --apply  先备份到 $DSH_HOME/dsh-purge/user-layer-backups/<timestamp>/ 再写入");
}
function fail(message, code = 1) {
  console.error("错误: " + message);
  process.exit(code);
}

let apply = false;
let check = false;
for (const arg of process.argv.slice(2)) {
  if (arg === "--apply") apply = true;
  else if (arg === "--check") check = true;
  else if (arg === "--help" || arg === "-h") { usage(); process.exit(0); }
  else fail("未知参数 " + arg, 2);
}
if (apply && check) fail("--apply 与 --check 不能同时使用", 2);

const dshHome = path.resolve(process.env.DSH_HOME || path.join(os.homedir(), ".dsh"));
console.log("DSH_HOME: " + dshHome);
console.log("模式: " + (apply ? "apply（会备份后写入）" : "check（只读）"));

const entries = [];
let drift = 0;
for (const mapping of MAPPINGS) {
  const sourcePath = path.join(ROOT, mapping.source);
  if (!fs.existsSync(sourcePath)) fail("缺少快照 " + sourcePath);
  const source = fs.readFileSync(sourcePath);
  const targetPath = path.join(dshHome, mapping.target);
  const existed = fs.existsSync(targetPath);
  const before = existed ? fs.readFileSync(targetPath) : null;
  const same = Boolean(before && before.equals(source));
  entries.push({ mapping, sourcePath, targetPath, source, existed, before, same });
  if (same) {
    console.log("相同  " + mapping.target + "  sha256=" + sha256(source));
  } else {
    drift += 1;
    console.log("不同  " + mapping.target + "  " + (existed ? "目标 sha256=" + sha256(before) : "目标不存在"));
  }
}

if (drift === 0) {
  console.log("\n用户层与快照一致，无需同步。");
  process.exit(0);
}
if (!apply) {
  console.log("\n发现 " + drift + " 个差异。确认后运行: node custom/sync-user-layer.mjs --apply");
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
let backupDir = path.join(dshHome, "dsh-purge", "user-layer-backups", stamp);
for (let n = 1; fs.existsSync(backupDir); n += 1) backupDir = path.join(dshHome, "dsh-purge", "user-layer-backups", stamp + "-" + n);
fs.mkdirSync(backupDir, { recursive: true });
const manifest = {
  createdAt: new Date().toISOString(),
  dshHome,
  backups: [],
};

for (const entry of entries) {
  if (entry.same) continue;
  const backupFile = path.join(backupDir, entry.mapping.target);
  if (entry.existed) {
    fs.mkdirSync(path.dirname(backupFile), { recursive: true });
    fs.copyFileSync(entry.targetPath, backupFile);
  }
  manifest.backups.push({
    source: entry.mapping.source,
    target: entry.mapping.target,
    existed: entry.existed,
    backup: entry.existed ? entry.mapping.target : null,
    beforeSha256: entry.before ? sha256(entry.before) : null,
    afterSha256: sha256(entry.source),
  });
  fs.mkdirSync(path.dirname(entry.targetPath), { recursive: true });
  const temp = entry.targetPath + ".tmp-" + process.pid + "-" + Date.now();
  fs.writeFileSync(temp, entry.source);
  try {
    fs.renameSync(temp, entry.targetPath);
  } catch (error) {
    if (!["EEXIST", "EPERM", "EACCES"].includes(error.code)) throw error;
    fs.rmSync(entry.targetPath, { force: true });
    fs.renameSync(temp, entry.targetPath);
  }
  const after = fs.readFileSync(entry.targetPath);
  if (!after.equals(entry.source)) fail("写入后校验失败: " + entry.targetPath);
  console.log("已同步 " + entry.mapping.target);
}

fs.writeFileSync(path.join(backupDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log("备份目录: " + backupDir);
console.log("同步完成；未重启 DSH，未改其他设置。");
