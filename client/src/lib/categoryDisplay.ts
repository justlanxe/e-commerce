import { CATEGORY_IMAGES, HERO_IMAGES } from "../config/images";

type ImageKind = "category" | "hero";

export interface StorefrontCategoryLike {
  slug: string;
  name: string;
  display_order?: number;
}

const categoryImageBySlug: Record<string, string> = {
  "chopping-boards": CATEGORY_IMAGES.choppingBoards,
  "kitchen-knives": CATEGORY_IMAGES.kitchenKnives,
  "can-openers": CATEGORY_IMAGES.canOpeners,
  "cheese-tags": CATEGORY_IMAGES.cheeseTags,
};

const heroImageBySlug: Record<string, string> = {
  "chopping-boards": HERO_IMAGES.choppingBoards,
  "kitchen-knives": HERO_IMAGES.kitchenKnives,
  "can-openers": HERO_IMAGES.canOpeners,
  "cheese-tags": HERO_IMAGES.cheeseTags,
};

export function getCategoryImage(slug: string, kind: ImageKind = "category"): string {
  const imageMap = kind === "hero" ? heroImageBySlug : categoryImageBySlug;
  return imageMap[slug] || imageMap["chopping-boards"];
}

export function getCategoryEmoji(slug: string): string {
  if (slug.includes("knife")) return "🔪";
  if (slug.includes("board")) return "🪵";
  if (slug.includes("open")) return "🥫";
  if (slug.includes("tag")) return "🏷️";
  return "📦";
}

export function getCategoryDescription(name: string, description?: string): string {
  if (description && description.trim()) {
    return description;
  }

  return `Explore customizable ${name.toLowerCase()} for your next order.`;
}

function getStorefrontPriority(category: StorefrontCategoryLike): number {
  const slug = category.slug.toLowerCase();
  const name = category.name.toLowerCase();

  const wearableKeywords = ["shirt", "hoodie", "hat", "cap", "wear", "apparel", "tote"];
  const kitchenKeywords = ["knife", "board", "opener", "cheese", "kitchen"];

  if (wearableKeywords.some((keyword) => slug.includes(keyword) || name.includes(keyword))) {
    return 0;
  }

  if (kitchenKeywords.some((keyword) => slug.includes(keyword) || name.includes(keyword))) {
    return 1;
  }

  return 2;
}

export function sortStorefrontCategories<T extends StorefrontCategoryLike>(
  categories: T[],
): T[] {
  return [...categories].sort((a, b) => {
    const orderDiff = (a.display_order ?? 9999) - (b.display_order ?? 9999);
    if (orderDiff !== 0) return orderDiff;

    // Fall back to storefront grouping only when order is missing or tied.
    const priorityDiff = getStorefrontPriority(a) - getStorefrontPriority(b);
    if (priorityDiff !== 0) return priorityDiff;

    return a.name.localeCompare(b.name);
  });
}
