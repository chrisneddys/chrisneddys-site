import prices from "./menuPrices.json";

/**
 * The live Chris N Eddy's menu, mirrored from the Otter Direct storefront.
 *
 * `otterId` is the item UUID Otter uses in its own URLs. Combined with the
 * store path in `otter.ts` it produces a link that opens that exact item with
 * its add-to-cart sheet already up — see `itemOrderUrl`.
 *
 * No price is typed here. Prices live in `menuPrices.json`, which
 * `scripts/sync-menu-prices.mjs` fills from Otter's own menu; the "Menu Prices"
 * workflow runs it every three hours. To change a price, change it in Otter.
 *
 * Names must match the storefront exactly. When an item is renamed or recreated
 * in Otter its UUID changes and the deep link 404s, so treat this file as a
 * mirror of Otter, never as an independent source of truth.
 */

export type MenuItem = {
  /** Stable slug for React keys and in-page anchors. */
  id: string;
  /** Otter item UUID. Drives the per-item deep link. */
  otterId: string;
  /**
   * Basename of the item's photo in /public/menu, without extension.
   * `<photo>-thumb.webp` is the 200px row thumbnail, `<photo>.webp` the 720px
   * version the item sheet loads. Some photos are shared between items, so
   * this is the photo's own id rather than the item's.
   */
  photo?: string;
  /**
   * A photo per Way, for items shot both ways (issue #208): Chris’s Way with
   * lettuce and tomato, Eddy’s Way with pickles and grilled onions. `photo`
   * is the default, shown for a Way that isn't listed here.
   */
  wayPhotos?: Partial<Record<WayId, string>>;
  /** Exactly as Otter names it — the name is part of the deep link path. */
  name: string;
  desc: string;
  /** US dollars, the pickup price on the storefront, from `menuPrices.json`. */
  price: number;
  signature?: boolean;
  /** True when the item accepts the free topping modifiers (the Ways). */
  takesToppings?: boolean;
  /**
   * True for a row that is really merchandise wearing an Otter item id, not
   * food — the Ball-Cap under Secret Menu. It stays in this file because its
   * `otterId` and price are reconciled against the same storefront as every
   * other row here, but `isFoodItem`/`foodMenu` below keep it off the food
   * menu everywhere the menu is actually shown, browsed or crawled.
   */
  isMerch?: boolean;
};

export type MenuCategoryKey = "sliders" | "combos" | "fries" | "secret" | "drinks";

/**
 * The date a price last changed, written by the price sync.
 *
 * Read by the sitemap so `lastmod` on /menu/ reflects when the prices actually
 * changed rather than when the site happened to be rebuilt, and shown on the
 * menu itself so a guest can see the prices are current.
 */
export const MENU_UPDATED: string = prices.updated;

/** Throws rather than show a guest an item with no price; that fails the build. */
function priceOf(group: "items" | "extras", id: string): number {
  const price = (prices[group] as Record<string, number>)[id];
  if (typeof price !== "number") throw new Error(`menuPrices.json has no price for ${group}/${id}`);
  return price;
}

export const categoryTitles: Record<MenuCategoryKey, string> = {
  sliders: "Sliders",
  combos: "Slider & Fries Combos",
  fries: "Fries & Sides",
  secret: "Secret Menu",
  drinks: "Drinks",
};

