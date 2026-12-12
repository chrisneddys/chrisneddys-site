import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { brand } from "@/data/brand";
import { locations } from "@/data/locations";
import { menu } from "@/data/menu";
import { itemOrderUrl, storeUrl } from "@/lib/otter";
import { orderTargetUrl } from "@/lib/orderChoice";

/**
 * Guards the links that send a customer to Otter to order.
 *
 * Every ORDER button on the site is built from a store's `orderUrl` in
 * `src/data/locations.ts` (Hollywood's also feeds the per-item links in
 * `src/lib/otter.ts`). These tests keep it that way: one place to change a
 * store's link, every link in a shape Otter serves, and no stray copy of an
 * old link hiding in a component. Whether Otter itself opens the page is
 * checked by `scripts/check-order-links.mjs`, which needs the network.
 */

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const STOREFRONT = new RegExp(`^https://order\\.tryotter\\.com/s/chris-n-eddys/[^/?#]+/${UUID}$`);

const withOrderUrl = locations.filter((loc) => loc.orderUrl);

describe("store order links", () => {
  it("every open store has one", () => {
    for (const loc of locations.filter((l) => l.isOpen)) {
      expect(loc.orderUrl, `${loc.id} has no orderUrl`).toBeTruthy();
    }
  });

  it("are well-formed Otter links over https", () => {
    for (const loc of withOrderUrl) {
      const url = new URL(loc.orderUrl!);
      expect(url.protocol, loc.id).toBe("https:");
      expect(url.hostname, loc.id).toBe("order.tryotter.com");
      expect(loc.orderUrl, `${loc.id} has whitespace`).not.toMatch(/\s/);
      const path = `${url.origin}${url.pathname}`;
      // Only the /s/ storefront form. Glendale's /brand/{id} link loaded but
      // never opened the menu on a phone (#323), so that form is refused.
      expect(STOREFRONT.test(path), `${loc.id}: ${path} is not an Otter storefront link`).toBe(
        true,
      );
    }
  });

  it("point each store at its own Otter store", () => {
    const paths = withOrderUrl.map((loc) => new URL(loc.orderUrl!).pathname);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("Hollywood's link, the brand link and the item-link base agree", () => {
    const hollywood = locations.find((l) => l.id === "hollywood")!;
    expect(hollywood.orderUrl).toBe(brand.orderUrl);
    expect(brand.orderUrl).toBe(storeUrl);
  });
});

describe("ORDER buttons", () => {
  it("go to the picked store's own link, with tracking appended", () => {
    for (const loc of withOrderUrl) {
      const href = orderTargetUrl(loc, "header");
      expect(href.startsWith(loc.orderUrl!), loc.id).toBe(true);
      // Appending must not break the query string the link already has.
      expect(href.split("?").length, loc.id).toBeLessThanOrEqual(2);
    }
  });

  it("open an exact item only at Hollywood, where the item ids come from", () => {
    const item = menu.sliders[0]!;
    for (const loc of withOrderUrl) {
      const href = orderTargetUrl(loc, "menu-item", item);
      if (loc.id === "hollywood") expect(href).toBe(itemOrderUrl(item, "menu-item"));
      else expect(href.startsWith(loc.orderUrl!), loc.id).toBe(true);
    }
  });

  it("item links all carry a real Otter item id", () => {
    const ids = Object.values(menu)
      .flat()
      .map((i) => i.otterId);
    for (const id of ids) expect(id).toMatch(new RegExp(`^${UUID}$`));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("no Otter link lives outside the store data", () => {
  // The only files allowed to spell out an Otter link. Anything else must use
  // a store's `orderUrl` (or the helpers in otter.ts / orderChoice.ts), so a
  // link Otter changes is fixed in one place and cannot linger in another.
  const allowed = new Set(["src/data/brand.ts", "src/data/locations.ts", "src/lib/otter.ts"]);

  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return walk(path);
      return /\.(tsx?|mjs|json)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
    });
  }

  it("has no hard-coded order.tryotter.com URL in components, pages or emails", () => {
    const stray = walk("src").filter(
      (file) =>
        !allowed.has(file) && /https?:\/\/order\.tryotter\.com\//.test(readFileSync(file, "utf8")),
    );
    expect(stray).toEqual([]);
  });
});
