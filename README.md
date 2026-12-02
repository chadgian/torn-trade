# Torn Cash Flow Analyzer

A local-first Torn and Torn PDA userscript for cash flow, net worth and FIFO trading.

**Source version: 0.5.14.** Individual Data Quality warnings and errors now open as a rendered HTML Torn Mail diagnostic report with inline styling, while Copy troubleshooting details remains plain text. The draft groups the specific notice, suggested action, TCFA/sync history, runtime/device/storage details, active sync state and sanitized context into readable sections. TCFA still never sends Torn Mail automatically; the player must review the compose screen and press Send manually.

## v0.5.13 storage reliability and Player Trade assets

- Page-batched, change-only unclassified-finance persistence reduces large Full Resync audit writes from one per raw log to at most one per changed page.
- Durable writes coalesce by storage key and retry transient IndexedDB transaction aborts. A failed save remains pending and blocks sync checkpoints until confirmed; other successful writes cannot mask it.
- IndexedDB reopens invalidated connections on iOS. Sanitized storage error names are included in diagnostics. Storage-only changes do not require a new Full Resync.
- Player Trades containing Property, Company, Faction, or NAP legs are retained even when no regular items or cash changed hands. Asset categories are recorded without assuming a sale price from company valuation, property happiness, faction respect or NAP terms.
- Cash in Player Trades with non-item assets is shown separately as a transfer rather than ordinary personal earned/spent totals. Mixed item/non-item trades continue excluding unverifiable item profit. Net Worth daily activity marks these trades as unvalued, rather than computing a misleading cash-only impact. **Full Resync is required to reclassify historical asset trades** because older saved events did not preserve asset types.

## Features

- Hunting: logs with both `cost` and `income` now record separate cash expenses and receipts, including loss-making and zero-income hunts. Missing cash components appear in Data Quality as partially classified; Full Resync is required to repair historical hunting payouts. A generalized cash layer recognizes explicitly named `money_*` and `cash_*` direction fields in newly discovered log types without counting noncash resources or item valuations. This is not an exhaustive guarantee of every Torn financial event.
- Mission Shop acquisitions purchased with mission credits are recorded with $0 dollar cash cost (not a dollar expense), labeled Mission Credits and counted as items in acquisition/FIFO history. Previously cached mission-credit dollar purchases are repaired on startup. For uncertain historical credit counts, Full Resync is required to recover the exact credit amount when the log exposes it.


- Fixed stale cross-tab sync status after reloading a page with an active background Quick Sync: page exit clears its own status promptly and reload recovery distinguishes the old document from a real second tab.


- Financial event coverage includes guarded parsing of gyms, education, racing purchases with explicit money fields, casino outcomes, property transactions, bank interest/principal, stock trades, hunting, checks, bail, loans, auction fees and selected service payments. Capital transfers and business-level P/L are excluded from personal earned/spent totals. Uncertain log values are quarantined in the Data Quality audit instead of being guessed. See [coverage and evidence limitations](docs/FINANCIAL_LOG_COVERAGE.md). A Full Resync is needed to reclassify older logs.


- Cross-tab sync activity indicators distinguish **manual sync here** (animated icon), **background Quick Sync here** (static dark-green border and badge), and **sync in another tab** (yellow monitor badge) in the header and floating launcher, with sync type/progress on hover or tap. A short-lived heartbeat clears abandoned status; the existing Web Lock continues to enforce exclusive synchronization where supported.

