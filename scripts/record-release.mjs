#!/usr/bin/env node
// Records one release. Previous records are never overwritten or deleted.
//
//   node scripts/record-release.mjs --platform android --version 1.0.1 --build 2 \
//     --tag v1.0.1 --commit <sha> --date 2026-11-27 --notes "Fixes." \
//     [--artifact app-release.aab] [--sha256 <hash>] [--track internal]
import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) throw new Error(`Unexpected argument ${argv[i]}`);
    const key = argv[i].slice(2);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) throw new Error(`Missing value for --${key}`);
    out[key] = value;
    i++;
  }
  return out;
}

const SEMVER = /^\d+\.\d+\.\d+$/;

export function validate(a) {
  for (const k of ["platform", "version", "build", "tag", "commit", "date", "notes"]) {
    if (!a[k]) throw new Error(`--${k} is required`);
  }
  if (!["android", "ios"].includes(a.platform)) throw new Error("--platform must be android or ios");
  if (!SEMVER.test(a.version)) throw new Error("--version must be MAJOR.MINOR.PATCH");
  if (!/^\d+$/.test(a.build) || Number(a.build) < 1) throw new Error("--build must be a positive integer");
  if (a.tag !== `v${a.version}`) throw new Error(`--tag must be v${a.version}`);
  if (!/^[0-9a-f]{7,40}$/.test(a.commit)) throw new Error("--commit must be a git sha");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date)) throw new Error("--date must be YYYY-MM-DD");
}

export function record(a, base = root) {
  validate(a);
  const build = Number(a.build);
  const file = join(base, "releases", a.platform, `${a.version}+${build}.json`);
  if (existsSync(file)) throw new Error(`Release record already exists: ${file}. Records are never overwritten.`);

  const versionFile = join(base, "version", "version.json");
  const current = existsSync(versionFile) ? JSON.parse(readFileSync(versionFile, "utf8")) : null;
  if (current && build <= current.buildNumber) {
    throw new Error(`Build ${build} must be greater than the latest recorded build ${current.buildNumber}.`);
  }

  const entry = {
    platform: a.platform, version: a.version, buildNumber: build, sourceTag: a.tag,
    sourceCommit: a.commit, releaseDate: a.date, releaseNotes: a.notes,
    artifact: a.artifact ?? null, sha256: a.sha256 ?? null, track: a.track ?? null,
    previousRelease: current?.latestVersion ? `${current.latestVersion}+${current.buildNumber}` : null,
  };
  mkdirSync(dirname(file), {recursive: true});
  writeFileSync(file, JSON.stringify(entry, null, 2) + "\n", {flag: "wx"});

  // Moving pointer to the newest release. Older data lives in releases/.
  mkdirSync(dirname(versionFile), {recursive: true});
  writeFileSync(versionFile, JSON.stringify({
    latestVersion: a.version, buildNumber: build, minimumSupportedVersion: current?.minimumSupportedVersion || a.version,
    sourceTag: a.tag, sourceCommit: a.commit, releaseDate: a.date,
  }, null, 2) + "\n");

  const log = join(base, "changelogs", "CHANGELOG.md");
  mkdirSync(dirname(log), {recursive: true});
  const existing = existsSync(log) ? readFileSync(log, "utf8") : "# Changelog\n";
  const section = `## ${a.version} (build ${build}) - ${a.date}\n\nSource tag: ${a.tag} (${a.commit.slice(0, 7)})\n\n${a.notes.trim()}\n`;
  const rest = existing.replace(/^# Changelog\s*/, "");
  writeFileSync(log, `# Changelog\n\n${section}\n${rest}`);

  const notes = join(base, "documentation", "release-notes", `${a.version}.md`);
  mkdirSync(dirname(notes), {recursive: true});
  if (!existsSync(notes)) writeFileSync(notes, `# ${a.version}\n\n${a.notes.trim()}\n`);

  const history = join(base, "documentation", "build-history", "BUILD_HISTORY.md");
  mkdirSync(dirname(history), {recursive: true});
  const header = "# Build history\n\n| Version | Build | Platform | Date | Tag | Commit |\n|---|---|---|---|---|---|\n";
  const old = existsSync(history) ? readFileSync(history, "utf8") : header;
  writeFileSync(history, `${old.trimEnd()}\n| ${a.version} | ${build} | ${a.platform} | ${a.date} | ${a.tag} | ${a.commit.slice(0, 7)} |\n`);
  return entry;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const entry = record(parseArgs(process.argv.slice(2)));
    console.log(`Recorded ${entry.platform} ${entry.version}+${entry.buildNumber}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
