"use strict";
const $ = (id) => document.getElementById(id);
const escapeText = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const json = (x) => JSON.stringify(x, null, 2);
const store = new Map();
let batch, selected;
function reset() {
  batch = Catalog.csv(demo.csv);
  selected = batch[1];
  store.clear();
  $("filter").selectedIndex = 0;
  render();
}
function state(r) {
  return Catalog.check(r, batch).length
    ? "Blocked"
    : r.approved
      ? "Approved"
      : "Ready";
}
function icon(name) {
  const path = /chair/i.test(name)
    ? "M8 5h20v14H8z M8 19v13m20-13v13M8 23h20"
    : /cabinet/i.test(name)
      ? "M5 4h26v25H5z M18 4v25M14 15v4m8-4v4M8 29v4m20-4v4"
      : "M3 11h30v5H3z M6 16v14m24-14v14M6 22h24";
  return `<svg width="44" height="44" viewBox="0 0 36 36" fill="none" stroke="#675842" stroke-width="1.6" aria-hidden="true"><path d="${path}"/></svg>`;
}
let dirty = false;
$("detail").addEventListener("input", () => {
  dirty = true;
});
function allowNavigation() {
  return !dirty || confirm("Discard unsaved corrections?");
}
function render(message = "") {
  lastFilter = $("filter").selectedIndex;
  dirty = false;
  $("message").textContent = message;
  const states = batch.map(state);
  $("metrics").innerHTML = ["Products", "Blocked", "Ready", "Approved"]
    .map(
      (s, i) =>
        `<div><small>${s}</small><strong>${i ? states.filter((x) => x === s).length : batch.length}</strong></div>`,
    )
    .join("");
  const visible = batch.filter(
    (r, i) => !$("filter").selectedIndex || states[i] === $("filter").value,
  );
  if (!visible.includes(selected)) selected = visible[0];
  $("rows").replaceChildren();
  for (const item of visible) {
    const tr = $("rows").insertRow();
    const d = item.data,
      s = state(item);
    tr.className = item === selected ? "selected" : "";
    tr.innerHTML = `<td><button>${icon(d.name)}<span>${escapeText(d.name || "Untitled")}<em>${escapeText(d.sku)}</em></span></button></td>
      <td>${escapeText(d.market)}</td><td>€${escapeText(d.price)}</td><td><mark class="${s}">${s}</mark></td>`;
    tr.onclick = () => {
      if (!allowNavigation()) return;
      selected = item;
      render();
    };
  }
  if (!selected) {
    $("detail").textContent = "No products match this filter.";
    return;
  }
  const errors = Catalog.check(selected, batch);
  const labels = [
    "SKU",
    "Product name",
    "Retail (€)",
    "Width (cm)",
    "Depth (cm)",
    "Height (cm)",
    "Market",
  ];
  $("detail").innerHTML =
    `<div class="bar"><h2>Review item</h2><small>${escapeText(selected.source)}</small></div>
    <div class="notice ${state(selected)}">${escapeText(errors.join(" · ") || (selected.approved ? "Approved for draft sync" : "Rules passed. Verify against the source."))}</div>
    <details open><summary>Source evidence</summary><pre>${escapeText(selected.raw)}</pre></details>
    <div class="fields">${Catalog.keys.map((k, i) => `<label>${labels[i]}<input id="f-${k}" value="${escapeText(selected.data[k])}"></label>`).join("")}</div>
    <label>Correction reason<input id="reason" placeholder="Required for edits"></label>
    <div id="error" role="alert"></div>
    <div class="actions"><button id="save">Save for review</button><button class="primary" id="approve">Approve item ✓</button></div>
    <details><summary>Canonical JSON &amp; review history</summary><pre>${escapeText(json(selected))}</pre></details>`;
  function submit(approve) {
    try {
      Catalog.review(
        selected,
        batch,
        Catalog.fields(Catalog.keys.map((k) => $("f-" + k).value)),
        approve,
        $("reason").value,
      );
      render(
        approve
          ? "Approved. Sync to create a mock draft."
          : "Saved and rechecked the batch.",
      );
    } catch (e) {
      $("error").textContent = e.message;
    }
  }
  $("save").onclick = () => submit(false);
  $("approve").onclick = () => submit(true);
}
function download(name, data) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([json(data)], { type: "application/json" }),
  );
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function modal(title, html) {
  $("title").textContent = title;
  $("body").innerHTML = html;
  $("modal").showModal();
}
$("close").onclick = () => $("modal").close();
let lastFilter = 0;
$("filter").onchange = () => {
  if (!allowNavigation()) {
    $("filter").selectedIndex = lastFilter;
    return;
  }
  lastFilter = $("filter").selectedIndex;
  render();
};
$("audit").onclick = () =>
  download(
    "review",
    batch.map((r) => ({ ...r, issues: Catalog.check(r, batch) })),
  );
