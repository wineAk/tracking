import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const scripts = [
  { cid: "c00102027", endpoint: "https://test.secure-link.jp/wt/tracking_v2.cgi" },
  { cid: "c03005618", endpoint: "https://test.secure-link.jp/wt/tracking_v2.cgi" },
  { cid: "c12579546", endpoint: "https://secure-link.jp/wt/tracking_v2.cgi" },
];

type Options = {
  href?: string;
  stored?: Record<string, unknown>;
  userAgent?: string;
  swt?: Record<string, unknown>;
  swt_data?: Record<string, unknown>;
};

// ブラウザ API を差し替えて実行する（通信は発生しない）
function execute(cid: string, options: Options = {}) {
  const source = readFileSync(new URL(`../public/${cid}/tracking.js`, import.meta.url), "utf8");
  const requests: { method: string; url: string; body: Record<string, unknown> }[] = [];
  const storage = new Map<string, string>();
  if (options.stored) storage.set("_wtdata", JSON.stringify(options.stored));

  class XMLHttpRequest {
    method = "";
    url = "";
    open(method: string, url: string) {
      this.method = method;
      this.url = url;
    }
    setRequestHeader() {}
    send(body: string) {
      requests.push({ method: this.method, url: this.url, body: JSON.parse(body) });
    }
  }

  const location = new URL(options.href ?? "https://example.com/page");
  const navigator = { userAgent: options.userAgent ?? "Mozilla/5.0" };

  runInNewContext(source, {
    URL,
    XMLHttpRequest,
    location,
    navigator,
    window: { navigator, XMLHttpRequest, swt: options.swt, swt_data: options.swt_data },
    document: { characterSet: "UTF-8", title: "Title", referrer: "https://ref.example/" },
    screen: { width: 1920, height: 1080, colorDepth: 24 },
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  });

  return { requests, stored: JSON.parse(storage.get("_wtdata") ?? "null") };
}

describe.each(scripts)("public/$cid/tracking.js", ({ cid, endpoint }) => {
  it("初回アクセスの情報を送信して保存する", () => {
    const { requests, stored } = execute(cid);

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ method: "POST", url: endpoint });
    expect(requests[0].body).toMatchObject({
      cid,
      uid: stored.uid,
      char: "utf-8",
      whc: "1920-1080-24",
      title: "Title",
      page: "https://example.com/page",
      ref: "https://ref.example/",
      num: 1,
      cvs: "",
      lpo: "",
      lc: "",
      ctime: 0,
    });
    expect(stored.count).toBe(1);
  });

  it("再訪時は uid を引き継ぎ、回数と前回時刻を送る", () => {
    const { requests } = execute(cid, { stored: { uid: "u1", count: 2, time: 5_000 } });

    expect(requests[0].body).toMatchObject({ uid: "u1", num: 3, ctime: 5 });
  });

  it("cvsg が w で始まれば回数を戻し、URL から除去する", () => {
    const { requests } = execute(cid, {
      href: "https://example.com/page?cvsg=w9&lpo=a&x=1",
      stored: { uid: "u1", count: 7 },
    });

    expect(requests[0].body).toMatchObject({ num: 1, cvs: "w9-1", page: "https://example.com/page?x=1" });
  });

  it("lpo と _ssklc を取り込み、_ssklc は URL から除去する", () => {
    const { requests } = execute(cid, { href: "https://example.com/page?lpo=abc&_ssklc=xyz#h" });

    expect(requests[0].body).toMatchObject({
      lpo: "abc",
      lc: "xyz",
      page: "https://example.com/page?lpo=abc#h",
    });
  });

  it("swt / swt_data の値を付加し、数値でない money は空にする", () => {
    const valid = execute(cid, { swt: { money: "1,000", page_key: "k" }, swt_data: { a: 1 } });
    const invalid = execute(cid, { swt: { money: "abc" } });

    expect(valid.requests[0].body).toMatchObject({ money: "1000", page_key: "k", data: { a: 1 } });
    expect(invalid.requests[0].body.money).toBe("");
  });

  it("User-Agent に http を含む場合は送信しない", () => {
    const { requests } = execute(cid, { userAgent: "Crawler (+http://example.com)" });

    expect(requests).toHaveLength(0);
  });
});
