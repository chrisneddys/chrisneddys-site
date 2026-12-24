#!/usr/bin/env node
/**
 * Writes the prices in src/data/menu.ts from the live Otter menus of all three stores.
 *
 *   node scripts/sync-menu-prices.mjs                 write new prices
 *   node scripts/sync-menu-prices.mjs --check         report only
 *   node scripts/sync-menu-prices.mjs --allow-jumps   also take a price more
 *                                                     than 3x off the old one
 *
 * It asks Otter the same question its own ordering page asks. If any store's
 * menu can't be read, nothing is written. Exits 1 when a price was held for a
 * person; every other new price is still written first, so the workflow
 * publishes those and then fails to get attention.
 *
 * Needs Node 22.18+ (it runs src/lib/otterPrices.ts directly) and no install.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { nextPrices } from "../src/lib/otterPrices.ts";

const MENU = new URL("../src/data/menu.ts", import.meta.url);
const checkOnly = process.argv.includes("--check");
const allowJumps = process.argv.includes("--allow-jumps");

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const menuSrc = read("src/data/menu.ts");

/** Hollywood first, then every store with its own ordering link, named by its street address. */
const stores = [
  { store: "Hollywood", id: read("src/lib/otter.ts").match(/storeId:\s*"([0-9a-f-]{36})"/)?.[1] },
  ...[
    ...read("src/data/locations.ts").matchAll(
      /orderUrl:\s*"https:[^"]*?\/([^/"]+)\/([0-9a-f-]{36})/g,
    ),
  ].map(([, address, id]) => ({ store: decodeURIComponent(address).split(",")[0], id })),
];

/** Up to and including `price: `, then the number. */
const ITEM =
  /(\bid:\s*"([^"]+)",\s*otterId:\s*"([0-9a-f-]{36})",[\s\S]*?\bname:\s*"((?:[^"\\]|\\.)*)"[\s\S]*?\bprice:\s*)([\d.]+)/g;
const EXTRA = /(\{ name: "([^"]+)", price: )([\d.]+)/g;
const UPDATED = /(MENU_UPDATED = ")([\d-]+)/;
/** What Otter calls each extra. */
const EXTRA_NAMES = { "Extra Cheese": "Add Extra Cheese", "Make it Halal": "Make it Halal" };

/** The price list as the file states it, and how to find each row in Otter. */
function parse(src) {
  const old = { updated: src.match(UPDATED)[2], items: {}, extras: {} };
  const rows = [];
  for (const [, , id, otterId, name, price] of src.matchAll(ITEM)) {
    old.items[id] = Number(price);
    rows.push({ group: "items", id, otterId, name: name.replace(/\\"/g, '"') });
  }
  for (const [, , name, price] of src.matchAll(EXTRA)) {
    old.extras[name] = Number(price);
    rows.push({ group: "extras", id: name, name: EXTRA_NAMES[name] ?? name });
  }
  return { old, rows };
}

const { old, rows } = parse(menuSrc);
if (rows.length !== menuSrc.match(/\bprice: [\d.]+/g).length) {
  throw new Error("menu.ts has a price this script can't read. Fix its patterns before syncing.");
}

const QUERY = `query GetEaterMenuByStoreV2($input: EaterMenuByStoreInputV2!) {
  eaterMenuByStoreV2(input: $input) {
    ... on GetEaterMenuDataSuccessV2 { menuData { ... on EaterMenusV2 {
      items(first: 6000) { ... on EaterCustomerItemConnectionV2 { edges { ... on EaterCustomerItemEdgeV2 {
        node {
          id
          name
          priceData {
            price { units nanos }
            priceOverrides {
              value { units nanos }
              rules { __typename ... on FulfillmentModeRule { fulfillmentMode } }
            }
          }
        }
      } } } }
    } } }
  }
}`;

async function storeMenu(storeId, attempt = 1) {
  try {
    const res = await fetch(
      "https://order.tryotter.com/api/graphql?operation=GetEaterMenuByStoreV2",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          operationName: "GetEaterMenuByStoreV2",
          variables: { input: { storeId, externalServiceSlug: "d2c-eater-website" } },
          query: QUERY,
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );
    const body = await res.json();
    const edges = body.data?.eaterMenuByStoreV2?.menuData?.items?.edges;
    if (!edges?.length) {
      throw new Error(
        `HTTP ${res.status}, no menu: ${JSON.stringify(body.errors ?? "").slice(0, 300)}`,
      );
    }
    return edges.map((e) => e.node);
  } catch (err) {
    if (attempt >= 3) throw new Error(`Otter store ${storeId}: ${err.message}`, { cause: err });
    await new Promise((r) => setTimeout(r, attempt * 5_000));
    return storeMenu(storeId, attempt + 1);
  }
}

if (stores.length < 3 || !stores[0].id) {
  throw new Error("Could not find every store's Otter id in the sources.");
}

const menus = await Promise.all(
  stores.map(async ({ store, id }) => ({ store, items: await storeMenu(id) })),
);

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(
  new Date(),
);
const { prices, changes, held, missing, differs } = nextPrices(old, menus, rows, today, allowJumps);

for (const c of changes) console.log(`${c.name}: $${c.from.toFixed(2)} -> $${c.to.toFixed(2)}`);
if (changes.length === 0) console.log(`All ${rows.length} prices already match Otter.`);
for (const d of differs) console.log(`::warning::Stores charge different prices. ${d}`);
for (const m of missing) console.log(`::warning::Not on any store's Otter menu. ${m}`);
for (const h of held) console.log(`::error::Price not updated. ${h}`);

if (changes.length > 0 && !checkOnly) {
  const out = menuSrc
    .replace(ITEM, (_, before, id) => `${before}${prices.items[id]}`)
    .replace(EXTRA, (_, before, name) => `${before}${prices.extras[name]}`)
    .replace(UPDATED, `$1${prices.updated}`);
  if (JSON.stringify(parse(out).old) !== JSON.stringify(prices)) {
    throw new Error(
      "The rewritten menu.ts does not read back as Otter's prices. Nothing was saved.",
    );
  }
  writeFileSync(MENU, out);
}
process.exitCode = held.length > 0 ? 1 : 0;
