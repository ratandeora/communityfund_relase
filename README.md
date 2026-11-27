# Community Fund Manager: Releases

Release records and version history for `community-fund-manager-app`. This repository holds no app source code.

```text
version/version.json                 pointer to the newest release
releases/android/<version>+<build>.json   one record per release (never overwritten)
releases/ios/
changelogs/CHANGELOG.md
documentation/release-notes/, documentation/build-history/
deployment/github-actions/           copies of the app repository workflows, for reference
deployment/firebase/, deployment/distribution/
scripts/record-release.mjs           the only writer of release records
```

Records are normally written by the app repository's release workflow. Manual use and the full process are in the app repository's
`documentation/VERSION_MANAGEMENT.md`.

```bash
npm test
```

Actual app distribution is through Google Play. This repository does not distribute the app.
