# Local Activity Report: UI FIX HOME

Owner: Guanez  
Date: 2026-03-27  
Category: UI Polish (Home/Landing)

## Summary

Adjusted home hero flowing menu theming to restore intended dark-mode visual behavior and border styling while keeping light-mode readability improvements.

## Problems Addressed

1. Light/dark polarity mismatch in hero flowing menu colors.
2. Dark mode visual regression in menu background/border values.

## Changes

File:
- client/src/pages/Home.tsx

What changed:
- Added/updated theme-aware color selection for flowing menu block.
- Restored preferred dark-mode background tone.
- Restored stronger category border color styling.

## Suggested Commit Message

style(home): polish hero flowing menu theme and border behavior

## Commit File List

- client/src/pages/Home.tsx
