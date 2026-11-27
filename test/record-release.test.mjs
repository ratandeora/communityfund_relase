import assert from "node:assert/strict";
import {existsSync, mkdtempSync, readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {parseArgs, record} from "../scripts/record-release.mjs";

const base = (over = {}) => ({
  platform: "android", version: "1.0.0", build: "1", tag: "v1.0.0",
  commit: "abc1234", date: "2026-11-27", notes: "First.", ...over,
});
const dir = () => mkdtempSync(join(tmpdir(), "rel-"));

test("records a release, the pointer, changelog and history", () => {
  const d = dir();
  record(base(), d);
  assert.ok(existsSync(join(d, "releases/android/1.0.0+1.json")));
  const v = JSON.parse(readFileSync(join(d, "version/version.json"), "utf8"));
  assert.equal(v.latestVersion, "1.0.0");
  assert.equal(v.buildNumber, 1);
  assert.match(readFileSync(join(d, "changelogs/CHANGELOG.md"), "utf8"), /## 1\.0\.0 \(build 1\)/);
  assert.match(readFileSync(join(d, "documentation/build-history/BUILD_HISTORY.md"), "utf8"), /\| 1\.0\.0 \| 1 \| android/);
});

test("never overwrites an existing record", () => {
  const d = dir();
  record(base(), d);
  assert.throws(() => record(base(), d), /never overwritten/);
});

test("keeps previous records and links to the previous release", () => {
  const d = dir();
  record(base(), d);
  const second = record(base({version: "1.0.1", build: "2", tag: "v1.0.1", notes: "Fix."}), d);
  assert.equal(second.previousRelease, "1.0.0+1");
  assert.ok(existsSync(join(d, "releases/android/1.0.0+1.json")));
  const log = readFileSync(join(d, "changelogs/CHANGELOG.md"), "utf8");
  assert.ok(log.indexOf("1.0.1") < log.indexOf("1.0.0"));
});

test("build numbers must keep increasing", () => {
  const d = dir();
  record(base({build: "5"}), d);
  assert.throws(() => record(base({version: "1.0.1", tag: "v1.0.1", build: "5"}), d), /greater/);
});

test("rejects bad input", () => {
  const d = dir();
  assert.throws(() => record(base({tag: "v9.9.9"}), d), /--tag/);
  assert.throws(() => record(base({version: "1.0"}), d), /--version/);
  assert.throws(() => record(base({commit: "zzz"}), d), /--commit/);
  assert.throws(() => record(base({platform: "web"}), d), /--platform/);
  assert.throws(() => parseArgs(["--tag"]), /Missing value/);
});
