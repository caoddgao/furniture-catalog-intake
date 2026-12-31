"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const C = require("./engine");
const { extract, server } = require("./server");
const feed = fs.readFileSync("samples/feed.csv", "utf8");
const read = () => C.csv(feed);
test("browser fixtures match the two supplier files", () => {
  const demo = JSON.parse(
    fs.readFileSync("demo.js", "utf8").trim().slice(13, -1),
  );
  assert.equal(demo.csv, feed.trim());
  assert.equal(demo.note, fs.readFileSync("samples/note.txt", "utf8").trim());
});
test("millimetres, decimal commas and quoted names", () => {
  const [r] = C.csv(feed.replace("Vale dining table", '"Vale, oak"'));
  assert.equal(r.data.width, "180");
  assert.equal(r.data.price, "649.00");
  assert.equal(r.data.name, "Vale, oak");
});
test("reject invalid CSV instead of importing a partial batch", () => {
  for (const s of [
    "bad",
    feed + "\na,b",
    feed.replace("1800", "5m"),
    feed.replace("Vale", '"Vale'),
  ])
    assert.throws(() => C.csv(s));
});
test("two blocked rows, including one with two issues", () => {
  const b = read();
  assert.deepEqual(
    b.map((r) => C.check(r, b).length),
    [0, 2, 0, 1, 0, 0],
  );
  assert.throws(() => C.review(b[1], b, b[1].data, true), /Missing height/);
});
test("unapproved rows cannot sync. Corrections require a reason and trigger revalidation", () => {
  const b = read(),
    r = b[1],
    s = new Map();
  assert.equal(C.sync(b, s).skipped, 6);
  const fixed = { ...r.data, height: "81", price: "159" };
  assert.throws(() => C.review(r, b, fixed, true), /reason/);
  C.review(r, b, fixed, true, "Fixture");
  assert.equal(r.history[0].before.height, "");
  assert.equal(C.check(b[3], b).length, 0);
  assert.equal(C.sync(b, s).created, 1);
  assert.equal(C.sync(b, s).unchanged, 1);
  assert.equal(s.get("DE/CH-220").body.dimensions.length, "52");
  C.review(r, b, { ...fixed, name: "Reed chair" }, true, "Rename");
  assert.equal(C.sync(b, s).updated, 1);
  assert.equal(s.size, 1);
});
test("late duplicate revokes approval and blocks sync", () => {
  const b = read(),
    r = b[0];
  C.review(r, b, r.data, true);
  b.push(read()[0]);
  C.invalidate(b);
  assert.equal(r.approved, false);
  assert.equal(C.sync(b, new Map()).created, 0);
});
test("invalid prices, market, dimension and markup fail closed", () => {
  for (const change of [
    { price: "-5" },
    { price: "1e2" },
    { market: "ES" },
    { depth: "0" },
    { name: "<script>" },
  ]) {
    const r = read()[0];
    assert.throws(() =>
      C.review(r, [r], { ...r.data, ...change }, true, "Test"),
    );
  }
});
test("model adapter checks schema and cannot grant approval", async () => {
  const stub = (data) => async () => ({
    ok: true,
    json: async () => ({ message: { content: JSON.stringify(data) } }),
  });
  const data = read()[0].data;
  assert.deepEqual((await extract("note", stub(data))).data, data);
  await assert.rejects(extract("note", stub({ ...data, approved: true })));
  await assert.rejects(extract("note", stub({})));
});
test("local HTTP server serves UI and denies other files and cross-origin posts", async () => {
  await new Promise((resolve) => server.listen(8787, "127.0.0.1", resolve));
  try {
    const url = "http://127.0.0.1:8787";
    for (const path of ["/", "/app.js", "/engine.js", "/style.css", "/demo.js"])
      assert.equal((await fetch(url + path)).status, 200);
    assert.equal((await fetch(url + "/server.js")).status, 403);
    assert.equal(
      (await fetch(url + "/extract", { method: "POST", body: "note" })).status,
      403,
    );
  } finally {
    server.close();
  }
});
