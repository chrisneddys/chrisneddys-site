import { describe, expect, it } from "vitest";
import { clickLocation, normaliseLocation, otterStoreId } from "@/lib/clickLocation";
import { itemOrderUrl, orderUrl, withUtm } from "@/lib/otter";
import { locations } from "@/data/locations";
import { deliveryFor } from "@/data/delivery";

const vanNuys = locations.find((l) => l.id === "vannuys")!;
const hollywood = locations.find((l) => l.id === "hollywood")!;
const glendale = locations.find((l) => l.id === "glendale")!;

describe("clickLocation", () => {
  it("reads the store from an Otter storefront link, whatever the button declares", () => {
    expect(clickLocation(orderUrl("hero"))).toBe("hollywood");
    expect(clickLocation(withUtm(vanNuys.orderUrl!, "header"), "hollywood")).toBe("van-nuys");
    expect(clickLocation(withUtm(glendale.orderUrl!, "dock"), "hollywood")).toBe("glendale");
  });

  it("reads the store from an Otter item link", () => {
    expect(clickLocation(itemOrderUrl({ name: "Slider", otterId: "abc" }, "menu-item"))).toBe(
      "hollywood",
    );
  });

  it("reads the store from a store's own phone number", () => {
    expect(clickLocation(`tel:${vanNuys.phoneTel}`)).toBe("van-nuys");
    expect(clickLocation(`tel:${hollywood.phoneTel}`)).toBe("hollywood");
  });

  it("falls back to the declared store for links that don't name one", () => {
    expect(clickLocation("https://www.google.com/maps/dir/?api=1&destination=x", "van-nuys")).toBe(
      "van-nuys",
    );
    expect(clickLocation("https://www.doordash.com/store/x/")).toBeUndefined();
  });

  it("reads the store from a delivery listing, whatever the button declares", () => {
    const [vanNuysApp] = deliveryFor("vannuys");
    expect(clickLocation(vanNuysApp!.url, "hollywood")).toBe("van-nuys");
    expect(clickLocation(`${vanNuysApp!.url}?utm_source=site`, "hollywood")).toBe("van-nuys");
    const [hollywoodApp] = deliveryFor("hollywood");
    expect(clickLocation(hollywoodApp!.url, "van-nuys")).toBe("hollywood");
  });

  it("spells a declared store id as its URL slug, so one store is one row", () => {
    expect(clickLocation("https://maps.apple.com/?daddr=x", "vannuys")).toBe("van-nuys");
    expect(normaliseLocation("vannuys")).toBe("van-nuys");
    expect(normaliseLocation("glendale")).toBe("glendale");
    expect(normaliseLocation(undefined)).toBeUndefined();
  });

  it("ignores URLs that aren't Otter storefronts", () => {
    expect(otterStoreId(new URL("https://order.tryotter.com/"))).toBeUndefined();
    expect(otterStoreId(new URL("https://example.com/s/a/b/c"))).toBeUndefined();
  });
});
