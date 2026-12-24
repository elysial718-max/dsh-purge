// 本地自维护 Fork：发布源必须指向本 Fork，避免 beta/zip 通道回落到上游。
import { test } from "node:test";
import assert from "node:assert/strict";
import { SOURCE_REPO, UPSTREAM_REPO, archiveZipUrl, archiveTarballUrl } from "../lib/update-net.js";
import { REPOSITORY } from "../lib/community.js";

test("update sources point at this repository", () => {
  assert.equal(SOURCE_REPO, "elysial718-max/dsh-purge");
  assert.equal(UPSTREAM_REPO, SOURCE_REPO);
  assert.equal(REPOSITORY, SOURCE_REPO);
});

test("archive URLs never reference the upstream repository", () => {
  for (const url of [archiveZipUrl("v1.6.36"), archiveTarballUrl("v1.6.36")]) {
    assert.match(url, /elysial718-max\/dsh-purge/);
    assert.doesNotMatch(url, /kingcharleslzy-ai\/dsh-purge/);
    assert.doesNotMatch(url, /YuJunZhiXue/);
  }
});
