# Distribution

The app is distributed through Google Play. Upload the `app-release.aab` that the release workflow attached to the GitHub release
(verify it against `sha256` in `releases/android/<version>+<build>.json`), start with internal testing, then promote.
After the build is live, the Super Admin publishes the new version numbers in the app so installed copies are prompted to update.
