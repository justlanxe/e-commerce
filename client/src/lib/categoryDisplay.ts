import { CATEGORY_IMAGES, HERO_IMAGES } from "../config/images";
import choppingBoardsIcon from "../assets/category-icons/chopping-boards.svg";
import bagsAndCarryIcon from "../assets/category-icons/bags-and-carry.svg";
import bottleOpenersIcon from "../assets/category-icons/bottle-openers-corkscrews.svg";
import cheeseBoardsIcon from "../assets/category-icons/cheese-boards-tools.svg";
import drinkwareIcon from "../assets/category-icons/drinkware.svg";
import essentialOilIcon from "../assets/category-icons/essential-oil-storage.svg";
import homeStorageIcon from "../assets/category-icons/home-storage.svg";
import kitchenAccessoriesIcon from "../assets/category-icons/kitchen-accessories.svg";
import mugsIcon from "../assets/category-icons/mugs.svg";
import whiskeyIcon from "../assets/category-icons/whiskey-gift-sets.svg";
import wineIcon from "../assets/category-icons/wine-cases-tools.svg";
import woodSlateIcon from "../assets/category-icons/wood-slate-crafts.svg";

type ImageKind = "category" | "hero";

export interface StorefrontCategoryLike {
  slug: string;
  name: string;
  display_order?: number;
}

export type StorefrontCollectionId =
  | "kitchen-prep"
  | "bar-drinkware"
  | "home-storage"
  | "bags-carry"
  | "crafts-decor";

export const STOREFRONT_COLLECTIONS: Array<{
  id: StorefrontCollectionId;
  label: string;
}> = [
  { id: "kitchen-prep", label: "Kitchen & Prep" },
  { id: "bar-drinkware", label: "Bar & Drinkware" },
  { id: "home-storage", label: "Home & Storage" },
  { id: "bags-carry", label: "Bags & Carry" },
  { id: "crafts-decor", label: "Crafts & Decor" },
];

const collectionBySlug: Record<string, StorefrontCollectionId> = {
  "chopping-boards": "kitchen-prep",
  "cheese-boards-tools": "kitchen-prep",
  "kitchen-accessories": "kitchen-prep",
  "bottle-openers-corkscrews": "bar-drinkware",
  "drinkware": "bar-drinkware",
  "whiskey-gift-sets": "bar-drinkware",
  "wine-cases-tools": "bar-drinkware",
  "mugs": "bar-drinkware",
  "home-storage": "home-storage",
  "essential-oil-storage": "home-storage",
  "bags-and-carry": "bags-carry",
  "wood-slate-crafts": "crafts-decor",
};

const categoryImageBySlug: Record<string, string> = {
  "chopping-boards": CATEGORY_IMAGES.choppingBoards,
  "kitchen-knives": CATEGORY_IMAGES.kitchenKnives,
  "can-openers": CATEGORY_IMAGES.canOpeners,
  "cheese-tags": CATEGORY_IMAGES.cheeseTags,
  "kitchen-accessories": CATEGORY_IMAGES.kitchenKnives,
  "bags-and-carry": CATEGORY_IMAGES.choppingBoards,
  "cheese-boards-tools": CATEGORY_IMAGES.cheeseTags,
  "bottle-openers-corkscrews": CATEGORY_IMAGES.canOpeners,
};

const heroImageBySlug: Record<string, string> = {
  "chopping-boards": HERO_IMAGES.choppingBoards,
  "kitchen-knives": HERO_IMAGES.kitchenKnives,
  "can-openers": HERO_IMAGES.canOpeners,
  "cheese-tags": HERO_IMAGES.cheeseTags,
  "kitchen-accessories": HERO_IMAGES.kitchenKnives,
  "bags-and-carry": HERO_IMAGES.choppingBoards,
  "cheese-boards-tools": HERO_IMAGES.cheeseTags,
  "bottle-openers-corkscrews": HERO_IMAGES.canOpeners,
};

const categoryIconBySlug: Record<string, string> = {
  "chopping-boards": choppingBoardsIcon,
  "bags-and-carry": bagsAndCarryIcon,
  "bottle-openers-corkscrews": bottleOpenersIcon,
  "cheese-boards-tools": cheeseBoardsIcon,
  "drinkware": drinkwareIcon,
  "essential-oil-storage": essentialOilIcon,
  "home-storage": homeStorageIcon,
  "kitchen-accessories": kitchenAccessoriesIcon,
  "mugs": mugsIcon,
  "whiskey-gift-sets": whiskeyIcon,
  "wine-cases-tools": wineIcon,
  "wood-slate-crafts": woodSlateIcon,
};

const categoryIconByCollection: Record<StorefrontCollectionId, string> = {
  "kitchen-prep": choppingBoardsIcon,
  "bar-drinkware": mugsIcon,
  "home-storage": homeStorageIcon,
  "bags-carry": bagsAndCarryIcon,
  "crafts-decor": woodSlateIcon,
};

export function getCategoryImage(
  slug: string,
  kind: ImageKind = "category",
  imageUrl?: string,
): string {
  const customImage = (imageUrl || "").trim();
  if (customImage) {
    return customImage;
  }

  const imageMap = kind === "hero" ? heroImageBySlug : categoryImageBySlug;
  return imageMap[slug] || imageMap["chopping-boards"];
}

export function getCategoryIcon(category: string | StorefrontCategoryLike): string {
  const resolved =
    typeof category === "string"
      ? {
          slug: category,
          name: category.replace(/-/g, " "),
        }
      : category;

  const slug = resolved.slug.toLowerCase();

  if (categoryIconBySlug[slug]) {
    return categoryIconBySlug[slug];
  }

  const collectionId = getStorefrontCollectionId(resolved);
  return categoryIconByCollection[collectionId] || choppingBoardsIcon;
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
  const collection = getStorefrontCollectionId(category);
  const index = STOREFRONT_COLLECTIONS.findIndex((entry) => entry.id === collection);
  return index >= 0 ? index : STOREFRONT_COLLECTIONS.length;
}

export function getStorefrontCollectionId(
  category: StorefrontCategoryLike,
): StorefrontCollectionId {
  const slug = category.slug.toLowerCase();
  const name = category.name.toLowerCase();

  if (collectionBySlug[slug]) {
    return collectionBySlug[slug];
  }

  const source = `${slug} ${name}`;

  if (["bag", "tote", "carry", "burlap"].some((keyword) => source.includes(keyword))) {
    return "bags-carry";
  }

  if (
    ["wine", "whiskey", "drink", "mug", "shot", "decanter", "glass", "bar"].some(
      (keyword) => source.includes(keyword),
    )
  ) {
    return "bar-drinkware";
  }

  if (
    ["home", "storage", "mirror", "container", "bread", "beauty", "essential"].some(
      (keyword) => source.includes(keyword),
    )
  ) {
    return "home-storage";
  }

  if (["slate", "wood", "pine", "craft", "coaster", "tray", "slice", "decor"].some((keyword) => source.includes(keyword))) {
    return "crafts-decor";
  }

  return "kitchen-prep";
}

export function groupStorefrontCategoriesByCollection<T extends StorefrontCategoryLike>(
  categories: T[],
): Record<StorefrontCollectionId | "all", T[]> {
  const grouped: Record<StorefrontCollectionId | "all", T[]> = {
    "kitchen-prep": [],
    "bar-drinkware": [],
    "home-storage": [],
    "bags-carry": [],
    "crafts-decor": [],
    all: [...categories],
  };

  for (const category of categories) {
    const id = getStorefrontCollectionId(category);
    grouped[id].push(category);
  }

  return grouped;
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
