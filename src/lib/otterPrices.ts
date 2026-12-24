/**
 * Turns Otter's live menus into the site's price list.
 *
 * Pure, so it can be tested without the network. `scripts/sync-menu-prices.mjs`
 * does the fetching and the writing, and runs this file as it is under Node,
 * so it can import nothing through the `@/` alias.
 */

type Money = { units?: number | string | null; nanos?: number | null };

type PriceRule = { __typename: string; fulfillmentMode?: string };

export type OtterItem = {
  id: string;
  name: string;
  priceData: {
    price: Money | null;
    priceOverrides?: { value: Money; rules: PriceRule[] }[] | null;
  };
};

export type StoreMenu = { store: string; items: OtterItem[] };

export type PriceList = {
  /** The date a price last changed, YYYY-MM-DD. */
  updated: string;
  items: Record<string, number>;
  extras: Record<string, number>;
};

/** What the site calls the item, and how to find it in Otter. */
export type PriceRow = { group: "items" | "extras"; id: string; otterId?: string; name: string };

type PriceChange = { name: string; from: number; to: number };

/** A price outside this range, or this many times the old one, needs a person. */
const MAX_PRICE = 500;
const MAX_JUMP = 3;

const dollars = (money: Money): number =>
  Math.round((Number(money.units ?? 0) + (money.nanos ?? 0) / 1e9) * 100) / 100;

/** What a pickup order is charged: Otter's pickup price if it set one, else the item's price. */
export function pickupPrice(item: OtterItem): number | null {
  const pickup = item.priceData.priceOverrides?.find(
    (o) =>
      o.rules.length > 0 &&
      o.rules.every(
        (r) =>
          r.__typename === "FulfillmentModeRule" &&
          r.fulfillmentMode === "PICK_UP_FULFILLMENT_MODE",
      ),
  );
  const money = pickup?.value ?? item.priceData.price;
  return money ? dollars(money) : null;
}

/** Each store has its own ids for the same item, so the name finds it there. */
function find(menu: StoreMenu, row: PriceRow): OtterItem | undefined {
  const name = row.name.trim().toLowerCase();
  return (
    menu.items.find((i) => i.id === row.otterId) ??
    menu.items.find((i) => i.name.trim().toLowerCase() === name)
  );
}

/**
 * The new price list, what changed, and what a person should look at.
 *
 * `menus` lists Hollywood first. The site shows one price for all stores, so
 * where they differ it takes the price most stores charge, then Hollywood's.
 * `held` and `missing` items keep the price they had.
 */
export function nextPrices(
  old: PriceList,
  menus: StoreMenu[],
  rows: PriceRow[],
  today: string,
  allowJumps = false,
): {
  prices: PriceList;
  changes: PriceChange[];
  held: string[];
  missing: string[];
  differs: string[];
} {
  const next: PriceList = { updated: old.updated, items: {}, extras: {} };
  const changes: PriceChange[] = [];
  const held: string[] = [];
  const missing: string[] = [];
  const differs: string[] = [];

  for (const row of rows) {
    const from = old[row.group][row.id];
    if (from !== undefined) next[row.group][row.id] = from;

    const seen: { store: string; price: number }[] = [];
    for (const menu of menus) {
      const item = find(menu, row);
      const price = item ? pickupPrice(item) : null;
      if (price !== null) seen.push({ store: menu.store, price });
    }
    if (seen.length === 0) {
      missing.push(row.name);
      continue;
    }

    const votes = (price: number) => seen.filter((s) => s.price === price).length;
    const to = seen.reduce(
      (best, s) => (votes(s.price) > votes(best) ? s.price : best),
      seen[0]!.price,
    );
    if (votes(to) < seen.length) {
      differs.push(
        `${row.name}: ${seen.map((s) => `${s.store} $${s.price.toFixed(2)}`).join(", ")}`,
      );
    }

    if (!(to > 0 && to <= MAX_PRICE)) {
      held.push(`${row.name}: Otter says $${to.toFixed(2)}`);
      continue;
    }
    if (from !== undefined && from !== to) {
      if (!allowJumps && (to > from * MAX_JUMP || to < from / MAX_JUMP)) {
        held.push(`${row.name}: Otter says $${to.toFixed(2)}, the site says $${from.toFixed(2)}`);
        continue;
      }
      changes.push({ name: row.name, from, to });
    } else if (from === undefined) {
      changes.push({ name: row.name, from: 0, to });
    }
    next[row.group][row.id] = to;
  }

  if (changes.length > 0) next.updated = today;
  return { prices: next, changes, held, missing, differs };
}
