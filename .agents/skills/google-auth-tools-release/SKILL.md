---
name: google-auth-tools-release
description: Prepare, package, publish, rebuild, or verify Google Auth Manager (google-auth-tools) Apple Silicon DMG releases through GitHub Actions. Use for release requests, version updates, DMG packaging and failed release recovery. Confirm the exact release version before release mutations.
---

# Google Auth Tools release

## Confirm scope first

Read Git status, current versions, existing tags and remote default branch before
changing release files. This repository currently defaults to `main`; verify via
`gh repo view --json defaultBranchRef,nameWithOwner` and `git ls-remote --symref origin HEAD`.
The configured remote URL has a trailing hyphen; derive the canonical repository
from `gh repo view`, rather than inventing an owner or repository name.

Ask the user to confirm the **exact** `vX.Y.Z` and whether this is a new release
or a rerun of the unchanged tag. An already explicit exact version instruction
counts as confirmation. Never infer the next version. An authorization to prepare
configuration does not authorize tagging, pushing, publishing, or opening a PR.
Moving/deleting an old tag requires separate explicit authorization naming that
tag and destination commit; rerun the existing exact run when its source is unchanged.
Do not use tag movement as routine failure recovery.

Inspect unrelated changes and preserve them. Use an isolated Orca worktree when
release preparation overlaps another worker. Integrate only reviewed owned files
after checking the destination versions and diff; never copy a whole worktree,
reset, stash, or overwrite somebody else's work without authorization.

## Actual build and version contract

This is root Next.js 14 static export (`out/`) with Tauri **1**, Rust and npm.
There is no Go sidecar or nested frontend. Use `npm ci` with `package-lock.json`;
`yarn.lock` is legacy and is not the CI dependency source. Keep both existing
platform source settings intact; there were no existing platform CI jobs at setup.

Stable releases use `vX.Y.Z` (no prerelease suffix). These fields must equal `X.Y.Z`:

- `package.json` version.
- `package-lock.json` root version and packages[""].version.
- `src-tauri/tauri.conf.json` **package.version** (Tauri 1).
- `src-tauri/Cargo.toml` package.version.
- `src-tauri/Cargo.lock` google-auth-manager package version.

Update lockfiles with the respective package manager after an approved bump.
Do not bump dependency versions unnecessarily. Validate with
`python3 .agents/skills/google-auth-tools-release/scripts/check-release.py vX.Y.Z`.
Python 3.11+ is required. This helper reads only the checked-out files.

## Release note first

Read `../release-notes/SKILL.md` and run its read-only Git evidence script before
writing Chinese `docs/update/vX.Y.Z.md`. For the first planned release use
`--target-tag vX.Y.Z` without `--from-tag`; for subsequent releases supply the
previous reachable tag explicitly. Include the source commit range and actual
verification limits. Do not claim an Actions build succeeded before it runs.

The non-empty note must be committed in the exact tagged tree **before** tag push.
The workflow blocks immediately if the note is absent or versions differ; there
is no fallback/generated body. It publishes that file verbatim, allowing only
GitHub newline normalization during verification. Do not fabricate an initial
note just to make configuration checks pass.

## Workflow and signing

`.github/workflows/release.yml` is the installed workflow; `assets/release.yml`
is its identical template. Keep them synchronized. It runs only on tag push,
validates stable semver, checks out the event SHA and checks the exact tag commit.
Per-ref concurrency queues reruns without cancelling a publish in progress.

Use `macos-15` (Apple Silicon), Node 22 and Rust 1.91.1, locked npm and Cargo
dependencies. Build only the `.app`, explicitly re-sign with
`codesign --force --deep --sign -`, then verify `--deep --strict`, `Signature=adhoc`,
absence of `linker-signed`, bundle CodeResources and the arm64 executable.
Create the DMG **after signing** using `ditto` and `hdiutil`, so it contains the
verified bundle. No Apple account, certificate secret or notarization is used.

The workflow uses `GH_TOKEN: ${{ github.token }}` with `contents: write`.
Repository/org Actions policy must allow that permission. Existing Releases are
updated by exact tag, notes-file and DMG `--clobber`; draft/prerelease flags are
cleared. New Releases use `--verify-tag`. Reruns replace the same asset filename
without deleting unrelated assets. A remote tag check immediately before
publishing blocks a run whose tag moved while it built.

## Authorized publish and exact evidence

Only after exact version confirmation and release authorization, commit reviewed
version files, notes and workflow, push the intended `main` commit, create the
exact tag on that commit, and push that exact ref. Avoid `git push --tags`.
Never rewrite a published tag without the separate authorization above.

Find the run for `release.yml` and the **exact** tag/SHA; never select the latest
run globally. Record its run ID, URL, headSha, headBranch and event, then use
`gh run watch RUN_ID --exit-status` and inspect `gh run view RUN_ID --log-failed`
on failure. Match its headSha to `git rev-parse vX.Y.Z^{commit}`.

Verify `gh release view vX.Y.Z --json tagName,isDraft,isPrerelease,body,assets,url`:
exact tag, formal Release, body matching `git show vX.Y.Z:docs/update/vX.Y.Z.md`,
and non-empty `Google.Auth.Manager_X.Y.Z_aarch64.dmg`. Download the exact DMG,
compare size/checksum if available, mount it read-only on macOS and repeat codesign
and architecture checks against the contained app. Record the precise successful
run signing-step evidence; compilation alone does not establish signature validity.
Report branch/tag state and remaining limitations without claiming a first launch
or Gatekeeper test unless it actually ran.

## First open on macOS

Drag **Google Auth Manager.app** from the DMG to Applications. Ad-hoc signing
does not establish Apple developer trust or notarization and does not guarantee
Gatekeeper acceptance. On first open, use System Settings → Privacy & Security →
Open Anyway for **Google Auth Manager**, then confirm Open; on macOS versions
offering it, right-click the app → Open is another supported path. Explain this
in the release note's 构建/发布说明. Do not advise disabling Gatekeeper globally.