- TCT daily overview: money in, money out, net flow and financial position.
- Dedicated Transactions workspace with compact search, date/flow/category/status filters, highlighted incoming/outgoing/transfer rows and progressive loading.
- Torn PDA-safe UI symbol encoding: runtime source uses ASCII-safe Unicode escapes, with a build guard preventing raw non-ASCII characters from reaching production.
- Data Quality notices automatically reset at the start of a manual Quick Sync or Full Resync, so resolved historical errors disappear while persistent issues are recorded again.\n- Individual Data Quality warnings/errors can open a rendered inline-HTML Torn Mail diagnostic draft or copy sanitized troubleshooting details; the player must manually press Send.
- Successful Manual Quick Sync and Full Resync timestamps are tracked separately from background sync activity.
- Bounty accounting distinguishes placement cost, bounty-claim income and refunds; placement rows use Torn's total `cost` and show listing/anonymous fees, while legacy reward-only cached rows are flagged for reparse.
- Searchable Cash Flow ledger, category filters, progressive loading and interactive charts.
- Financial exclusions by transaction type or individual record, with manual include overrides, dimmed audit rows and a dedicated Excluded Transactions workspace.
- Net Worth ignores financial exclusions so Torn snapshots and analyzer portfolio reconciliation continue using complete stored history.
- Compact responsive tables stay visually tabular on phones and tablets; lower-priority fields fold into concise secondary text instead of turning each row into a card.
- Trade Analysis with a single FIFO engine, acquisition-attributed profit and actual sale-date quantities.
- Latest Sales across city shops, item markets, bazaars and completed player trades, with source filters, trade IDs and excluded-unit indicators.
- Acquisition History with source, cost, proceeds, status, transfers, consumption, sorting and filters.
- Net Worth snapshots, daily changes, allocation, recorded portfolio and director company P/L, with a denser mobile layout and collapsible calculation/breakdown details.
- Income/spending insights, goals and unrecognized financial events.
- Catalog search, tracked items, pin/hide/restore and a draggable compact launcher.
- Quick Sync, background refresh, resumable Full Resync, cancellation and recovery.
- JSON backup/import, Cash Flow CSV, Net Worth CSV and redacted diagnostic reports.
- A built-in What's New page covering user-facing changes since v0.3.0.
- Refined workspace navigation, touch/focus feedback, compact transition status, calmer section hierarchy and Torn PDA-aware mobile spacing.
- Overview now includes a clear privacy assurance that analyzer history is stored locally and is not sold or sent to the developer or third parties.
- Dense 99-row User Log pagination can recover by splitting log-type batches and independently verifying singleton date boundaries without skipping same-second events.
- Multiple Torn tabs can read the same local TCFA history. Web Locks still keep sync/recovery writes single-tab, while BroadcastChannel/local signals and focus refresh keep secondary tabs up to date.

## Installation

Install the generated [userscript](torn-trade-analyzer.user.js) in Torn PDA or a userscript manager. The main-branch raw URL remains:

```text
https://raw.githubusercontent.com/chadgian/torn-trade/main/torn-trade-analyzer.user.js
```

For PR testing, use the review branch's raw file rather than main. Existing metadata still points to the original Worker update/download endpoint; this change does not publish to that endpoint.

Create or save a key in Settings, or use Torn PDA's injected key. Required selections are User Log, Trade, Trades, Money, Networth; Torn Items, Logtypes; and Company Profile, Employees for director accounting. Restricted log scopes are flagged.

## Storage Backends

Large analyzer datasets no longer depend on the browser's small shared `localStorage` quota.

- **Torn PDA:** automatically uses `PDA_storage`, Torn PDA's native per-script SQLite-backed storage. Existing history is migrated from `localStorage`, verified, and only then removed from the old store. Torn PDA can expose its per-script storage-limit control for the analyzer.
- **Other modern browsers/userscript managers:** uses IndexedDB for large history and caches.
- **Fallback:** if neither native Torn PDA storage nor IndexedDB is available, the analyzer keeps working with `localStorage` and shows a Data Quality warning about the limited backend.
- Small synchronous preferences and resumable-sync metadata stay in `localStorage`; large transaction, trade, cash-flow, snapshot, catalog and log-type datasets use the durable backend.
- Data Quality shows the active history backend and the available usage/quota information. A successful sync watermark is not advanced until queued durable writes have finished. Short repeated Player Trades pages are independently checked with an older date boundary instead of aborting near the end of Full Resync; dense repeated pages still pause rather than risk skipping trades.

## Accounting And Freshness

FIFO consumes the oldest recorded acquisitions for sales, outgoing gifts and item use. Profit/chart attribution remains on acquisition dates; Latest Sales is ordered by actual sale time in TCT. These are intentionally different views.

Financial exclusions are an analytics layer only: raw history is retained. An individual override takes priority over a type rule, so one player payment can be excluded without excluding every payment of the same type. Excluded item buys/sales are omitted from Trade/FIFO calculations but remain visible in audit views; Net Worth uses the unfiltered FIFO/history path.

Missing costs or proceeds are **not** treated as free inventory. Unmatched or unknown-value sold units are excluded from profit and surfaced in Data Quality. Explicit free/reward acquisitions still have a valid zero cost.

Single-item cash trades use actual cash. Multi-item/mixed trades retain the previous market-value-plus-equal-cash-adjustment allocation, labeled as an estimate. Unsupported assets or missing mixed-trade prices make item profit unavailable. Cash Flow always uses actual player-trade cash, not allocated item values.