$("reset").onclick = () => {
  if (confirm("Discard this session and its draft store?")) reset();
};
$("sync").onclick = () => {
  if (dirty) {
    $("error").textContent = "Save or approve edits before syncing.";
    return;
  }
  const { created, updated, unchanged, skipped } = Catalog.sync(batch, store);
  render(
    `Mock sync · ${created} created · ${updated} updated · ${unchanged} unchanged · ${skipped} skipped`,
  );
};
$("view").onclick = () => {
  const data = Array.from(store.values());
  modal(
    "Mock WooCommerce",
    `<p>Last synced drafts · EUR / cm. Previous drafts remain until reset.</p>
    <button id="export">Download drafts ↓</button><pre>${escapeText(json(data))}</pre>`,
  );
  $("export").onclick = () => download("drafts", data);
};
$("add").onclick = () => {
  if (dirty) {
    $("error").textContent = "Save or approve edits before importing.";
    return;
  }
  modal(
    "Import supplier data",
    `<p><select id="mode" aria-label="Source type"><option>Supplier CSV</option><option>Example note · simulated</option><option>Custom note · local Ollama</option></select></p>
    <p id="hint"></p><textarea id="raw" aria-label="Supplier input" rows="8"></textarea>
    <p id="feedback" role="alert"></p><button class="primary" id="run">Append to batch</button>`,
  );
  const mode = $("mode"),
    raw = $("raw"),
    run = $("run"),
    feedback = $("feedback");
  if (location.protocol === "https:") mode.remove(2);
  mode.onchange = () => {
    raw.value = mode.selectedIndex ? demo.note : demo.csv;
    raw.readOnly = mode.selectedIndex === 1;
    $("hint").textContent = [
      "Paste CSV with this header. Change SKUs to avoid duplicate blocks.",
      "Fixed example response. No model runs in this mode.",
      "Requires node server.js and Ollama. Only this note is sent to the local model. Use synthetic data.",
    ][mode.selectedIndex];
    feedback.textContent = "";
  };
  mode.onchange();
  run.onclick = async () => {
    run.disabled = mode.disabled = raw.disabled = true;
    try {
      let items;
      const text = raw.value;
      if (!mode.selectedIndex) items = Catalog.csv(text);
      else if (mode.selectedIndex === 1)
        items = [
          Catalog.row(
            Catalog.fields([
              "LC-712",
              "Dune lounge chair",
              "329",
              "74",
              "82",
              "86",
              "BE",
            ]),
            "Simulated note",
            text,
          ),
        ];
      else {
        if (location.origin !== "http://127.0.0.1:8787")
          throw Error("Open http://127.0.0.1:8787 via node server.js first.");
        feedback.textContent = "Extracting with Ollama…";
        const response = await fetch("/extract", {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: text,
        });
        if (!response.ok) throw Error(await response.text());
        const result = await response.json();
        if (!run.isConnected || !$("modal").open) return;
        items = [Catalog.row(result.data, "Ollama · " + result.model, text)];
      }
      if (batch.length + items.length > 500)
        throw Error("Demo limit is 500 rows.");
      batch.push(...items);
      Catalog.invalidate(batch);
      selected = items[0];
      $("filter").selectedIndex = 0;
      $("modal").close();
      render(
        "Imported " +
          items.length +
          " item(s). Check the source before approval.",
      );
    } catch (e) {
      feedback.textContent = e.message;
    } finally {
      run.disabled = mode.disabled = raw.disabled = false;
    }
  };
};
reset();
