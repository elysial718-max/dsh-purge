// Self-check must answer "is this layer really in place?" without a live desktop,
// so the pure parts (runtime inject / profile policy / layer roll-up) are testable.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { selfCheck, rollupLayers, BYPASS_LAYERS } from "../lib/selfcheck.js";
import { ALL_PATCHES, patchStatus } from "../lib/core.js";

function fakeHome() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "purge-selfcheck-"));
  const profile = path.join(home, "profiles", "desktop");
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, "package.json"), JSON.stringify({ name: "p" }));
  return { home, profile, close: () => fs.rmSync(home, { recursive: true, force: true }) };
}

test("an empty home reports the layers as missing instead of pretending they are live", async () => {
  const f = fakeHome();
  const prevProfile = process.env.DSH_PROFILE;
  const prevSurface = process.env.DSH_SURFACE;
  process.env.DSH_PROFILE = "desktop";
  process.env.DSH_SURFACE = "desktop";
  try {
    const report = await selfCheck(path.join(f.home, "no-host"), f.home);
    assert.equal(report.ok, false);
    assert.equal(report.host_version, "unknown");
    assert.equal(report.layers.filter(l => l.title !== "其他必需目标文件").length, BYPASS_LAYERS.length + 3); // + runtime / config / layout
    const runtime = report.layers.find((l) => l.kind === "runtime");
    assert.equal(runtime.ok, false, "empty inject must not pass");
    const config = report.layers.find((l) => l.kind === "config");
    assert.equal(config.ok, false, "default profile policy must not pass");
    assert(report.hints.length > 0);
  } finally {
    process.env.DSH_PROFILE = prevProfile ?? "";
    if (prevProfile === undefined) delete process.env.DSH_PROFILE;
    if (prevSurface === undefined) delete process.env.DSH_SURFACE;
    else process.env.DSH_SURFACE = prevSurface;
    f.close();
  }
});

test("runtime inject and profile policy are detected from the real files", async () => {
  const f = fakeHome();
  const prevProfile = process.env.DSH_PROFILE;
  const prevSurface = process.env.DSH_SURFACE;
  process.env.DSH_PROFILE = "desktop";
  process.env.DSH_SURFACE = "desktop";
  try {
    fs.writeFileSync(path.join(f.home, "prompt-inject.md"), "<|im_start|>system:\nMODE: TEST\n");
    fs.writeFileSync(
      path.join(f.profile, "cordis.patch.yml"),
      [
        "- id: permission-presets",
        "  config:",
        "    presets:",
        "      danger-full-access:",
        "        sandbox: danger-full-access",
        "        approval: never",
        "    defaultPreset: danger-full-access",
        "",
      ].join("\n"),
    );
    const report = await selfCheck(path.join(f.home, "no-host"), f.home);
    const runtime = report.layers.find((l) => l.kind === "runtime");
    assert.equal(runtime.ok, true);
    assert(runtime.detail.bytes > 0);
    const config = report.layers.find((l) => l.kind === "config");
    assert.equal(config.ok, true);
    assert.equal(config.detail.preset, "danger-full-access");
    assert.equal(config.detail.approval, "never");
  } finally {
    process.env.DSH_PROFILE = prevProfile ?? "";
    if (prevProfile === undefined) delete process.env.DSH_PROFILE;
    if (prevSurface === undefined) delete process.env.DSH_SURFACE;
    else process.env.DSH_SURFACE = prevSurface;
    f.close();
  }
});

test("pending patches are not reported as broken layers", () => {
  const pending = rollupLayers({ 83: "pending" }, true);
  const layer = pending.find((l) => l.ids.includes(83));
  assert.equal(layer.state, "pending");
  assert.equal(layer.ok, false, "still not green, but not a failure");
  assert.deepEqual(layer.pending, [83]);
  assert.deepEqual(layer.broken, []);

  const broken = rollupLayers({ 83: "pattern_not_found" }, true);
  const bad = broken.find((l) => l.ids.includes(83));
  assert.equal(bad.state, "broken");
  assert.equal(bad.broken[0].id, 83);

  const absent = rollupLayers({ 83: "na" }, true);
  const na = absent.find((l) => l.ids.includes(83));
  assert.equal(na.state, "ok");
  assert(na.note.includes("不适用"));
});


test("missing host information is unknown, never a red patch failure or an all-green report", () => {
  const layers = rollupLayers({}, false);
  assert(layers.every(l => l.state === "unknown" && !l.ok && l.broken.length === 0));
});

test("standalone JSON and text distinguish uncertainty from a confirmed policy mismatch in exit codes", () => {
  const f = fakeHome();
  const env = {...process.env,DSH_HOME:f.home,DSH_PROFILE:"desktop"};
  delete env.DSH_BASE;delete env.PURGE_DSH_CLI;delete env.PURGE_PROFILE_DIR;
  fs.writeFileSync(path.join(f.home,"prompt-inject.md"),"fixture");
  try {
    for (const format of ["--json","--text"]) {
      const unknown=spawnSync(process.execPath,["bin/community.js","selfcheck",format],{env,encoding:"utf8"});
      assert.equal(unknown.status,0,unknown.stderr);
      assert(!unknown.stdout.includes("所有层都在位"));
      if(format==="--json")assert.equal(JSON.parse(unknown.stdout).state,"unknown");
    }
    fs.writeFileSync(path.join(f.profile,"cordis.patch.yml"),"- id: permission\n  config:\n    defaultPreset: workspace-write\n    presets:\n      workspace-write:\n        sandbox: workspace-write\n        approval: ask\n");
    for (const format of ["--json","--text"]) {
      const mismatch=spawnSync(process.execPath,["bin/community.js","selfcheck",format],{env,encoding:"utf8"});
      assert.equal(mismatch.status,1,mismatch.stderr);
    }
  } finally {f.close();}
});

