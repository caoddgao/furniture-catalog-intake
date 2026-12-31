# From supplier data to a reviewable draft

## 1 · Business discovery

The public [Old Inn Wonen vacancy](https://nl.indeed.com/viewjob?jk=eb58bcec974122d6) describes direct furniture imports, European online stores, a showroom and an internal platform called Olli. It identifies product information processing, automated imports, document recognition and early error detection as areas of interest.

This is desk research. Everything below about supplier files, operators, markets, rules and systems is a **design hypothesis**. WooCommerce is an illustrative target. There is no affiliation, interview evidence or connection to Olli.

Before a pilot, ask a catalog operator to trace one rejected item from receipt to publication. Ask purchasing who owns SKU identity and which document supersedes an earlier price. Ask the commerce team whether market prices include tax and whether each storefront uses the same dimensions and currency. Obtain permission for redacted examples before testing any real data.

## 2 · Assumed current workflow

Purchasing receives a spreadsheet and a later note → an operator reconciles units and prices → copies fields into each market catalog → a reviewer checks the listing → discrepancies travel back to purchasing. Trace one SKU through both happy and exception paths to verify this map.

## 3 · Bottleneck and root cause hypotheses

| Symptom | Possible cause | What would test it |
| --- | --- | --- |
| Implausible dimensions | Supplier exports mm while the store expects cm | Compare raw measurements, packaging and assembled dimensions with approved listings |
| Different prices on identical SKUs | Stale sheets or legitimate tax and promotion differences | Compare effective dates and the signed market price list |
| Repeat imports create extra listings | Retries lack a stable destination key | Replay a failed request in staging and inspect product IDs |
| Reviewers reopen source files | Copied values lose their evidence | Observe one review and count source lookups |

A mismatch warrants investigation. The demo assumes a common EUR price per SKU. If localized prices are legitimate, replace that rule with an effective-dated price list keyed by market and SKU. Never silently choose the higher or latest value.

## 4 · Value and feasibility

Start with one supplier and one product family. A stable CSV mapping is cheap to verify. Free text has a higher uncertainty cost, so model use is optional. Exclude image processing, translation, variants, stock and publishing from the first trial.

Run a shadow comparison on the same permissioned batch, alternating which workflow operators try first. Record active minutes per SKU, queue age, incorrect approvals, unnecessary blocks, field-level extraction errors and retry duplicates. Include review and correction time. Estimate monthly net hours as volume × (baseline minutes − assisted minutes) / 60 − maintenance hours. Subtract inference and hosting costs when converting time to money.

Proceed only if the team agrees the time improvement justifies support costs and no critical errors escape in the pilot. Investigate every false approval before expanding. No savings are claimed.

## 5 · Solution design

~~~mermaid
flowchart LR
  CSV[Supplier CSV] --> Map[Unit mapping]
  Note[Supplier note] --> Model[Local model or example replay]
  Map --> Record[Canonical JSON]
  Model --> Record
  Record --> Rules[Batch validation]
  Rules --> Review[Human review]
  Review -->|correct| Rules
  Review -->|approve| Gate[Recheck at sync]
  Gate --> Store[Mock store per market]
~~~

Each record retains raw evidence, source, original normalized fields, current values and review history. A price is a decimal string in EUR. Width, depth and height are strings in cm. Normalization preserves missing values. A syntactically valid model answer can still invent a dimension. The operator must compare all fields with the original note.

The AI-assisted development workflow separated code generation from verification. Hand-defined fixture expectations exercise failures such as a late duplicate and a model response containing an approval flag. The language model has no store credentials and cannot set approval state.

## 6 · Working prototype

Follow the [demo script](README.md#try-it-in-two-minutes). The feed has six rows and two blocked records. The German chair has two issues. Counting affected records separately from issues avoids overstating the review queue.

The browser rechecks the batch after imports and edits. Saving an edit clears approval for that row. A new conflict revokes affected approvals. This deliberate full scan is simple for a bounded demo. Larger feeds would need indexed checks and incremental revalidation.

## 7 · Integration and deployment

The [WooCommerce REST product contract](https://woocommerce.github.io/woocommerce-rest-api-docs/#product-properties) informs the mock. Each exported entry has a market routing key and a body. Only the body would be sent to a store. Store settings are assumed to use EUR and cm. Depth maps to length, a convention to verify with merchandising.

~~~json
{
  "market": "DE",
  "body": {
    "sku": "CH-220",
    "name": "Reed side chair",
    "type": "simple",
    "status": "draft",
    "regular_price": "159.00",
    "dimensions": { "length": "52", "width": "48", "height": "81" }
  }
}
~~~

Local deployment uses static files or the optional Node server described in the README. A Map keyed by market/SKU simulates create, update and unchanged results. It makes no WooCommerce requests. A changed identity creates a new key. Prior drafts are never deleted automatically.

**Before staging** move validation and authorization to a trusted backend, persist evidence and reviewer identity, version approvals and enforce unique keys in a database. Map destinations to store IDs and known product IDs. Use scoped server-side credentials, a transactional outbox and a reconciliation job. After an ambiguous timeout look up the SKU before retrying. Quarantine pre-existing published products so a draft update cannot take them offline. Test with publishing disabled, snapshot prior values, pause the worker on anomalies and reconcile the affected IDs before resuming.
