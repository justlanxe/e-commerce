import type { TourStep } from "./SpotlightTour";

export type EditorTourTool = "templates" | "text" | "elements" | "uploads";

export interface EditorTourContext {
  /** window.innerWidth < 640 — matches the sm: visibility split in Editor.tsx */
  isMobile: boolean;
  /** Whether the active product has a 3D preview */
  supports3d: boolean;
  /** Whether the product is a set with multiple customizable items (thumbnail row shown) */
  hasMultipleItems: boolean;
  /** Expands the bottom tool dock if it is collapsed */
  ensureToolDockOpen: () => void;
  /** Turns the placement-zone guides on so the design-zone step has something to highlight */
  ensureZonesVisible: () => void;
  /** Makes the given tool the active one in the dock (and opens the dock), so its panel is visible */
  selectTool: (tool: EditorTourTool) => void;
}

// The toolbox walkthrough is identical on both viewports except for the intro
// copy (mobile switches tools by swiping). Each component step activates its
// tool so the customer sees the real panel while reading about it.
function buildToolboxSteps(ctx: EditorTourContext): TourStep[] {
  return [
    {
      id: "tool-dock",
      target: "tool-dock",
      title: "Your toolbox",
      body: ctx.isMobile
        ? "Everything you can add to your design lives down here. Swipe left or right on the tool name to switch tools — let's take a quick look at each one."
        : "Everything you can add to your design lives down here. Let's take a quick look at each tool.",
      onBeforeStep: ctx.ensureToolDockOpen,
    },
    {
      id: "dock-toggle",
      target: "dock-toggle",
      title: "Resize your toolbox",
      body: "Use these arrows to expand the toolbox when you want a bigger workspace, or minimize it to see more of your product.",
      onBeforeStep: ctx.ensureToolDockOpen,
    },
    {
      id: "tool-templates",
      target: "dock-components",
      mergeTargets: true,
      title: "Templates",
      body: "Ready-made designs to start from. Browse or search the library, pick one you like, and it's applied to your product — then tweak it however you want.",
      onBeforeStep: () => ctx.selectTool("templates"),
    },
    {
      id: "tool-text",
      target: "dock-components",
      mergeTargets: true,
      title: "Text",
      body: "Add your own words. Type your message, then pick the font, size, and styling — the text appears on the product and can be moved and rotated right on the canvas.",
      onBeforeStep: () => ctx.selectTool("text"),
    },
    {
      id: "tool-elements",
      target: "dock-components",
      mergeTargets: true,
      title: "Elements",
      body: "Decorative graphics and icons. Browse or search the collection and tap one to drop it onto your design, then resize and position it inside a design zone.",
      onBeforeStep: () => ctx.selectTool("elements"),
    },
    {
      id: "tool-uploads",
      target: "dock-components",
      mergeTargets: true,
      title: "Uploads",
      body: "Make it truly yours — upload your own images to place on the product, or bring your own fonts to use with the text tool.",
      onBeforeStep: () => ctx.selectTool("uploads"),
    },
    {
      id: "dock-menu",
      target: "dock-menu",
      title: "Quick menu",
      body: ctx.isMobile
        ? "Everything in one place — jump straight to any design component, review your order summary, or save your design."
        : "Everything in one place — jump straight to any design component, review your order summary, save your design, or check the keyboard shortcuts.",
      onBeforeStep: ctx.ensureToolDockOpen,
    },
  ];
}

export function buildEditorTourSteps(ctx: EditorTourContext): TourStep[] {
  if (ctx.isMobile) {
    const mobileSteps: TourStep[] = [
      {
        id: "welcome",
        title: "Welcome to the Design Editor",
        body: "Design your own personalized product right here. This quick tour shows you around — it takes about 30 seconds.",
      },
      {
        id: "canvas",
        target: "canvas",
        title: "Your canvas",
        body: "This is your product. Tap a layer to select it, then drag to move, pinch or use the handles to resize and rotate. A floating toolbar appears when a layer is selected.",
      },
      {
        id: "design-zone",
        target: "design-zone",
        title: "Design zones",
        body: "These dashed outlines are your design zones — the areas of the product that can be personalized. Tap one to choose where your design goes, and keep your text and graphics inside it. You can hide or show the guides with the eye button.",
        onBeforeStep: ctx.ensureZonesVisible,
      },
    ];

    if (ctx.hasMultipleItems) {
      mobileSteps.push({
        id: "product-items",
        target: "product-items",
        title: "Your set of items",
        body: "This product comes as a set. Tap a thumbnail to switch items — each one gets its own design, and a green dot marks the ones you've already designed.",
      });
    }

    mobileSteps.push(
      ...buildToolboxSteps(ctx),
      {
        id: "control-bar",
        target: "control-bar",
        title: "View controls",
        body: "Zoom in and out, pan with the hand tool, toggle zone guides, and switch between Flat and 3D preview to see your design from every angle.",
      },
      {
        id: "actions",
        target: "actions-mobile",
        title: "Everything else",
        body: "Tap here for the price breakdown, to save your design for later, add it to your cart — or replay this tutorial anytime.",
      },
    );

    return mobileSteps;
  }

  const steps: TourStep[] = [
    {
      id: "welcome",
      title: "Welcome to the Design Editor",
      body: "Design your own personalized product right here. This quick tour shows you around — it takes about 30 seconds.",
    },
    {
      id: "canvas",
      target: "canvas",
      title: "Your canvas",
      body: "This is your product. Click a layer to select it, then drag to move, or use the handles to resize and rotate. A floating toolbar appears when a layer is selected.",
    },
    {
      id: "design-zone",
      target: "design-zone",
      title: "Design zones",
      body: "These dashed outlines are your design zones — the areas of the product that can be personalized. Click one to choose where your design goes, and keep your text and graphics inside it. You can hide or show the guides with the eye button.",
      onBeforeStep: ctx.ensureZonesVisible,
    },
    ...buildToolboxSteps(ctx),
    {
      id: "control-bar",
      target: "control-bar",
      title: "View controls",
      body: "Zoom in and out, pan with the hand tool, toggle zone guides, and open a full preview of your design.",
    },
  ];

  if (ctx.supports3d) {
    steps.push({
      id: "preview-3d",
      target: "preview-3d",
      title: "See it in 3D",
      body: "Switch between the flat view and a 3D preview to see exactly how your design will look on the real product.",
    });
  }

  steps.push({
    id: "product-info",
    target: "product-info",
    title: "Live pricing",
    body: "The price updates as you design. Extras like oversized placements or multiple elements show up here as line items.",
  });

  if (ctx.hasMultipleItems) {
    steps.push({
      id: "product-items",
      target: "product-items",
      title: "Your set of items",
      body: "This product comes as a set. Click a thumbnail to switch items — each one gets its own design, and a green dot marks the ones you've already designed.",
    });
  }

  steps.push(
    {
      id: "actions",
      target: "actions-desktop",
      title: "Save or buy",
      body: "Save My Design keeps your work for later. When you're happy with it, hit Add to Cart.",
    },
    {
      id: "help",
      target: "help",
      title: "Replay anytime",
      body: "Click this button whenever you want to watch the tour again. Happy designing!",
    },
  );

  return steps;
}
