import type { TourStep } from "./SpotlightTour";

// ---------------------------------------------------------------------------
// Step definitions for the admin design-tool tours (graphic-designer role):
// the Ready-Made Template Builder and the Product Layout zone editor. Each
// tool hosts its own tour; builders receive callbacks so pre-steps can drive
// tool state (e.g. select a field/zone) before measuring.
// ---------------------------------------------------------------------------

export interface ReadyMadeBuilderTourContext {
  /** Selects the first text field so the field editor panel is visible */
  selectFirstField: () => void;
}

export function buildReadyMadeBuilderTourSteps(ctx: ReadyMadeBuilderTourContext): TourStep[] {
  return [
    {
      id: "welcome",
      title: "Ready-Made Template Builder",
      body: "This is where you create the finished designs customers can personalize in the editor — background artwork plus the text fields they fill in with their own words. Quick tour of the tools?",
    },
    {
      id: "canvas",
      target: "rmb-canvas",
      title: "Live preview",
      body: "Your template exactly as customers will see it. Click the canvas to place the selected text field, drag a field to move it, and use its handles to resize. The artwork container has handles of its own.",
    },
    {
      id: "name",
      target: "rmb-name",
      title: "Name your template",
      body: "This is the name customers see when browsing ready-made designs — make it descriptive.",
    },
    {
      id: "artwork",
      target: "rmb-artwork",
      title: "Background artwork",
      body: "Upload the decorative image (SVG or PNG). Keep it artwork-only — any text customers should be able to change belongs in a text field, not baked into the image.",
    },
    {
      id: "fields",
      target: "rmb-fields",
      mergeTargets: true,
      title: "Text fields",
      body: "Each field is a slot customers fill in — a name, a date, a message. Add as many as the design needs, and click one to edit its settings.",
    },
    {
      id: "field-editor",
      target: "rmb-field-editor",
      title: "Field settings",
      body: "Fine-tune the selected field: label and placeholder, the font (upload a new one right here), size, bold/italic, alignment, letter spacing, and a character limit.",
      onBeforeStep: ctx.selectFirstField,
    },
    {
      id: "history",
      target: "rmb-history",
      mergeTargets: true,
      title: "Undo & redo",
      body: "Experiment freely — step backward and forward through your changes, or use Ctrl+Z and Ctrl+Shift+Z.",
    },
    {
      id: "save",
      target: "rmb-save",
      title: "Save your template",
      body: "When it looks right, save it — the template appears in the Ready-Made list and, once active, customers can pick it in the editor.",
    },
  ];
}

export interface LayoutEditorTourContext {
  /** Whether the product has more than one customizable image (image selector shown) */
  hasMultipleImages: boolean;
  /** Selects the first design zone so the settings panel is visible */
  selectFirstZone: () => void;
}

export function buildLayoutEditorTourSteps(ctx: LayoutEditorTourContext): TourStep[] {
  const steps: TourStep[] = [
    {
      id: "welcome",
      title: "Product Layout editor",
      body: "Here you define the design areas — the zones on this product customers are allowed to personalize in the editor. Quick tour of the tools?",
    },
    {
      id: "canvas",
      target: "ple-canvas",
      title: "The layout canvas",
      body: "Design areas are drawn right on the product image. Drag a zone to position it, drag its handles to resize, and press Delete to remove a focused zone.",
    },
  ];

  if (ctx.hasMultipleImages) {
    steps.push({
      id: "images",
      target: "ple-images",
      title: "Product images",
      body: "This product has several images — each one keeps its own set of design areas. Switch images here to lay out each side or item.",
    });
  }

  steps.push(
    {
      id: "rotation",
      target: "ple-rotation",
      title: "Image rotation",
      body: "Rotate the product image so it faces the way customers should design on it.",
    },
    {
      id: "zones",
      target: "ple-zones",
      title: "Design areas",
      body: "Every zone for the current image is listed here. Add new areas, and click one to select it on the canvas and open its settings.",
    },
    {
      id: "zone-settings",
      target: "ple-zone-settings",
      title: "Zone settings",
      body: "Precise control over the selected area: its label, exact width and height, shape, corner radius, material, and rotation.",
      onBeforeStep: ctx.selectFirstZone,
    },
    {
      id: "history",
      target: "ple-history",
      mergeTargets: true,
      title: "Undo & redo",
      body: "Step backward and forward through your layout changes, or use Ctrl+Z and Ctrl+Shift+Z.",
    },
    {
      id: "save",
      target: "ple-save",
      title: "Save the layout",
      body: "Save Layout activates once you've made a change. Saving updates what customers see immediately in the design editor.",
    },
  );

  return steps;
}