- First Quick Sync starts at today's TCT midnight.
- Manual Quick Sync rechecks at least 72 hours of logs and trades, including any gap since the last successful sync.
- One-minute background checks use 15-minute log and one-hour trade repair windows, widening to 72 hours at least hourly.
- Recent/modified trades are reverified. Incomplete details remain pending after leaving the recent scan window.
- Exact Torn links/nanostamps are retained. Missing/repeated cursors cannot silently establish complete coverage.
- Full Resync attempts all API-available history. A full, repeated Player Trades page is independently checked at its oldest second before walking to older dates; any unverified second remains paused to avoid skipping trades. Full history completeness still depends on API-available records and log-type coverage. Previous history is recoverable on cancellation; older parsed caches remain flagged until a successful full rebuild.
- Rebuilds commit a recovery copy before clearing history. IndexedDB avoids the old double-history localStorage quota failure; browsers without it retain the legacy backup path and refuse to clear history when the backup cannot fit. Long rebuilds retain their frozen scan endpoint across reloads; Quick Sync subsequently repairs freshness.
- Diagnostic exports separate the last successful scan from the pending/failed attempt. Permanently stalled cursors pause after three attempts without advancing coverage or skipping same-second events.
- Web Locks coordinate sync/recovery writes across Torn tabs when available. Every tab may still read local history; secondary tabs refresh after sync/import/reset notifications and on focus. During Full Resync they can display the last safe recovery snapshot while the writer rebuilds live history. Without Web Locks the interface still warns to keep only one tab syncing.

## Data Quality And Bug Reports

A compact quality strip summarizes issues. Details shows stable codes, severity, sanitized context, timestamps and report export. Each diagnostic also includes a suggested action. Errors that are not safely fixable on the user's device provide a developer-contact path and a compact support detail to include with the exported report.

Examples: `HISTORY_STALE`, `FIFO_UNMATCHED`, `ITEM_VALUE_MISSING`, `VALUATION_INFERRED`, `TRADE_DEFERRED`, `TRADE_SOURCE_MISMATCH`, `PAGE_INCOMPLETE`, `RATE_LIMIT`, `LOG_SCOPE` and `STORAGE_WRITE`.

Attach an exported Data Quality report with the item/trade ID, expected quantity, source and approximate TCT time. Reports exclude keys, URLs, raw payloads and counterparty names. History backups contain gameplay data and should not be posted publicly.

## Privacy And Limits

Requests go to Torn's official API. Keys and caches remain in this browser/PDA storage; gameplay and financial history are not sold or transmitted to the developer or third parties, and no third-party analytics are added. All scripts on the Torn origin can access local storage, so this is not encrypted secret storage.

Recorded inventory is not authoritative live inventory. API visibility, permissions and delayed events constrain completeness. Estimates, stale catalogs and partial snapshots are labeled. Failed storage writes pause sync instead of claiming success. Snapshot retention remains 180 observations; unrecognized-event review remains bounded to 300 entries.

No real key is needed for tests. Live Torn/PDA bridge behavior and representative full-account history still require manual validation before release.

## Development

Node.js 20 or newer; no build or unit-test dependencies.

```sh
npm run build
npm run check
npm test
npm run preview
```

Edit `src/`, not the generated userscript. Build checks normal syntax and PDA key substitution. Preview creates `.preview/index.html`; open it directly in a browser.

Optional browser checks use an installed Playwright package and Chrome:

```sh
node tools/browser-check.cjs
node tools/recovery-check.cjs
node tools/zero-cursor-check.cjs
```

`PLAYWRIGHT_MODULE` can point to an existing Playwright module; `BROWSER_CHANNEL` defaults to `chrome`. Screenshots go to ignored `test-results/`. Tests cover every view at 320, 360, 390, 768, 1024 and 1440 px, table widths, sales filtering, focus, keyboard expansion, navigation labels and charts. Recovery checks cover quota failures, reloads, cancellation and cross-tab locks. The zero-cursor check exercises the generated userscript's Full Resync button against the reported failure shape. Live API calls are blocked; sync tests use synthetic responses and a dummy key.

See [architecture and validation](docs/ARCHITECTURE.md) and [historical release notes](docs/LEGACY_CHANGELOG.md).

## Use

A community userscript for personal Torn gameplay analytics. Review the source before installing and use it at your discretion.

## v0.5.14 faction accounting

Dedicated faction event classification, signed balance, estimated adjusted net worth, reconciliation review, and CSV fields. Full Resync is required to reclassify historical logs. Live account-specific log verification remains pending.

## v0.5.14 player transfer and snapshot-window accounting

Strict direct player cash fields, deterministic item transfer rows, explicit gift acquisitions, and comparable snapshot-window reconciliation. Item values use current catalog estimates, not historical prices. Full Resync and live log verification are required.
