import assert from "node:assert/strict";
import {existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {parseArgs, publishBuild} from "../scripts/publish-build.mjs";

const args = (over = {}) => ({
  version: "1.0.0", build: "5", commit: "abc1234", date: "2026-12-03", notes: "Fix totals",
  "apk-url": "https://github.com/o/r/releases/download/build-5/app-release.apk", ...over,
});
const dir = () => mkdtempSync(join(tmpdir(), "pub-"));

test("writes the build record and the latest pointer the app reads", () => {
  const d = dir();
  publishBuild(args(), d);
  const latest = JSON.parse(readFileSync(join(d, "version/latest.json"), "utf8"));
  assert.equal(latest.latestVersion, "1.0.0");
  assert.equal(latest.buildNumber, 5);
  assert.equal(latest.storeUrl, args()["apk-url"]);
  assert.equal(latest.forceUpdate, false);
  assert.ok(existsSync(join(d, "releases/android/builds/1.0.0+5.json")));
  assert.match(readFileSync(join(d, "documentation/build-history/BUILD_HISTORY.md"), "utf8"), /\| 1\.0\.0 \| 5 \| android/);
});

test("keeps the minimum supported version and force flag chosen by a person", () => {
  const d = dir();
  mkdirSync(join(d, "version"), {recursive: true});
  writeFileSync(join(d, "version/latest.json"), JSON.stringify({latestVersion: "1.0.0", buildNumber: 4, minimumSupportedVersion: "0.9.0", forceUpdate: true}));
  const latest = publishBuild(args(), d);
  assert.equal(latest.minimumSupportedVersion, "0.9.0");
  assert.equal(latest.forceUpdate, true);
});

test("builds must increase and are never overwritten", () => {
  const d = dir();
  publishBuild(args(), d);
  assert.throws(() => publishBuild(args(), d), /never overwritten|greater/);
  assert.throws(() => publishBuild(args({build: "4"}), d), /greater/);
  const next = publishBuild(args({build: "6", "apk-url": "https://github.com/o/r/releases/download/build-6/app-release.apk"}), d);
  assert.equal(next.buildNumber, 6);
  assert.ok(existsSync(join(d, "releases/android/builds/1.0.0+5.json")));
});

test("rejects bad input and non-GitHub download links", () => {
  const d = dir();
  assert.throws(() => publishBuild(args({version: "1.0"}), d), /--version/);
  assert.throws(() => publishBuild(args({commit: "zzz"}), d), /--commit/);
  assert.throws(() => publishBuild(args({"apk-url": "http://evil.example/app.apk"}), d), /apk-url/);
  assert.throws(() => publishBuild(args({"apk-url": "https://evil.example/app.apk"}), d), /apk-url/);
  assert.throws(() => parseArgs(["--build"]), /Missing value/);
});