const rows: Record<MenuCategoryKey, Omit<MenuItem, "price">[]> = {
  sliders: [
    {
      id: "chris-n-eddy-s-slider",
      otterId: "de38e42c-7600-473f-913f-acb6b2a45aa8",
      photo: "chris-n-eddy-s-slider-chris",
      wayPhotos: { eddy: "chris-n-eddy-s-slider-eddy" },
      name: "Chris N Eddy's Slider",
      desc: "Two smashed patties, two slices of cheese, buttered and toasted Martin’s potato roll.",
      signature: true,
      takesToppings: true,
    },
    {
      id: "single-patty-slider",
      otterId: "9f342712-de8e-4a0f-9680-c55fbc60bc2e",
      photo: "single-patty-slider-chris",
      wayPhotos: { eddy: "single-patty-slider-eddy" },
      name: "Single Patty Slider",
      desc: "One smashed patty and a slice of cheese on a buttered, toasted Martin’s roll.",
      takesToppings: true,
    },
    {
      id: "triple-patty-slider",
      otterId: "123dd31f-36a8-48ff-9f6e-40aeb7b4c3d9",
      photo: "triple-patty-slider-chris",
      wayPhotos: { eddy: "triple-patty-slider-eddy" },
      name: "Triple Patty Slider",
      desc: "Three smashed patties on three slices of cheese.",
      takesToppings: true,
    },
    {
      id: "grilled-cheese",
      otterId: "5a6adaac-1bee-49a9-afbd-9449756a0d1e",
      photo: "grilled-cheese",
      name: "Grilled Cheese",
      desc: "Two slices of cheese in a buttered, reverse-toasted Martin’s potato bun.",
    },
  ],
  combos: [
    {
      id: "1-slider-and-fries",
      otterId: "d119da4a-bfc1-4913-8249-21dd96d58456",
      photo: "combo-1-chris",
      wayPhotos: { eddy: "combo-1-eddy" },
      name: "1 Slider and Fries",
      desc: "One slider and a side of fries. A slider is two smashed patties on two slices of cheese, buttered Martin’s roll.",
      takesToppings: true,
    },
    {
      id: "2-sliders-and-fries",
      otterId: "7bbcdf64-0e6f-489f-8ca4-0bee1e835bb0",
      photo: "combo-2-chris",
      wayPhotos: { eddy: "combo-2-eddy" },
      name: "2 Sliders and Fries",
      desc: "Two sliders and a side of fries. The order most people are actually here for.",
      signature: true,
      takesToppings: true,
    },
    {
      id: "2-triples-and-fries",
      otterId: "c191ef14-1142-4b82-a230-8fe5850bbb7f",
      photo: "2-triples-and-fries-chris",
      wayPhotos: { eddy: "2-triples-and-fries-eddy" },
      name: "2 Triples and Fries",
      desc: "Two triples (three patties, three slices of cheese each) and a side of fries.",
      takesToppings: true,
    },
    {
      id: "2-grilled-cheeses-and-fries",
      otterId: "ea389886-8fd5-4871-a31e-6cfc76eebdea",
      photo: "2-grilled-cheeses-and-fries",
      name: "2 Grilled Cheeses and Fries",
      desc: "Two grilled cheeses with a side of fries.",
    },
  ],
  fries: [
    {
      id: "straight-cut-fries",
      otterId: "2736f0a2-a7c8-4901-8a3d-3f074367b70a",
      photo: "straight-cut-fries",
      name: "Straight-Cut Fries",
      desc: "A side of fries.",
    },
    {
      id: "cheese-fries",
      otterId: "e2233b25-5761-4be8-a891-4e6e77aa1a50",
      photo: "cheese-fries",
      name: "Cheese Fries",
      desc: "Melted cheese over a side of fries.",
    },
    {
      id: "loaded-fries",
      otterId: "db826564-9237-48f6-9756-b8320bea377c",
      photo: "loaded-fries",
      name: "Loaded Fries",
      desc: "Melted cheese, Chris N Eddy’s sauce and grilled onions over the fries.",
    },
    {
      id: "side-of-yellow-chilies",
      otterId: "4e0c491a-57b0-44ac-9964-a22ce05670e6",
      photo: "yellow-chilies",
      name: "Side of Yellow Chilies",
      desc: "2–3 yellow chilies in a 2oz cup.",
    },
    {
      id: "extra-chris-n-eddy-s-sauce",
      otterId: "ece67cf5-f628-4562-a2a0-7f445403a650",
      photo: "chris-n-eddy-s-sauce",
      name: "Extra Chris N Eddy's Sauce",
      desc: "The signature sauce, in a 4oz cup.",
    },
  ],
  secret: [
    {
      id: "the-quad",
      otterId: "43d72be5-d38f-459d-9306-4c45f512715a",
      photo: "the-quad-chris",
      wayPhotos: { eddy: "the-quad-eddy" },
      name: "The Quad",
      desc: "Four smashed patties on four slices of cheese, one roll. Exactly what it says.",
      signature: true,
      takesToppings: true,
    },
    {
      id: "the-triple-pack",
      otterId: "b5fa7b7a-c1bf-4516-885d-02aac4571cfe",
      photo: "triple-pack-eddy",
      name: "The Triple Pack",
      desc: "Three doubles with a side of fries.",
      takesToppings: true,
    },
    {
      id: "the-family-box",
      otterId: "283855c8-4586-4f3e-9457-aa2528f6dad9",
      photo: "family-box-eddy",
      name: "The Family Box",
      desc: "Four doubles with two sides of fries.",
      takesToppings: true,
    },
    {
      id: "the-reverse-bun",
      otterId: "e6bc7175-79e2-4813-abca-d1618df90ba8",
      photo: "reverse-bun-chris",
      wayPhotos: { eddy: "reverse-bun-eddy" },
      name: "The Reverse Bun",
      desc: "The Slider, but the toasted buns go on upside down.",
      takesToppings: true,
    },
    {
      id: "chris-n-eddy-s-ball-cap-limited-run",
      otterId: "32636e41-adf8-4307-b68e-4bb34fb71364",
      photo: "6cff1a91-e6d5-4bad-adc6-e62bc26f19cf",
      name: "Chris N Eddy's Ball-Cap (Limited Run)",
      desc: "Limited quantity. One size fits all.",
      isMerch: true,
    },
  ],
  drinks: [
    {
      id: "strawberry-shake-20-oz-cup",
      otterId: "931c2d0b-54c2-420b-b5eb-fbb2201fa223",
      photo: "strawberry-shake",
      name: "Strawberry Shake (20 oz cup)",
      desc: "20oz. A quiet legend.",
    },
    {
      id: "chocolate-shake-20-oz-cup",
      otterId: "0de9cdf0-14b6-49b7-bba8-753950e48f6f",
      photo: "chocolate-shake",
      name: "Chocolate Shake (20 oz cup)",
      desc: "20oz. Rich.",
    },
    {
      id: "vanilla-shake-20-oz-cup",
      otterId: "e7e9803f-644d-4598-bf80-2032de2966f3",
      photo: "vanilla-shake",
      name: "Vanilla Shake (20 oz cup)",
      desc: "20oz. Classic.",
    },
    {
      id: "coca-cola-20-oz-cup",
      otterId: "85984a1b-6a80-4038-acb0-7243d4739566",
      photo: "coca-cola",
      name: "Coca Cola (20 oz cup)",
      desc: "",
    },
    {
      id: "diet-coke-20-oz-cup",
      otterId: "c5dbe882-3600-413a-aae7-bd22dd1ecb2c",
      photo: "diet-coke",
      name: "Diet Coke (20 oz cup)",
      desc: "",
    },
    {
      id: "coke-zero-20-oz-cup",
      otterId: "69307336-d6a0-4694-89b5-4c47b31d6b3a",
      photo: "diet-coke",
      name: "Coke Zero (20 oz cup)",
      desc: "",
    },
    {
      id: "sprite-20-oz-cup",
      otterId: "1d78e878-eae1-488f-a6a8-5829194c7282",
      photo: "sprite",
      name: "Sprite (20 oz cup)",
      desc: "",
    },
    {
      id: "orange-fanta-20-oz-cup",
      otterId: "1d9e0d63-4326-4ec5-8708-839c730171d0",
      photo: "orange-fanta",
      name: "Orange Fanta (20 oz cup)",
      desc: "",
    },
    {
      id: "hi-c-20-oz-cup",
      otterId: "b007e9bd-fd56-4d9f-a414-996a5f419bac",
      photo: "hi-c",
      name: "Hi-C (20 oz cup)",
      desc: "",
    },
    {
      id: "minute-maid-20-oz-cup",
      otterId: "bcb86e49-ab7e-49d6-a580-169207b548d3",
      photo: "minute-maid",
      name: "Minute Maid (20 oz cup)",
      desc: "",
    },
    {
      id: "mexican-sprite-500ml",
      otterId: "5cfc1be8-1861-4b8a-8acd-0a7d2cb1a6a5",
      photo: "mexican-sprite",
      name: "Mexican Sprite 500ml",
      desc: "",
    },
    {
      id: "mexican-fanta-500ml",
      otterId: "bf389591-c2c2-4d35-8ae0-66544c8f2fb2",
      photo: "mexican-fanta",
      name: "Mexican Fanta 500ml",
      desc: "",
    },
    {
      id: "mexican-coke-500ml",
      otterId: "22dd949c-bf73-434a-b93b-96a472f7f59d",
      photo: "mexican-coke",
      name: "Mexican Coke 500ml",
      desc: "",
    },
    {
      id: "bottle-of-water",
      otterId: "59a1a9fe-283b-46ec-92a1-6af650139cf2",
      photo: "water-bottle",
      name: "Bottle of Water",
      desc: "",
    },
  ],
};