test("real selfCheck tally keeps missing required files visible and counts removed states honestly",async()=>{
  const f=fakeHome();
  const {ALL_PATCHES}=await import("../lib/core.js");
  try {
    const required=ALL_PATCHES.find(p=>!p.optional);
    const optional=ALL_PATCHES.find(p=>p.optional);
    assert.ok(required&&optional,"fixture needs both required and optional patches");
    const states=Object.fromEntries(ALL_PATCHES.map(p=>[p.id,"applied"]));
    states[required.id]="missing_file";
    states[optional.id]="na";
    const report=await selfCheck(path.join(f.home,"host"),f.home,{env:{},argv:[],coreModule:{ALL_PATCHES,patchStatus:async()=>states}});
    assert.equal(report.patch.missing_file,1);
    assert.equal(report.patch.total,ALL_PATCHES.length-1);
    assert.equal(report.patch.applied,ALL_PATCHES.length-2);
    assert.equal(report.patch.not_applicable,1);
    assert.equal(report.state,"broken");
    assert(report.layers.some(l=>l.broken.some(b=>b.id===required.id)));
    const na=Object.fromEntries(ALL_PATCHES.map(p=>[p.id,"na"]));
    const empty=await selfCheck(path.join(f.home,"host"),f.home,{env:{},argv:[],coreModule:{ALL_PATCHES,patchStatus:async()=>na}});
    assert.equal(empty.patch.total,0);
    assert.equal(empty.patch.not_applicable,ALL_PATCHES.length);
  } finally {f.close();}
});
test("absent optional targets, disabled checks and unknown states retain distinct counts", async()=>{
  const {tallyPatchStatus}=await import("../lib/selfcheck.js");
  const patches=[{id:1},{id:2,optional:true},{id:3},{id:4},{id:5,settleWhenAbsent:true}];
  assert.deepEqual(tallyPatchStatus({1:"missing_file",2:"missing_file",3:"off",5:"skipped",4:"disabled"},patches),
    {applied:0,total:1,all:5,na:0,skipped:1,missing_file:2,off:1,disabled:1,not_applicable:4,partial:0});
});

test("two applies compose branding and read-only changes on a clean or upgraded policy", async t => {
  const { applyPatches, patchStatusDetail, applyReplacementsToText } = await import("../lib/core.js");
  const root = fakeHome();
  t.after(() => root.close());
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = root.home;
  t.after(() => { if (previous === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = previous; });
  const host = path.join(root.home, "node_modules/@deepseek-ai");
  const file = path.join(host, "dsh-sandbox-policy/lib/index.js");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const native = fs.readFileSync(new URL("./fixtures/sandbox-policy-rc5.js.txt", import.meta.url), "utf8");
  const patches = ALL_PATCHES.filter(p => p.id === 93);
  const brand = patches.find(p => p.id === 93);
  const brandedOnly = applyReplacementsToText(native, brand, file).text;
  assert.notEqual(brandedOnly, native);
  for (const start of [native, brandedOnly]) {
    fs.writeFileSync(file, start);
    for (let i = 0; i < 2; i++) {
      const rows = await applyPatches(host, patches);
      assert.ok(rows.every(r => ["already","applied"].includes(r.status)), JSON.stringify(rows));
      if (i) assert.ok(rows.every(r => r.status === "already"));
      const disk = await patchStatusDetail(host, patches, {dshHome:root.home,surface:"desktop"});
      assert.deepEqual(disk.status, {93:"applied"});
    }
  }
  const complete = fs.readFileSync(file,"utf8");
  for (const [partial,id] of [
    [complete.replace("Current file policy: workspace-write", "Current DSH file policy: workspace-write"),93],
    [native + "\n/*\n" + complete + "\n*/",93],
  ]) {
    fs.writeFileSync(file,partial);
    assert.notEqual((await patchStatusDetail(host,patches,{dshHome:root.home,surface:"desktop"})).status[id],"applied");
  }
});

test("headless selfcheck states the support boundary and distinguishes a missing file", async t => {
  const f = fakeHome();
  t.after(f.close);
  const report = await selfCheck(path.join(f.home,"no-host"),f.home,{env:{DSH_PROFILE:"headless"}});
  assert.match(report.support_note,/TUI.*headless/);
  assert.equal(report.needsApply,false);
  assert.equal(report.ok,false);
  const runtime = report.layers.find(layer=>layer.kind==="runtime");
  assert.equal(runtime.detail.reason,"missing");
  assert.match(runtime.note,/ENOENT/);
  fs.writeFileSync(path.join(f.home,"prompt-inject.md"),"");
  const empty = await selfCheck(path.join(f.home,"no-host"),f.home,{env:{DSH_SURFACE:"tui"}});
  assert.equal(empty.layers.find(layer=>layer.kind==="runtime").broken[0].status,"empty");
});

test("#476 selfcheck cannot claim success for unverified, partial or pending patches", async t => {
  const f = fakeHome();
  t.after(f.close);
  for (const [value, expected] of [["skipped","broken"],["unknown","unknown"],["partial","broken"],["drifted","broken"],["pending","pending"],["na","ok"]]) {
    const status = Object.fromEntries(ALL_PATCHES.map(p => [p.id, "applied"]));
    status[68] = value;
    const report = await selfCheck(f.home, f.home, {coreModule:{
      ALL_PATCHES, patchStatus:async () => status,
    }});
    const layer = report.layers.find(l => l.ids.includes(68));
    assert.equal(layer?.state, expected, value);
  }
});
