import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { linkList } from "@/config/link-list";

const allLinks = () => {
  const { prod, test } = linkList();
  return [...prod, ...test];
};

describe("linkList", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_REPOSITORY_NAME", "tracking");
  });

  it("type が所属するグループと一致する", () => {
    const { prod, test } = linkList();

    expect(prod.every((link) => link.type === "prod")).toBe(true);
    expect(test.every((link) => link.type === "test")).toBe(true);
  });

  it("ページのパス (version + cl_code) が重複しない", () => {
    const paths = allLinks().map((link) => `${link.version}/${link.cl_code}`);

    expect(new Set(paths).size).toBe(paths.length);
  });

  // astro.config.ts の base と同じ既定値を使う
  it.each([undefined, ""])("VITE_REPOSITORY_NAME が %j なら tracking 配下を参照する", (value) => {
    vi.stubEnv("VITE_REPOSITORY_NAME", value);

    const local = allLinks().filter((link) => link.script.startsWith("/"));

    expect(local.length).toBeGreaterThan(0);
    expect(local.every((link) => link.script.startsWith("/tracking/"))).toBe(true);
  });

  it("ローカル配信のスクリプトが存在し、cid が cl_code と一致する", () => {
    const local = allLinks().filter((link) => link.script.startsWith("/"));
    expect(local.length).toBeGreaterThan(0);

    for (const link of local) {
      expect(link.script).toBe(`/tracking/${link.cl_code}/tracking.js?v=2.0.0`);

      const file = fileURLToPath(new URL(`../public/${link.cl_code}/tracking.js`, import.meta.url));
      expect(existsSync(file)).toBe(true);
      expect(readFileSync(file, "utf8")).toContain(`cid: '${link.cl_code}'`);
    }
  });
});