/** The menu, each row carrying Otter's price. */
export const menu = Object.fromEntries(
  Object.entries(rows).map(([key, items]) => [
    key,
    items.map((item) => ({ ...item, price: priceOf("items", item.id) })),
  ]),
) as Record<MenuCategoryKey, MenuItem[]>;

/** Every item, flat — for lookups and the sitemap-style sweeps. */
export const allItems: MenuItem[] = Object.values(menu).flat();

export function itemById(id: string): MenuItem | undefined {
  return allItems.find((i) => i.id === id);
}

/**
 * True for a row that belongs on the food menu — false for merch wearing an
 * Otter item id (`isMerch`), such as the Ball-Cap under Secret Menu. Every
 * surface that lists "the whole menu" — the phone/desktop browser, the Menu
 * structured data, the sitemap's image list, `/llms.txt` — reads `foodMenu`
 * rather than `menu` so that row is excluded by a rule instead of by deleting
 * its data, which would also drop its price and Otter id from the one place
 * that reconciles them against the storefront.
 */
export function isFoodItem(item: MenuItem): boolean {
  return !item.isMerch;
}

/** `menu`, with every `isMerch` row filtered out of each category. */
export const foodMenu: Record<MenuCategoryKey, MenuItem[]> = Object.fromEntries(
  (Object.keys(menu) as MenuCategoryKey[]).map((key) => [key, menu[key].filter(isFoodItem)]),
) as Record<MenuCategoryKey, MenuItem[]>;

