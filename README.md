# Joinery · Furniture catalog intake

**[Open the interactive demo →](https://caoddgao.github.io/furniture-catalog-intake/)** · No download, installation or sign-in required.

**Furniture Catalog Automation — FDE Case Demo** | Supplier files → review queue → WooCommerce draft simulation

A chair arrives twice with different retail prices. One record has no height. Should either listing go live? Joinery shows the evidence, blocks both records and lets an operator resolve the discrepancy before a draft can leave the queue.

[Download the demo ZIP](https://github.com/caoddgao/furniture-catalog-intake/archive/refs/heads/main.zip) · [Field investigation & design decisions](CASE.md) · [Sample feed](samples/feed.csv)

Independent portfolio prototype with synthetic data. No client engagement, internal access, live store writes or measured business outcomes.

## Try it in two minutes

[Launch Joinery in your browser](https://caoddgao.github.io/furniture-catalog-intake/) or extract the ZIP and open **index.html** offline. The hosted demo uses a simulated note extraction and a mock store. Changes stay in your browser and clear on reload. Real model extraction is available locally.

1. **Inspect the exception.** Six rows load. Four are ready and two are blocked. The selected DE chair lacks a height and costs €149. The NL record for the same SKU says €159. Open the source and compare both rows. Try **Approve item** to see the gate.
2. **Resolve it.** For this exercise, assume a synthetic supplier correction confirms 810 mm height and €159 in both markets. On the DE row enter **81** for height and **159** for retail. Enter “Demo correction sheet A” as the reason and approve. The NL row becomes ready but still needs its own review.
3. **Import a note.** Choose **Import data → Example note · simulated → Append to batch**. This replays a fixed answer. Compare the chair to its source, inspect the canonical JSON and approve.
4. **Sync drafts** twice. Expect two creations and five skips, then two unchanged and five skips. **View mock store** shows the routed request bodies. Download the drafts or **Export review JSON** for the separate evidence trail.
5. **Challenge the workflow.** Append the original CSV again. Duplicate market/SKU pairs block the affected records and revoke previous approvals. Existing mock drafts remain visible. Reset to start over.

## Run actual model extraction locally

With Node.js 22+ and a running local Ollama instance containing **gpt-oss:20b**, run:

~~~sh
node server.js
~~~

Open http://127.0.0.1:8787 and select **Import data → Custom note · local Ollama**. Try [the sample](samples/note.txt) after a reset. Only this mode calls a model. The adapter sends the note to loopback, asks for [structured JSON](https://docs.ollama.com/capabilities/structured-outputs), rejects unexpected keys and passes the candidate through the same review gate. No fallback to simulated output on failure. Use a local model and synthetic notes only.

To change models, set CATALOG_MODEL before starting Node. The model must support the requested structured format and low reasoning setting. CATALOG_PORT overrides the local Ollama port (default 11434). Stop the server with Ctrl+C.

A local smoke run with gpt-oss:20b returned LC-712, Dune lounge chair, €329, width 74, depth 82, height 86 cm and BE. This is one example, not an accuracy estimate. Model answers may vary.

## Verify the implementation

Run from the repository root with port 8787 free. No package install is required.

~~~sh
node --test test.js
~~~

Tests cover fixture consistency, parsing, malformed inputs, validation, review history, conflict revocation, repeat sync, the model contract with a stub and local HTTP access. The suite does not load model weights.

| Component | Responsibility |
| --- | --- |
| engine.js | CSV adapter, canonical records, batch rules, review transitions and mock upserts |
| app.js / index.html / style.css | Interactive evidence, edits, decisions and downloads |
| demo.js / samples | Offline fixtures and equivalent source files |
| server.js | Optional loopback-only static server and Ollama adapter |

**Scope.** One session, up to 500 records, EUR, simple products and three example markets. Paste comma-separated rows with the sample header, quoted commas allowed, one physical line per product. Use whole millimetres in CSV and centimetres in the editor. Save changes before exporting. All review and store state lives in browser memory. See [the design notes](CASE.md) for what would have to change before a pilot.
