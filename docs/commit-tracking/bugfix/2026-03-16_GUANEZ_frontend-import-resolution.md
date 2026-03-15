# Bugfix Report: Frontend Import Resolution

Owner: Guanez  
Date: 2026-03-16  
Category: Bugfix  
Area: Frontend, Vite, Shared Utilities

## Summary

The frontend dev server failed to start because Vite could not resolve imports pointing to files inside `client/src/lib`, but that directory did not exist in the project.

The first visible error was from `AdminSidebar.tsx`, but the issue affected multiple components.

## Error Seen

```text
[plugin:vite:import-analysis] Failed to resolve import "../../lib/utils"
from "src/components/admin/AdminSidebar.tsx". Does the file exist?
```

## Affected Imports

These imports referenced files that were missing from the repo:

- `client/src/components/admin/AdminSidebar.tsx` -> `../../lib/utils`
- `client/src/components/admin/RecentActivityTable.tsx` -> `../../lib/utils`
- `client/src/components/admin/StatCard.tsx` -> `../../lib/utils`
- `client/src/components/ui/*` -> `../../lib/utils`
- `client/src/components/MugPreviewRenderer.tsx` -> `../lib/warpUtils`

## Root Cause

The codebase already expected a shared utilities folder under `client/src/lib`, but the folder and its files were missing.

This caused Vite's import analysis step to fail before the app could render. Vite stops immediately on unresolved imports because it cannot build the dependency graph for the module tree.

In practical terms:

1. `AdminSidebar.tsx` imported `cn` from `../../lib/utils`
2. `utils.ts` was not present
3. Vite could not resolve the path
4. The dev server displayed the import-analysis error overlay and blocked the module from loading

There was a second missing module waiting behind the first one:

1. `MugPreviewRenderer.tsx` imported `warpDesignForMug` from `../lib/warpUtils`
2. `warpUtils.ts` was also missing

So even if only `utils.ts` had been restored, the app would likely have failed again on the next missing import.

## Fix Applied

Two missing files were added under `client/src/lib`:

### 1. `client/src/lib/utils.ts`

Added a shared `cn()` helper used by the UI and admin components.

Purpose:

- Combines conditional class names with `clsx`
- Resolves Tailwind class conflicts with `tailwind-merge`

This is a common utility in Tailwind-based React projects.

### 2. `client/src/lib/warpUtils.ts`

Added the mug preview helper used by `MugPreviewRenderer.tsx`.

Purpose:

- Defines the `WarpAngle` type
- Exports `warpDesignForMug()`
- Creates a basic cylindrical-style preview effect for mug artwork

This restored the missing dependency so the preview component could be imported correctly.

## Result After Fix

After restoring the missing `lib` files, the Vite dev server started successfully and served the app at:

```text
http://localhost:5173/
```

This fix resolved the immediate startup blocker.

## What This Did Not Fix

This bug fix only addressed missing import files.

The project still has separate TypeScript build errors for production build, including:

- type mismatches in admin product data
- missing fields in mock admin data
- a few code issues unrelated to import resolution

Those are separate problems and should be fixed independently.

## Why This Likely Happened

Possible causes include:

- incomplete handover of the project
- files not committed before transfer
- a partial merge or cherry-pick
- a local-only utilities folder that never made it into Git

## Prevention

To avoid this type of issue in future handovers:

1. Run `npm run build` before handing off the frontend
2. Run `npm run dev` after cloning on a clean machine
3. Check for missing shared folders like `src/lib`, `src/hooks`, and `src/services`
4. Avoid relying on untracked local helper files
5. Include a short handover checklist in project documentation

## Files Added For The Fix

- `client/src/lib/utils.ts`
- `client/src/lib/warpUtils.ts`

## Verification Performed

The following was verified after the fix:

- frontend dependencies were installed successfully
- Vite started without the unresolved import error
- the previous import-analysis crash no longer blocked local development