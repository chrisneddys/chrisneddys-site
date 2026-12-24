import { describe, expect, it } from "vitest";
import { nextPrices, pickupPrice, type OtterItem, type PriceRow } from "@/lib/otterPrices";

const item = (name: string, units: number, nanos = 0, id = name): OtterItem => ({
  id,
  name,
  priceData: { price: { units, nanos }, priceOverrides: [] },
});
const row: PriceRow = { group: "items", id: "slider", otterId: "h1", name: "Slider" };
const old = { updated: "2026-09-25", items: { slider: 8 }, extras: {} };
const at = (...prices: number[]) =>
  prices.map((p, i) => ({ store: `S${i}`, items: [item("Slider", p, 0, i ? `x${i}` : "h1")] }));

describe("pickupPrice", () => {
  it("adds Otter's whole dollars and billionths without float dust", () => {
    expect(pickupPrice(item("a", 12, 490_000_000))).toBe(12.49);
    expect(pickupPrice(item("a", 0, 750_000_000))).toBe(0.75);
  });

  it("takes the pickup price over the base one, and ignores a dine-in price", () => {
    const priced = item("a", 10);
    const only = (fulfillmentMode: string, units: number) => ({
      value: { units, nanos: 0 },
      rules: [{ __typename: "FulfillmentModeRule", fulfillmentMode }],
    });
    priced.priceData.priceOverrides = [only("DINE_IN_FULFILLMENT_MODE", 9)];
    expect(pickupPrice(priced)).toBe(10);
    priced.priceData.priceOverrides.push(only("PICK_UP_FULFILLMENT_MODE", 11));
    expect(pickupPrice(priced)).toBe(11);
  });
});

describe("nextPrices", () => {
  it("takes a new price and dates it", () => {
    const r = nextPrices(old, at(9, 9, 9), [row], "2026-12-24");
    expect(r.prices).toEqual({ updated: "2026-12-24", items: { slider: 9 }, extras: {} });
    expect(r.changes).toEqual([{ name: "Slider", from: 8, to: 9 }]);
  });

  it("leaves the date alone when nothing changed", () => {
    const r = nextPrices(old, at(8, 8, 8), [row], "2026-12-24");
    expect(r.prices).toEqual(old);
    expect(r.changes).toEqual([]);
  });

  it("takes the price most stores charge, and says they differ", () => {
    const r = nextPrices(old, at(8, 9, 9), [row], "2026-12-24");
    expect(r.prices.items.slider).toBe(9);
    expect(r.differs).toHaveLength(1);
    // No majority: the first store, Hollywood.
    expect(nextPrices(old, at(7, 8, 9), [row], "2026-12-24").prices.items.slider).toBe(7);
  });

  it("holds a free, absurd or wildly different price, unless told the jump is right", () => {
    for (const p of [0, 900, 25, 2]) {
      const r = nextPrices(old, at(p, p, p), [row], "2026-12-24");
      expect(r.prices, String(p)).toEqual(old);
      expect(r.held).toHaveLength(1);
    }
    expect(nextPrices(old, at(25), [row], "2026-12-24", true).prices.items.slider).toBe(25);
    expect(nextPrices(old, at(0), [row], "2026-12-24", true).prices.items.slider).toBe(8);
  });

  it("keeps the old price of an item Otter no longer lists", () => {
    const r = nextPrices(old, [{ store: "S0", items: [] }], [row], "2026-12-24");
    expect(r.prices).toEqual(old);
    expect(r.missing).toEqual(["Slider"]);
  });
});
