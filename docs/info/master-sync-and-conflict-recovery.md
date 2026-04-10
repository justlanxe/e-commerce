# Master Sync and Conflict Recovery Guide

Date: 2026-04-08
Owner: Guanez
Type: Informational (not commit tracking)

## Why This Happened

Local master and origin/master diverged.

- Local master had extra local commits.
- origin/master had newer commits from merged PRs.
- A direct pull attempted an automatic merge and produced conflicts in overlapping files.

This is normal in collaborative workflows when the same files are edited on both sides.

## Safe Recovery Pattern

Use this sequence when master is diverged and you want a clean sync.

1. Snapshot current local state first.
2. Abort any in-progress merge.
3. Fetch latest remote refs.
4. Hard-sync local master to origin/master.

Commands:

```powershell
git status -sb
git branch backup/master-conflict-state-YYYYMMDD

# only if a merge is in progress
git merge --abort

git fetch origin
git checkout master
git reset --hard origin/master

git status -sb
git log -1 --oneline
```

## What Was Done in This Case

The following was completed safely:

- Merge conflict state on master was aborted.
- Backup branches were preserved before reset:
  - backup/master-conflict-state-20260408
  - backup/master-pre-sync-20260408
  - backup/master-before-reset-20260408-2
- Local master was hard-reset to origin/master.
- Final verification showed local master aligned with origin/master at commit 8625418.

## Recovery Option If Needed

If you need to recover the old local master work, create a branch from one of the backups:

```powershell
git checkout -b recover/local-master backup/master-before-reset-20260408-2
```

## Recommended Team Workflow

- Keep master as a clean mirror of origin/master.
- Start feature work from a feature branch, not from local master.
- Rebase or merge origin/master into long-lived feature branches regularly to reduce conflict size.
- Before pull operations on master, run:

```powershell
git status -sb
git fetch origin
git rev-list --left-right --count master...origin/master
```

This quickly shows divergence before conflict-heavy pulls happen.
