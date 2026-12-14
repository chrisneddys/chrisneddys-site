import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { metadata as orderMetadata } from "./order/page";
import { metadata as thanksMetadata } from "./thanks/page";

/**
 * Both pages are noindex. The layout sets `canonical: "/"` for the home page,
 * and without an override every page below it inherits that, so a noindex page
 * would also tell Google "the home page is the real version of me" (issue #325).
 */
describe("noindex shop pages", () => {
  it.each([
    ["/shop/order/", orderMetadata],
    ["/shop/thanks/", thanksMetadata],
  ])("%s drops the inherited canonical", (_path, metadata) => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toEqual({ canonical: null });
  });
});
