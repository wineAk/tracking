import { describe, expect, it, vi } from "vitest";
import { createMetaTitle } from "@/lib/createTitle";

describe("createMetaTitle", () => {
  it("サイト名が未設定なら既定値を使う", () => {
    vi.stubEnv("VITE_SITE_NAME", "");

    expect(createMetaTitle()).toBe("トラッキング");
  });

  it("subtitle と title を付加する", () => {
    vi.stubEnv("VITE_SITE_NAME", "Site");

    expect(createMetaTitle({ title: "v1" })).toBe("Site v1");
    expect(createMetaTitle({ subtitle: "Git" })).toBe("Git | Site");
    expect(createMetaTitle({ subtitle: "Git", title: "v1" })).toBe("Git | Site v1");
  });
});
