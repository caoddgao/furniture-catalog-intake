"use strict";
const Catalog = (() => {
  const keys = ["sku", "name", "price", "width", "depth", "height", "market"];
  const header = "article,title,eur,width_mm,depth_mm,height_mm,market";
  const fields = (values) =>
    Object.fromEntries(keys.map((k, i) => [k, values[i]]));
  const canonical = (input) =>
    fields(keys.map((k) => String(input[k] ?? "").trim()));
  function row(input, source, raw) {
    const data = canonical(input);
    data.sku = data.sku.toUpperCase();
    data.market = data.market.toUpperCase();
    data.price = data.price.replace(",", ".");
    return {
      data,
      source,
      raw,
      original: { ...data },
      approved: false,
      history: [],
    };
  }
  function csv(text) {
    const [first, ...lines] = text.trim().split(/\r?\n/);
    if (first !== header || !lines.length)
      throw Error("Expected the sample CSV header and at least one product.");
    return lines.map((line, i) => {
      // Sticky matching prevents skipping malformed cells, even after a valid prefix.
      const cell = /(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y;
      const values = keys.map((_, j) => {
        const match = cell.exec(line);
        if (!match || match[3] !== (j === 6 ? "" : ","))
          throw Error("Malformed CSV at line " + (i + 2));
        return (match[1] ?? match[2]).replace(/""/g, '"').trim();
      });
      for (let j = 3; j <= 5; j++) {
        const mm = values[j];
        if (mm && !/^\d{1,6}$/.test(mm))
          throw Error("Expected whole millimetres at line " + (i + 2));
        if (mm) values[j] = String(Number(mm) / 10);
      }
      return row(fields(values), "CSV · line " + (i + 2), line);
    });
  }
  function issues(data, batch, current) {
    const errors = [];
    if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(data.sku)) errors.push("Check SKU");
    if (!data.name || data.name.length > 120 || /[<>]/.test(data.name))
      errors.push("Check product name");
    if (!["NL", "BE", "DE"].includes(data.market))
      errors.push("Use NL, BE or DE");
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(data.price) || +data.price <= 0)
      errors.push("Check EUR price");
    for (const k of ["width", "depth", "height"]) {
      if (!/^\d{1,4}(\.\d)?$/.test(data[k]) || +data[k] <= 0 || +data[k] > 1000)
        errors.push(!data[k] ? "Missing " + k : "Check " + k + " in cm");
    }
    for (const other of batch) {
      if (other === current || other.data.sku !== data.sku) continue;
      if (other.data.market === data.market)
        errors.push("Duplicate SKU in " + data.market);
      else if (+other.data.price !== +data.price)
        errors.push(
          "Price differs in " +
            other.data.market +
            " (€" +
            other.data.price +
            ")",
        );
      if (
        ["width", "depth", "height"].some(
          (k) => data[k] && other.data[k] && +data[k] !== +other.data[k],
        )
      )
        errors.push("Dimensions disagree for " + data.sku);
    }
    return [...new Set(errors)];
  }
  const check = (r, batch) => issues(r.data, batch, r);
  function review(r, batch, input, approve, reason = "") {
    const next = row(input).data;
    const changes = keys.filter((k) => r.data[k] !== next[k]);
    if (changes.length && !reason.trim())
      throw Error("Add a reason for the correction.");
    const errors = issues(next, batch, r);
    if (approve && errors.length) throw Error(errors.join(" · "));
    r.history.push({
      at: new Date().toISOString(),
      action: approve ? "approved" : "saved",
      reason,
      before: r.data,
      after: next,
    });
    r.data = next;
    r.approved = approve;
    invalidate(batch);
  }
  function invalidate(batch) {
    for (const item of batch)
      if (item.approved && check(item, batch).length) {
        item.approved = false;
        item.history.push({
          at: new Date().toISOString(),
          action: "approval revoked by conflict",
        });
      }
  }
  function sync(batch, store) {
    const counts = { created: 0, updated: 0, unchanged: 0, skipped: 0 };
    for (const r of batch) {
      if (!r.approved || check(r, batch).length) {
        counts.skipped++;
        continue;
      }
      const { sku, name, price, width, depth, height, market } = r.data;
      const key = market + "/" + sku;
      const payload = {
        sku,
        name,
        type: "simple",
        status: "draft",
        regular_price: Number(price).toFixed(2),
        dimensions: { length: depth, width, height },
      };
      const previous = store.get(key);
      const action = !previous
        ? "created"
        : JSON.stringify(previous.body) === JSON.stringify(payload)
          ? "unchanged"
          : "updated";
      counts[action]++;
      store.set(key, { market, body: payload });
    }
    return counts;
  }
  return { keys, fields, row, csv, check, review, invalidate, sync };
})();
if (typeof module !== "undefined") module.exports = Catalog;
