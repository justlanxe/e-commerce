# Design Flow Guide — Plan

A progressive onboarding tooltip system that walks users through the design editor step by step.

## Guiding Principles

- **Progressive discovery**: show one hint at a time, in logical order
- **Dismissible**: each step has "Got it" / "Don't show again"
- **Persistent dismissal via localStorage** so returning users aren't re-bombarded
- **Context-aware**: only show the relevant step when the UI state matches
- **Design-forward**: subtle animations (fade, bounce), minimal visual weight, positioned near the relevant control

## Proposed Steps

| # | Trigger condition | Tooltip content | Target location |
|---|---|---|---|
| 1 | No zone selected, no content added yet | "Click a design area to start personalizing" | Center-top of canvas, pointing down at zones |
| 2 | Zone just selected, text tool active | "Type your message or pick a template below" | Above the bottom toolbar / template panel |
| 3 | Text added, zone still selected | "Change the font, size, and color using the bar that appeared" | Near floating text toolbar |
| 4 | User clicks "Upload Image" for first time | "Drag & drop an image or click here to upload" | Above upload area |
| 5 | User opens templates for first time | "Choose a ready-made design or start from scratch" | Above template grid |
| 6 | User has content in at least 2 zones | "Each zone can have its own text or design — click another area to edit it separately" | Center-top of canvas |
| 7 | User clicks "Add to Cart" for first time | "Review your design in full screen before adding to cart" | Near the cart/preview button |

## Implementation Approach

### State management
- `designFlowStep: number | null` — current step index (null = completed/dismissed)
- `dismissedSteps: Set<number>` — persisted in localStorage key `"design-flow-dismissed"`
- `completedSteps: Set<number>` — a step is "completed" when the user performs the target action (not just dismisses)

### Persistence
- On mount, read `localStorage.getItem("design-flow-dismissed")` and parse JSON array
- On dismiss, write back updated array
- A "Reset design flow" button in settings (optional)

### Component
- Single `<DesignFlowTooltip>` component rendered as a portal or absolute overlay
- Accepts: `step`, `onDismiss`, `onComplete`, `targetRect`, `children`
- Renders a floating card with arrow pointing at targetRect
- Transitions: fade + subtle slide on appear/disappear

### Edge cases
- Mobile: tooltip should reposition to bottom of screen, pointing up
- If target element is off-screen or scrolled away, hide tooltip
- Dismissed steps should never re-appear, even across sessions
- If user manually performs the action before seeing the tooltip, mark step as completed and skip it silently

## Files to create / modify

- `client/src/components/DesignFlowTooltip.tsx` — new component
- `client/src/pages/Editor.tsx` — integrate state, step logic, render tooltip
- Optionally: `client/src/hooks/useDesignFlow.ts` — encapsulate step logic, localStorage read/write

## Future expansion

Goal is a full in-app "tour" that can be triggered manually from a help menu, not just first-visit hints. Steps could also link to short video/animated GIF demos.
