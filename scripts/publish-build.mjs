#!/usr/bin/env node
// Records one automated build and moves the "latest" pointer the app reads.
// Nothing recorded is ever overwritten.
//
//   node scripts/publish-build.mjs --version 1.0.0 --build 17 --commit <sha> --date 2026-12-03 \
//     --notes "Commit message" --apk-url https://github.com/<repo>/releases/download/build-17/app-release.apk
import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) throw new Error(`Unexpected argument ${argv[i]}`);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) throw new Error(`Missing value for ${argv[i]}`);
    out[argv[i].slice(2)] = value;
    i++;
  }
  return out;
}

export function publishBuild(a, base = root) {
  for (const k of ["version", "build", "commit", "date", "notes", "apk-url"]) {
    if (!a[k]) throw new Error(`--${k} is required`);
  }
  if (!/^\d+\.\d+\.\d+$/.test(a.version)) throw new Error("--version must be MAJOR.MINOR.PATCH");
  if (!/^\d+$/.test(a.build) || Number(a.build) < 1) throw new Error("--build must be a positive integer");
  if (!/^[0-9a-f]{7,40}$/.test(a.commit)) throw new Error("--commit must be a git sha");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date)) throw new Error("--date must be YYYY-MM-DD");
  if (!/^https:\/\/github\.com\/.+\.apk$/.test(a["apk-url"])) throw new Error("--apk-url must be a GitHub https link to an .apk");
  const build = Number(a.build);

  const record = join(base, "releases", "android", "builds", `${a.version}+${build}.json`);
  if (existsSync(record)) throw new Error(`Build record already exists: ${record}. Records are never overwritten.`);

  const latestFile = join(base, "version", "latest.json");
  const current = existsSync(latestFile) ? JSON.parse(readFileSync(latestFile, "utf8")) : null;
  if (current?.buildNumber && build <= current.buildNumber) {
    throw new Error(`Build ${build} must be greater than the latest build ${current.buildNumber}.`);
  }

  const notes = a.notes.trim().slice(0, 500);
  mkdirSync(dirname(record), {recursive: true});
  writeFileSync(record, JSON.stringify({
    platform: "android", version: a.version, buildNumber: build, sourceCommit: a.commit,
    releaseDate: a.date, releaseNotes: notes, apkUrl: a["apk-url"],
    previousBuild: current?.latestVersion ? `${current.latestVersion}+${current.buildNumber}` : null,
  }, null, 2) + "\n", {flag: "wx"});

  // The app reads this file. The minimum supported version and force flag are kept as set by a person.
  const latest = {
    latestVersion: a.version,
    buildNumber: build,
    minimumSupportedVersion: current?.minimumSupportedVersion || a.version,
    forceUpdate: current?.forceUpdate === true,
    releaseNotes: notes,
    storeUrl: a["apk-url"],
  };
  mkdirSync(dirname(latestFile), {recursive: true});
  writeFileSync(latestFile, JSON.stringify(latest, null, 2) + "\n");

  const history = join(base, "documentation", "build-history", "BUILD_HISTORY.md");
  mkdirSync(dirname(history), {recursive: true});
  const header = "# Build history\n\n| Version | Build | Platform | Date | Commit |\n|---|---|---|---|---|\n";
  const old = existsSync(history) ? readFileSync(history, "utf8") : header;
  writeFileSync(history, `${old.trimEnd()}\n| ${a.version} | ${build} | android | ${a.date} | ${a.commit.slice(0, 7)} |\n`);
  return latest;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const l = publishBuild(parseArgs(process.argv.slice(2)));
    console.log(`Published build ${l.latestVersion}+${l.buildNumber}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
