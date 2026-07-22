import type { Promotion } from "../services/api";

const STORAGE_KEY = "promotions:dismissed";

/**
 * Dismissals are keyed on the promo id *and* its updated_at timestamp.
 *
 * That means editing a promotion in the admin re-shows it to everyone who had
 * dismissed the previous copy — closing "20% off" should not permanently hide
 * next month's sale.
 */
export const getDismissalKey = (promotion: Promotion): string =>
  `${promotion.id}:${promotion.updated_at}`;

const readDismissed = (): string[] => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === "string") : [];
  } catch {
    return [];
  }
};

export const isDismissed = (promotion: Promotion): boolean =>
  readDismissed().includes(getDismissalKey(promotion));

export const dismissPromotion = (promotion: Promotion): void => {
  const key = getDismissalKey(promotion);
  const existing = readDismissed();
  if (existing.includes(key)) return;
  try {
    // Cap the list so a long-lived browser doesn't accumulate dead keys.
    const next = [...existing, key].slice(-50);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable (private mode / quota) — the promo simply reappears
    // on the next load, which is the safer failure direction.
  }
};

export const filterDismissed = (promotions: Promotion[]): Promotion[] => {
  const dismissed = new Set(readDismissed());
  return promotions.filter(
    (promotion) => !promotion.dismissible || !dismissed.has(getDismissalKey(promotion)),
  );
};
