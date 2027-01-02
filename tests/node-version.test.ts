import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// Astro が要求する最低メジャーバージョン（例: ">=22.12.0" -> 22）
const required = Number(JSON.parse(read("node_modules/astro/package.json")).engines.node.match(/\d+/)[0]);

describe("Node.js のバージョン指定", () => {
  const docker = Number(read("Dockerfile").match(/^FROM node:(\d+)/m)?.[1]);
  const ci = Number(read(".github/workflows/deploy.yaml").match(/node-version:\s*(\d+)/)?.[1]);

  it("Dockerfile は Astro の要件を満たす", () => {
    expect(docker).toBeGreaterThanOrEqual(required);
  });

  it("Dockerfile と GitHub Actions が一致する", () => {
    expect(docker).toBe(ci);
  });
});
