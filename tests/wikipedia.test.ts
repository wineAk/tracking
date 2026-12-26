import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import wikipediaList from "@/config/wikipedia-list";
import { fetchWikipedia, fetchWikipediaList } from "@/lib/wikipedia";

const found = (title: string, wikitext: string) =>
  new Response(
    JSON.stringify({ query: { pages: { "1": { pageid: 1, ns: 0, title, revisions: [{ "*": wikitext }] } } } }),
  );
const missing = () => new Response(JSON.stringify({ query: { pages: { "-1": {} } } }));

// 実際の Wikipedia には接続しない
const fetchMock = vi.fn<(url: string) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

async function run<T>(promise: Promise<T>) {
  await vi.runAllTimersAsync();
  return promise;
}

describe("fetchWikipedia", () => {
  it("日本語版の記事を返す", async () => {
    fetchMock.mockResolvedValueOnce(found("ギット", "'''Git'''は[[バージョン管理システム]]"));

    const item = await run(fetchWikipedia("Git"));

    expect(item).toMatchObject({
      found: true,
      name: "Git",
      lang: "ja",
      title: "ギット",
      summary: "Gitはバージョン管理システム",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain("https://ja.wikipedia.org/w/api.php?");
  });

  it("140文字を超える本文は要約を切り詰める", async () => {
    fetchMock.mockResolvedValueOnce(found("長い記事", "あ".repeat(141)));

    const item = await run(fetchWikipedia("Long"));

    expect(item.summary).toBe(`${"あ".repeat(140)}...`);
    expect(item.text).toHaveLength(141);
  });

  it("日本語版に無ければ英語版を使う", async () => {
    fetchMock.mockResolvedValueOnce(missing()).mockResolvedValueOnce(found("Vite", "Vite is a build tool."));

    const item = await run(fetchWikipedia("Vite"));

    expect(item).toMatchObject({ found: true, lang: "en", title: "Vite" });
    expect(fetchMock.mock.calls[1][0]).toContain("https://en.wikipedia.org/");
  });

  it("どちらにも無ければ found: false を返す", async () => {
    fetchMock.mockImplementation(async () => missing());

    const item = await run(fetchWikipedia("Nothing"));

    expect(item).toMatchObject({ found: false, lang: "-", title: "Nothing", summary: "" });
  });

  it("レート制限 (429) は再試行する", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockResolvedValueOnce(found("Git", "Git."));

    const item = await run(fetchWikipedia("Git"));

    expect(item.found).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("5xx が続く場合は初回と再試行4回で打ち切る", async () => {
    fetchMock.mockImplementation(async () => new Response("error", { status: 503 }));

    const item = await run(fetchWikipedia("Git"));

    expect(item.found).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("4xx は再試行しない", async () => {
    fetchMock.mockImplementation(async () => new Response("bad", { status: 400 }));

    const item = await run(fetchWikipedia("Git"));

    expect(item.found).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("fetchWikipediaList", () => {
  it("設定した順に全件を返す", async () => {
    fetchMock.mockImplementation(async () => found("title", "body"));

    const items = await run(fetchWikipediaList());

    expect(items.map((item) => item.name)).toEqual(wikipediaList());
  });
});
