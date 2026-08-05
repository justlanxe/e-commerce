/**
 * Centralized image configuration for the site.
 * Update imports here to change images site-wide.
 *
 * All product images live in  src/assets/  — just swap the files
 * (keep the same filename) or update the import below.
 */

// ─── Local asset imports ────────────────────────────────────────────────────

import choppingBoardImg from "../assets/cutting-b.jpeg";
import cuttingBoardImg from "../assets/cutting-b.jpeg";
import knivesImg from "../assets/knives.jpg";
import canOpenerImg from "../assets/can-opener.jpg";
import cheeseTagsImg from "../assets/cheese-tags.jpg";
import woodenMugLidImg from "../assets/wooden-muglid.webp";

// ─── Product / Category Images ──────────────────────────────────────────────

/** Images used for the "Shop by Category" cards and hero FlowingMenu */
export const CATEGORY_IMAGES = {
  /** Wooden chopping / cutting boards */
  choppingBoards: cuttingBoardImg,
  /** Kitchen knives with wooden handles */
  kitchenKnives: knivesImg,
  /** Wooden-handled can / bottle opener */
  canOpeners: canOpenerImg,
  /** Wooden laser-engraved cheese marker tags */
  cheeseTags: cheeseTagsImg,
} as const;

/** Wider hero-banner versions (same source, use for FlowingMenu) */
export const HERO_IMAGES = {
  choppingBoards: choppingBoardImg,
  kitchenKnives: knivesImg, // Use the wider, less-cropped knives image for FlowingMenu
  canOpeners: canOpenerImg,
  cheeseTags: cheeseTagsImg,
} as const;

/** Miscellaneous product assets */
export const PRODUCT_IMAGES = {
  woodenMugLid: woodenMugLidImg,
} as const;

// ─── Testimonial / Avatar Images (external – tiny thumbnails) ───────────────

export const AVATAR_IMAGES = {
  avatar1:
    "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=64&h=64&fit=crop&crop=face",
  avatar2:
    "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=face",
  avatar3:
    "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=64&h=64&fit=crop&crop=face",
  avatar4:
    "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=64&h=64&fit=crop&crop=face",
} as const;