/**
 * Otter cannot accept preselected modifiers through a link, so instead of
 * making people choose toppings twice we name the exact checkboxes that appear
 * on the Otter item screen. `taps` are those checkbox labels verbatim.
 */
export const ways = [
  {
    id: "chris",
    name: "Chris’s Way",
    summary: "Lettuce, tomato, sauce, raw onion",
    taps: ["Add Lettuce", "Add Tomato", "Add Sauce", "Add Raw Onion"],
  },
  {
    id: "eddy",
    name: "Eddy’s Way",
    summary: "Sauce, grilled onion",
    taps: ["Add Sauce", "Add Grilled Onion"],
  },
] as const;

export type Way = (typeof ways)[number];
export type WayId = Way["id"];

/** Free topping modifiers, as Otter lists them. */
export const toppings = [
  { id: "cne-sauce", name: "CNE Sauce" },
  { id: "lettuce", name: "Lettuce" },
  { id: "tomato", name: "Tomato" },
  { id: "raw-onions", name: "Raw Onions" },
  { id: "grilled-onions", name: "Grilled Onions" },
  { id: "pickles", name: "Pickles" },
] as const;

/** Paid modifiers, with the prices Otter charges. */
export const extras = [
  { id: "extra-cheese", name: "Extra Cheese", price: priceOf("extras", "extra-cheese") },
  { id: "halal", name: "Make it Halal", price: priceOf("extras", "halal") },
] as const;

