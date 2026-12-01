---
name: release-notes
description: Check, generate, or update Google Auth Manager changelog entries in docs/update/ from Git tags and commit history. Use when the user asks to check the changelog, write a version update log, or sync docs/update with existing release tags.
---

# Release Notes (Google Auth Manager)

Use this skill when the user asks to check, create, refresh, or summarize a
version update log for this project. The output belongs in `docs/update/<tag>.md`
for example `docs/update/v0.1.0.md`.

## Two modes

1. **Check mode** ("检查更新日志"): audit the changelog against Git state. Do not
   modify anything until you report the findings.
2. **Generate mode** ("添加/更新更新日志"): create or update the note for a
   specific tag, or for a planned release that has not been tagged yet.

## Check mode

Run from the repository root:

```bash
git tag --sort=-v:refname
ls docs/update/ 2>/dev/null || echo "docs/update/ does not exist"
```

Report to the user:

- every existing tag and whether a matching `docs/update/<tag>.md` exists;
- any note file whose filename is not an exact tag name;
- whether the newest tag has a note at all.

Then ask whether to generate the missing notes. Never write files without
confirming which tags should be covered.

## Generate mode

1. Gather evidence with the read-only helper:

   ```bash
   .agents/skills/release-notes/scripts/git-release-context.sh
   ```

   Pass a tag explicitly when needed:

   ```bash
   .agents/skills/release-notes/scripts/git-release-context.sh --tag v0.2.0
   ```

   For a release that has not been tagged yet, use the latest existing tag as
   the source and `HEAD` as the planned release:

   ```bash
   .agents/skills/release-notes/scripts/git-release-context.sh \
     --target-tag v0.2.0 --from-tag "$(git tag --sort=-v:refname | head -n 1)"
   ```

   For the first planned release with no tags, omit `--from-tag` and use
   `--target-tag vX.Y.Z`; the helper reports all history reachable from HEAD.

2. Use the helper output as the source of truth. Identify the selected tag,
   release date, previous tag, commit range, commit subjects, and changed-file
   statistics before writing prose.
3. Create or update `docs/update/<tag>.md`. Keep the document in Chinese unless
   the user requests another language.
4. Include these sections: 版本、发布时间、概述、新功能/变更、修复、构建/发布说明、来源范围。Separate verified fixes (`fix:` commits or explicit bug-fix
   descriptions) from general improvements. Do not invent fixes, features, or
   test results that are absent from Git history or repository evidence.
5. For the first tag, when no previous tag exists, treat the complete history
   reachable from that tag as the release scope and state that it is the
   initial release. For later tags, use only commits after the previous tag and
   through the selected tag. Commit subjects in this repo are largely
   conventional (`feat(scope):`, `fix:`); use them to classify entries.
6. Keep the summary user-facing and concise. Preserve commit hashes in the
   source section so the note remains auditable.

## File conventions

- Store release notes only under `docs/update/`.
- Use the exact Git tag in the filename, for example `docs/update/v0.1.0.md`.
- Do not modify tags, commits, or remote branches as part of generating notes.
- Before finishing, verify the target file exists, run `git diff --check`, and
  report the tag and commit range used.

The helper is deliberately read-only and does not create or modify
release-note files; the final wording remains reviewable in the normal
project diff.
