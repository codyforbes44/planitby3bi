/**
 * Helpers for the grocery list. Kept client-safe so both the page and the
 * server function can share the category vocabulary.
 */
export const GROCERY_CATEGORIES = [
  "Produce",
  "Bakery",
  "Dairy",
  "Meat",
  "Frozen",
  "Pantry",
  "Beverages",
  "Household",
  "Other",
] as const;
export type GroceryCategory = (typeof GROCERY_CATEGORIES)[number];

/**
 * In-store walking order. Used by the Shopping tab to render category
 * sections in roughly the sequence a shopper hits them.
 */
export const STORE_ORDER: GroceryCategory[] = [
  "Produce",
  "Bakery",
  "Dairy",
  "Meat",
  "Frozen",
  "Pantry",
  "Beverages",
  "Household",
  "Other",
];

const UNITS = new Set([
  "ea", "pk", "bag", "box", "can", "jar", "bottle", "btl",
  "lb", "lbs", "oz", "g", "kg", "ml", "l", "gal", "qt", "pt",
  "dozen", "doz",
]);

/**
 * Parse a free-text quick-add string like "2 lb chicken" or "3 avocados"
 * into a structured grocery entry. Falls back to a single ea/Other item.
 */
export function parseQuickAdd(input: string): {
  name: string;
  qty: number;
  unit: string | null;
} {
  const raw = input.trim().replace(/\s+/g, " ");
  if (!raw) return { name: "", qty: 1, unit: null };
  const m = raw.match(/^(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)?\s+(.+)$/);
  if (m) {
    const qty = Number(m[1]!.replace(",", "."));
    const maybeUnit = (m[2] ?? "").toLowerCase();
    if (maybeUnit && UNITS.has(maybeUnit)) {
      return { name: m[3]!.trim(), qty: isFinite(qty) ? qty : 1, unit: maybeUnit };
    }
    // No recognised unit — treat the second token as part of the name.
    return {
      name: `${m[2] ?? ""} ${m[3] ?? ""}`.trim(),
      qty: isFinite(qty) ? qty : 1,
      unit: null,
    };
  }
  return { name: raw, qty: 1, unit: null };
}

/** Guess a category for a name. Lightweight keyword match. */
const KEYWORDS: Record<GroceryCategory, RegExp> = {
  Produce: /\b(apple|banana|berr|grape|orange|lemon|lime|melon|onion|garlic|potato|tomato|pepper|carrot|celery|spinach|kale|lettuce|cucumber|avocado|broccoli|cauliflower|mushroom|salad|herb|cilantro|parsley|ginger|fruit|veg)/i,
  Bakery: /\b(bread|bagel|bun|roll|tortilla|pita|croissant|donut|muffin|cake|pastry)/i,
  Dairy: /\b(milk|cheese|yogurt|butter|cream|egg|sour cream|cottage)/i,
  Meat: /\b(chicken|beef|pork|turkey|sausage|bacon|ham|steak|fish|salmon|shrimp|tuna|lamb)/i,
  Frozen: /\b(frozen|ice cream|popsicle)/i,
  Pantry: /\b(rice|pasta|flour|sugar|salt|oil|sauce|cereal|oats|bean|lentil|spice|peanut|jam|honey|coffee|tea|chip|cracker|cookie|snack|tortilla chip)/i,
  Beverages: /\b(water|soda|juice|beer|wine|coke|sprite|gatorade|drink)/i,
  Household: /\b(paper towel|toilet|napkin|soap|detergent|cleaner|trash|battery|foil|wrap|sponge|bag|tissue|toothpaste|shampoo)/i,
  Other: /.^/, // never matches
};

export function guessCategory(name: string): GroceryCategory {
  for (const cat of GROCERY_CATEGORIES) {
    if (cat === "Other") continue;
    if (KEYWORDS[cat].test(name)) return cat;
  }
  return "Other";
}