/** One extra's price, for the sentences that quote it. */
export function extraPrice(id: (typeof extras)[number]["id"]): number {
  return priceOf("extras", id);
}

/**
 * The two prices the site quotes outside the menu itself — in the hero, in
 * search snippets, on the order page.
 *
 * They are derived here rather than typed into copy because they had already
 * drifted apart once: the hero said sliders start at $7.49 while the menu's
 * meta description promised $6.49, so the snippet undercut the landing page by
 * a dollar at the moment of arrival.
 *
 * "The slider" means the signature two-patty slider, which is what someone
 * picturing a Chris N Eddy's slider is picturing. The single-patty is a
 * smaller thing wearing a similar name, and quoting it as the entry price
 * misdescribes what arrives in the bag.
 */
const signatureSlider = menu.sliders.find((i) => i.id === "chris-n-eddy-s-slider");

/** The signature slider's price. Every "sliders from" figure on the site. */
export const SLIDER_PRICE = signatureSlider ? signatureSlider.price : 8.49;

/** The cheapest slider-and-fries combo. */
export const COMBO_FROM_PRICE = Math.min(...menu.combos.map((i) => i.price));

/**
 * The items that get a page of their own under /menu/.
 *
 * Not every item: 31 near-identical pages would be thin content competing with
 * each other and with /menu/ itself. These are the ones people search by name —
 * the signature three, plus the three that carry the "how much food is it"
 * questions we actually get asked.
 *
 * `id` is already a URL-safe slug, so it doubles as the route segment.
 */
const featuredItemIds = [
  "chris-n-eddy-s-slider",
  "2-sliders-and-fries",
  "the-quad",
  "triple-patty-slider",
  "loaded-fries",
  "the-family-box",
] as const;

export const featuredItems: MenuItem[] = featuredItemIds
  .map((id) => allItems.find((i) => i.id === id))
  .filter((i): i is MenuItem => Boolean(i));

/**
 * The item each menu section opens with, as a wide card with its description
 * (issue #206). Combos is the first section and its lead, 2 Sliders and
 * Fries, is the big card the whole menu opens with (issue #227); Sliders
 * opens with the signature slider, shown in the in-hand photo.
 *
 * The combo, the slider and The Quad are the home page's own featured items;
 * the shake is the drinks section's one craving item.
 */
export const SECTION_LEADS: Partial<Record<MenuCategoryKey, string>> = {
  combos: "2-sliders-and-fries",
  sliders: "chris-n-eddy-s-slider",
  fries: "loaded-fries",
  secret: "the-quad",
  drinks: "strawberry-shake-20-oz-cup",
};

/**
 * Drinks worth a photo on a phone. Everything else under Drinks — cans,
 * bottles, water — reads as a name-and-price list there.
 */
export function drinkGetsPhoto(item: MenuItem): boolean {
  return item.id.includes("shake");
}

/** The item's photo for the Way picked, falling back to its default. */
export function photoFor(item: MenuItem, way?: WayId): string | undefined {
  return (way && item.wayPhotos?.[way]) || item.photo;
}

/** Every photo of the item, default first: for the sitemap and structured data. */
export function allPhotosFor(item: MenuItem): string[] {
  return Array.from(
    new Set([item.photo, ...Object.values(item.wayPhotos ?? {})].filter((p): p is string => !!p)),
  );
}

/**
 * Patties and cheese slices per item, drawn as the dot count on its menu
 * card (issue #210): red dots for patties, yellow for cheese, after the dot
 * column on the Van Nuys spec-sheet wall. Read off each item's own
 * description. Combos and boxes hold several sliders, so they have none.
 */
export const SLIDER_STACKS: Readonly<Record<string, readonly [patties: number, cheese: number]>> = {
  "chris-n-eddy-s-slider": [2, 2],
  "single-patty-slider": [1, 1],
  "triple-patty-slider": [3, 3],
  "grilled-cheese": [0, 2],
  "the-quad": [4, 4],
  "the-reverse-bun": [2, 2],
};
