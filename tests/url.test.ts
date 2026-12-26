import { describe, expect, it, vi } from "vitest";
import { joinPath, siteHref } from "@/lib/url";

describe("siteHref", () => {
  it.each(["/tracking", "/tracking/"])("base が %s のとき配下のパスを組み立てる", (base) => {
    vi.stubEnv("BASE_URL", base);

    expect(siteHref()).toBe("/tracking/");
    expect(siteHref("/v1/abc/")).toBe("/tracking/v1/abc/");
    expect(siteHref("//favicon.ico")).toBe("/tracking/favicon.ico");
  });
});

describe("joinPath", () => {
  it("前後のスラッシュと空要素を除いて連結する", () => {
    expect(joinPath("/a/", "", "/", "b/c/")).toBe("a/b/c");
  });
});
