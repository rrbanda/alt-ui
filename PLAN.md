# ALT-UI Master Plan
## Ultra-Rich Trading Platform UI for Altoguarda

> **Rule #1 — Spec First, Always**  
> No feature code is written until a complete end-to-end feature spec exists in `docs/specs/<feature>.md`. The `feature-specwriter` agent creates specs. The `ui-implementer` agent reads them. These roles never merge.

> **Rule #2 — Backend Truth**  
> Every piece of data displayed must trace to a real API endpoint in alt-backend (`/api/v1`) or alt-agi (`http://localhost:8090`). No invented data, no mocked endpoints, no placeholder states that don't reflect real backend behavior.

> **Rule #3 — Real-time First**  
> Where the backend offers SSE streams or live endpoints, the UI must use them. Static polling is a fallback, not a default.

---

## 1. Vision

A single-pane-of-glass trading intelligence dashboard that feels like the best parts of:
- **Robinhood** — clean, beautiful, emotionally resonant charts; every pixel earns its place
- **Schwab** — information density and trustworthiness; comprehensive data tables
- **Fidelity** — research depth; analytics that make you smarter about your positions
- **Bloomberg Terminal** — real-time data density; nothing stale on screen

The user is a sophisticated trader who runs an autonomous ORB strategy. The UI's job is not to teach them — it is to give them *command* over a system that acts without them and to surface the intelligence that system is generating.

---

## 2. Tech Stack

### Core

| Layer | Choice | Rationale |
|---|---|---|
| Framework | **Next.js 15** (App Router, Turbopack) | RSC for data-heavy pages, PPR for real-time sections |
| Language | **TypeScript 5.6+** strict | Full type safety from API to component |
| Styling | **Tailwind CSS v4** (CSS-first config) | Composable, design-token-native |
| Component primitives | **shadcn/ui** + **base-ui** (NOT Radix) | Accessible, unstyled, composable — shadcn migrated from Radix |
| Table | **TanStack Table v9** (`tableFeatures`, `useTable`) | v9 API; `createColumnHelper<typeof features, TData>()` |
| Server state | **TanStack Query v5** | Stale-while-revalidate, optimistic updates, mutation lifecycle |
| Client state | **Zustand v5** | Minimal global state (gate status, session context) |
| Forms | **React Hook Form v7** + **Zod v4** | End-to-end validated mutations |
| URL state | **nuqs** | Shareable filter/tab state via URL |
| API client | **openapi-fetch** (typed, generated from OpenAPI specs) | Zero-drift type safety |
| Dates | **date-fns v3** | Lightweight, timezone-aware |
| Icons | **Lucide React** | Consistent, tree-shakeable |
| Animations | **Framer Motion v12** | Meaningful motion (position state changes, intel arrival) |

### Charting — Three-Library Strategy

The key rule: **never use a React-state-driven SVG chart for data that updates faster than once per second.** SVG re-renders are too slow; React re-renders compound it. The right answer depends on chart type and update frequency.

| Chart Type | Library | Why |
|---|---|---|
| OHLCV candlestick / line / area / volume histogram | **TradingView Lightweight Charts v5** | Canvas-based. Used by Coinbase, Kraken, Binance. `series.update(point)` pushes new bars without touching React at all. The gold standard for price charts. |
| Dense time-series (equity curve, vol forecast, rolling metrics) | **uPlot** (via `uplot-react` wrapper) | 10–100× faster than Recharts for dense data. Canvas-based. Used by Grafana. Handles thousands of data points with sub-millisecond renders. Perfect for performance analytics. |
| Static / slow-updating analytics (donut, bar, pie, scatter) | **Recharts v2** | SVG-based is fine here — these charts update once per session, not per second. Rejection stats, sector exposure donut, intelligence accuracy bar. |

**What Recharts is NOT used for:** Any chart that updates live during a session. That's uPlot or TradingView Lightweight Charts territory.

### Real-time Data — Three-Tier Architecture

This is the most critical architectural decision. A naïve approach (SSE → React state → re-render) will produce a laggy, flickering UI at trading-platform data rates.

```
┌─────────────────────────────────────────────────────────────────────────┐
│  TIER 1: HIGH FREQUENCY  (< 1s updates — bypass React entirely)         │
│                                                                          │
│  SSE event                                                               │
│      │                                                                   │
│      ├──▶ chart.series.update(newBar)     ← TradingView / uPlot ref      │
│      ├──▶ pnlRef.current.textContent = formatPnl(value)  ← DOM ref      │
│      └──▶ equityRef.current.textContent = formatCurrency(equity)        │
│                                                                          │
│  Result: 60fps updates, zero React re-renders, zero layout thrash        │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│  TIER 2: MEDIUM FREQUENCY  (1–10s updates — Zustand → React)            │
│                                                                          │
│  SSE event                                                               │
│      │                                                                   │
│      └──▶ Zustand store.setState()                                       │
│               │                                                          │
│               └──▶ React component re-renders (fine at this rate)       │
│                                                                          │
│  Used for: position state changes (FILLED → PROTECTED), signal arrivals  │
│  intelligence skill completion, gate status changes                      │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│  TIER 3: STRUCTURAL / SLOW  (10s+ — TanStack Query polling/invalidate)  │
│                                                                          │
│  SSE event / timer                                                       │
│      │                                                                   │
│      └──▶ queryClient.invalidateQueries([key])                           │
│               │                                                          │
│               └──▶ background refetch → React re-render                 │
│                                                                          │
│  Used for: account summary, full positions list, session data            │
└─────────────────────────────────────────────────────────────────────────┘
```

### Tables & Virtualization

| Need | Library |
|---|---|
| Data tables (sortable, filterable, row selection) | **TanStack Table v8** |
| List virtualization (positions, signal feed, audit log, activity) | **TanStack Virtual v3** |

TanStack Virtual is non-negotiable for lists that can grow to hundreds of rows (audit log, signal feed across a session). Without it, the DOM becomes a bottleneck.

### Real-time Transport

| Transport | Used for |
|---|---|
| Native `EventSource` (SSE) + custom reconnect hook | `/api/v1/live/stream` — account + positions (alt-backend) |
| Native `EventSource` (SSE) + custom reconnect hook | `/v1/session/stream` — intelligence events (alt-agi) |
| TanStack Query `refetchInterval` | Polling fallback when SSE is unavailable |

Both SSE streams have different auth patterns and event schemas — they need separate hooks.

### What Competing Platforms Use (for reference)
- **TradingView** (the product): Their own charting library — which they open-sourced as Lightweight Charts
- **Coinbase Advanced**: TradingView Lightweight Charts
- **Kraken**: TradingView Lightweight Charts  
- **Binance**: TradingView embedded charts
- **Robinhood**: Custom D3-based, simple line/area
- **Bloomberg Terminal**: Custom WebGL-based (overkill for us)
- **Grafana**: uPlot for time-series metrics
- **Schwab**: Highcharts (SVG, good for static; we do better with canvas)

### Design Tokens (Dark Trading Theme)

```
--bg-base:       #09090b   (zinc-950)
--bg-surface:    #18181b   (zinc-900)
--bg-elevated:   #27272a   (zinc-800)
--border:        #3f3f46   (zinc-700)
--text-primary:  #fafafa   (zinc-50)
--text-muted:    #a1a1aa   (zinc-400)
--accent:        #818cf8   (indigo-400) — primary interactive
--long:          #22c55e   (green-500)
--short:         #ef4444   (red-500)
--warning:       #f59e0b   (amber-500)
--critical:      #dc2626   (red-600)
--intel:         #a78bfa   (violet-400) — AGI intelligence outputs
```

---

## 3. Agentic Development Workflow

Every feature goes through these agent stages in order. No stage may be skipped.

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐     ┌──────────────────┐
│  ux-researcher  │────▶│ feature-specwriter│────▶│   api-mapper    │────▶│  ui-implementer  │
│                 │     │                  │     │                 │     │                  │
│ User journey    │     │ E2E feature spec  │     │ TQ hooks +      │     │ React components │
│ Persona         │     │ Component tree    │     │ TypeScript types │     │ from spec only   │
│ Job stories     │     │ State machine     │     │ Zod schemas     │     │                  │
│ Edge cases      │     │ API calls list    │     │                 │     │                  │
└─────────────────┘     └──────────────────┘     └─────────────────┘     └──────────────────┘
```

**Agent skill files** live in `.claude/agents/` and are invoked by Claude Code.

| Agent | Skill File | Input | Output |
|---|---|---|---|
| `ux-researcher` | `.claude/agents/ux-researcher.md` | Feature name + API surface | Journey map, edge cases, acceptance criteria |
| `feature-specwriter` | `.claude/agents/feature-specwriter.md` | Journey map + API surface | `docs/specs/<feature>.md` |
| `api-mapper` | `.claude/agents/api-mapper.md` | Feature spec | TanStack Query hooks, Zod types, SSE hooks |
| `ui-implementer` | `.claude/agents/ui-implementer.md` | Feature spec + API hooks | React components, pages, tests |

---

## 4. Feature Inventory

All features are derived strictly from confirmed API endpoints.

### 4.1 Command Center (Home Dashboard)

**APIs Used:**
- `GET /api/v1/home` — next recommended action (INCIDENT/RECEIPT/TICKET/DATA_GAP)
- `GET /api/v1/activity` — activity feed
- `GET /api/v1/alerts` — alerts (INFO/WARNING/CRITICAL)
- `GET /api/v1/market/clock` — market open/closed status
- `GET /api/v1/controls` — gate status (OPEN/CLOSED/FROZEN)
- `GET /api/v1/controls/trading` — trading approved flag, drawdown, positions
- `GET /v1/session/today` — AGI skill coverage summary (strategy_id required)

**Features:**
- Persistent alert banner (dismissable per alert)
- Next-action card (the backend tells us what to focus on)
- Market clock widget with countdown to next open/close
- Gate status indicator (OPEN / FROZEN / CLOSED)
- Activity feed (last 20 events, paginated)
- AGI pipeline health (8 skills — green/amber/red coverage)

---

### 4.2 Live Session Monitor

**APIs Used:**
- `GET /api/v1/live/worker-status` — phase, countdown, `session_pnl_usd`, `session_stats` (attempted/filled/stopped/target_hit)
- `GET /api/v1/live/stream` (SSE) — account + positions every N seconds
- `GET /api/v1/live/account` — equity, cash, buying power, day P&L
- `GET /api/v1/live/orb/session` — session summary: phase, all stat counters, gross P&L
- `GET /api/v1/live/orb/trades` — closed trades (R multiple, duration, exit reason) + open positions (state, stop)
- `GET /api/v1/live/orb/candidates` — all 20 candidates: OR data, RVOL rank, intel tier badge, breakout flag, position state
- `GET /api/v1/intelligence-export/sessions/current` — current session metadata
- `GET /api/v1/intelligence-export/signals` — full breakout signal log (approved + rejected with reasons)
- `GET /v1/session/stream` (SSE) — intelligence events (live skill completion)

**Features:**

**Status Bar (always visible top of page):**
- Worker phase badge + countdown to next phase event
- Session P&L ticker (realized, USD, live from worker-status `session_pnl_usd`)
- Session stats chips: `5 attempted · 3 filled · 1 stopped · 1 target`
- Market clock + gate status

**Candidate Watchlist (the 20):**
- Table of all 20 frozen candidates from `/live/orb/candidates`
- Columns: symbol, OR width (%), RVOL rank, intel tier badge (approved/doubtful/unranked), breakout occurred, position state
- Intel tier is color-coded: approved = green, doubtful = red, unranked = zinc
- Rows with active positions highlighted; breakout rows show entry indicator

**Open Positions Panel:**
- Live positions from `/live/orb/trades` (open section)
- Symbol, ORB state badge (FILLED/PROTECTED/EXITING), entry price, stop price, unrealized P&L
- P&L cell updates via SSE Tier 1 DOM ref pattern (no React re-render)
- Stop price shown as a price level line

**Trade Blotter (closed trades — the most important table):**
- From `/live/orb/trades` (closed trades section)
- Columns: symbol, entry, exit, realized P&L ($), **R multiple** (P&L ÷ planned risk — the key performance metric), hold duration (min), exit reason badge (stopped / target_hit / eod)
- R multiple color coding: > 2.0 = green, 1.0–2.0 = blue, 0–1.0 = amber, < 0 = red
- Running P&L total at bottom

**Signal Feed:**
- From `/intelligence-export/signals`
- Approved signals: timestamp, symbol, trigger price, bid/ask spread at time of signal
- Rejected signals: symbol, rejection reason code, displayed in muted style
- Real-time additions as session progresses (polling 10s)

**Session Summary Card:**
- Gross P&L, win rate, avg R multiple, avg hold duration
- Stat breakdown: attempted vs filled vs stopped vs target vs EOD
- Updated from `/live/orb/session`

---

### 4.3 Intelligence Hub (AGI Dashboard)

**APIs Used:**
- `GET /v1/session/today` — full skill output summary
- `GET /v1/session/stream` (SSE) — real-time skill completion events
- `GET /v1/intelligence` — intelligence records list
- `GET /v1/intelligence/{id}` — single record with evidence chain
- `GET /v1/intelligence/skill-coverage` — per-skill run counts and timing
- `GET /v1/intelligence/generating` — active generation entries (TTL 120s)
- `GET /v1/pipeline/status` — pipeline enabled/running state
- `GET /v1/pipeline/runs` — per-step elapsed times and status
- `POST /v1/pipeline/trigger` — manually trigger pipeline

**Features:**
- 8 skill status cards (each: last run time, status, typed output summary)
- Live "generating" indicator with elapsed time (Hermes LLM runs visible)
- Market regime card: direction badge + structure + volatility
- Catalyst assessment per symbol: CONFIRMED/CONFLICTING/NONE_FOUND with evidence links
- Candidate ranking: contextual rank table with feature contributions
- Portfolio context card: exposure, concentration, sector weights
- Pipeline run history timeline with per-step durations
- Manual pipeline trigger button (with confirmation)
- Evidence chain drawer (click any intelligence record to see full evidence)

---

### 4.4 Market Intelligence

**APIs Used:**
- `GET /v1/market-data/gap-scanner` — pre-market gap movers
- `GET /v1/market-data/sector-uptrend` — sector breadth (% ETFs > SMA50 > SMA200)
- `GET /v1/market-data/regime-inputs` — SPY/QQQ/VIX formatted inputs
- `GET /v1/market-data/daily` — daily OHLCV bars (SPY, QQQ, IWM, VIX)
- `GET /v1/market-data/etf-flow` — institutional ETF flows (71 ETFs, 1-day lag)
- `GET /v1/market-data/news` — financial news per symbols
- `GET /v1/market-data/sec-filings` — recent SEC EDGAR filings per symbol
- `GET /api/v1/market/quotes` — real-time quotes
- `GET /api/v1/market/instruments/{id}/bars` — OHLCV bars
- `GET /api/v1/market/news` — market news list

**Features:**
- Market regime indicator (SPY 10-day trend, VIX level, breadth)
- Sector breadth grid: 15 sector ETFs, each showing price vs SMA50/SMA200
- Gap scanner table: pre-market gap movers sorted by gap % × RVOL
- ETF institutional flow table: ARK and others with period flows
- SPY/QQQ/VIX mini-chart (Lightweight Charts, 10-day daily bars)
- News feed: articles per symbol with source and timestamp
- SEC filing timeline: 8-K/10-Q/10-K per symbol with accession link

---

### 4.5 Portfolio & Accounts

**APIs Used:**
- `GET /api/v1/accounts` — all accounts (TAXABLE, IRA_ROTH, IRA_TRADITIONAL, PLAN_401K)
- `GET /api/v1/accounts/{id}/broker-observations` — Alpaca positions, orders, fills
- `GET /api/v1/accounts/{id}/history` — equity history
- `GET /api/v1/accounts/{id}/lots` — tax lots
- `GET /api/v1/orders` — orders list
- `GET /api/v1/positions` — open positions (live Alpaca)
- `GET /api/v1/risk` — live risk snapshot (equity, sector caps, blockers)
- `GET /api/v1/risk/history` — historical risk snapshots

**Features:**
- Account cards: type badge, equity, cash, broker link status
- Holdings table: symbol, quantity, cost basis, unrealized P&L, weight
- Equity history chart (Lightweight Charts area chart)
- Tax lot breakdown: FIFO/LIFO lot detail per holding
- Risk snapshot: sector caps, portfolio heat, blockers
- Order history: status badges, fill price vs requested price

---

### 4.6 Performance Analytics

**APIs Used:**
- `GET /api/v1/intelligence-export/aggregate-performance` — cross-session P&L (win rate, profit factor)
- `GET /api/v1/intelligence-export/candidate-heat` — OR quality heatmap
- `GET /api/v1/intelligence-export/rejection-stats` — rejection reason distribution
- `GET /api/v1/intelligence-export/intelligence-accuracy` — P&L by intelligence tier
- `POST /v1/analytics/performance` — compute: Sortino, Calmar, VaR, GARCH vol
- `POST /v1/analytics/execution` — slippage, fill ratio
- `POST /v1/analytics/portfolio` — exposure, concentration
- `GET /api/v1/intelligence-export/sessions` — session list for date range selection

**Features:**
- Equity curve chart (session-by-session, cumulative)
- Key stats bar: win rate, profit factor, Sortino ratio, Calmar ratio, historical VaR 95%
- GARCH volatility forecast badge (forward-looking vol from alt-agi analytics)
- Cross-session P&L heatmap (calendar view: green/red by session P&L)
- Rejection reason donut chart (why signals were rejected)
- Intelligence accuracy breakdown: approved vs doubtful vs unranked P&L
- Execution quality table: slippage per session, fill ratio, latency
- Candidate heat table: OR width × RVOL rank × outcome × realized P&L

---

### 4.7 Household Wealth

**APIs Used:**
- `GET /api/v1/household` — full summary (all accounts + holdings)
- `GET /api/v1/household/mandate` — current investment mandate (target allocations)
- `POST /api/v1/household/mandates` — save new mandate
- `POST /api/v1/household/plans` — propose rebalance plan
- `GET /api/v1/household/plans` — list rebalance plans
- `GET /api/v1/household/plans/{id}` — specific plan
- `GET /api/v1/household/plans/{id}/receipt` — plan receipt
- `GET /api/v1/employer-plans/{id}/menu` — 401K fund menu
- `GET /api/v1/employer-plans/{id}/elections` — current elections
- `POST /api/v1/employer-plans/{id}/comparisons` — compare plan paths

**Features:**
- Household summary: total net worth across all accounts
- Asset allocation donut chart: actual vs mandate targets with drift indicators
- Mandate editor: set target allocations (equity, bond, cash percentages)
- Rebalance proposal: what trades are needed to reach mandate
- Rebalance plan receipt: authorized trades record
- 401K fund menu: available funds with expense ratios
- 401K election comparison: keep / correct / catch-up / future-only paths

---

### 4.8 Risk & Trading Controls

**APIs Used:**
- `GET /api/v1/controls` — gate status, trading mode, bot mode
- `GET /api/v1/controls/trading` — full autonomous system status (grant, drawdown, alerts, positions)
- `POST /api/v1/controls/freeze` — freeze new entries
- `POST /api/v1/controls/trading/enable` — enable new entry allocations
- `POST /api/v1/controls/trading/disable` — block new entries
- `POST /api/v1/controls/standing-paper/enable` — enable standing paper
- `POST /api/v1/controls/standing-paper/disable` — disable standing paper
- `GET /api/v1/risk` — live risk snapshot
- `POST /api/v1/risk/what-if` (503 — planned)

**Features:**
- Gate status panel: OPEN/FROZEN/CLOSED with large status indicator
- Trading toggle: enable/disable new entries (requires explicit confirmation)
- Standing paper toggle: enable/disable standing grant
- Freeze button: one-click gate freeze with undo timer
- Drawdown tracker: current drawdown vs configured threshold
- Alerts panel: CRITICAL alerts always visible, WARNING collapsible
- Position risk summary: equity at risk, sector caps, reservations

---

### 4.9 Tickets & Trade Authorization

**APIs Used:**
- `GET /api/v1/tickets` — all tickets
- `GET /api/v1/tickets/{id}` — ticket detail with legs
- `POST /api/v1/tickets/{id}/decline` — decline ticket
- `POST /api/v1/tickets/{id}/request-manual-clearance` — request clearance
- `GET /api/v1/tickets/{id}/receipt` — trade receipt

**Features:**
- Ticket queue: OPEN tickets sorted by urgency
- Ticket detail: instrument, proposed shares, bound price, stop price, legs
- Decline action with reason
- Manual clearance request flow
- Trade receipt view: immutable record of authorized trade

---

### 4.10 Audit & Compliance

**APIs Used:**
- `GET /api/v1/audit/events` — last 100 audit events
- `GET /api/v1/audit/verification` — hash chain verification

**Features:**
- Audit event log: paginated, with event type, actor, timestamp, sequence
- Chain integrity verification: show hash verification result per sequence range

---

### 4.11 AI Chat (Grounded Hermes)

**APIs Used:**
- `GET /api/v1/threads` — list threads
- `POST /api/v1/threads` — create thread
- `GET /api/v1/threads/{id}` — thread
- `GET /api/v1/threads/{id}/messages` — messages
- `POST /api/v1/threads/{id}/messages` — send question
- `GET /api/v1/decision-contexts/{kind}/{resourceId}` — resolve context
- `POST /api/v1/decision-contexts/commentary` — Hermes commentary

**Features:**
- Chat thread list (left sidebar)
- Conversation view: user/assistant turns with citations
- Context-aware entry points: "Ask about this trade" from any position/signal
- Decision context commentary: explain outcome, explain evidence gaps, compare with keep
- Briefing viewer: published briefings from machine agents

---

### 4.12 Research & Experiments (AGI)

**APIs Used:**
- `GET /api/v1/strategies` — strategy catalog
- `GET /api/v1/strategies/{id}/reports` — research reports
- `GET /api/v1/backtests/{id}` — backtest run
- `GET /v1/experiments` — experiment specs
- `GET /v1/experiments/{id}` — experiment detail + results
- `POST /v1/experiments` — create experiment
- `POST /v1/experiments/{id}/results` — add result
- `GET /api/v1/research/decision-replays` — stored decision replays

**Features:**
- Strategy report library: list by strategy
- Backtest trace viewer: simulation step explorer
- Experiment tracker: hypothesis → acceptance criteria → result comparison
- Decision replay verifier: re-run household decision and verify hash

---

## 5. Development Phases

### Phase 0 — Foundation (No features; infrastructure only)

- [ ] `P0-01` Next.js 15 project init with TypeScript, Tailwind v4, App Router
- [ ] `P0-02` Design token system (CSS custom properties from §2 tokens)
- [ ] `P0-03` shadcn/ui installation and component baseline
- [ ] `P0-04` API client generation from alt-backend OpenAPI + alt-agi OpenAPI
- [ ] `P0-05` Auth integration (JWT + API key patterns)
- [ ] `P0-06` App shell: navigation layout (sidebar + top bar + content area)
- [ ] `P0-07` SSE hook library (`useSSEStream`, `useSSEEvent`, auto-reconnect)
- [ ] `P0-08` TanStack Query provider + error/loading boundaries

### Phase 1 — Command Center

- [ ] `P1-01` Spec: Home Dashboard (`docs/specs/home-dashboard.md`)
- [ ] `P1-02` Impl: Alert banner, next-action card, market clock, gate status, activity feed

### Phase 2 — Live Session Monitor *(highest user value)*

- [ ] `P2-01` Spec: Live Session (`docs/specs/live-session.md`)
- [ ] `P2-02` Impl: Worker phase timeline, SSE-driven P&L ticker, positions table
- [ ] `P2-03` Spec: Signal Feed (`docs/specs/signal-feed.md`)
- [ ] `P2-04` Impl: Signal feed (approved + rejected with reasons), candidate heat mini-map

### Phase 3 — Intelligence Hub

- [ ] `P3-01` Spec: Intelligence Hub (`docs/specs/intelligence-hub.md`)
- [ ] `P3-02` Impl: 8 skill status cards, live generating indicator, pipeline controls
- [ ] `P3-03` Spec: Evidence Chain Viewer (`docs/specs/evidence-chain.md`)
- [ ] `P3-04` Impl: Evidence chain drawer, catalyst assessment cards

### Phase 4 — Market Intelligence

- [ ] `P4-01` Spec: Market Intelligence (`docs/specs/market-intelligence.md`)
- [ ] `P4-02` Impl: Gap scanner, sector breadth, SPY/QQQ/VIX charts, ETF flows, news

### Phase 5 — Portfolio & Accounts

- [ ] `P5-01` Spec: Portfolio Overview (`docs/specs/portfolio.md`)
- [ ] `P5-02` Impl: Account cards, holdings table, equity history chart, risk snapshot

### Phase 6 — Performance Analytics

- [ ] `P6-01` Spec: Performance Analytics (`docs/specs/performance-analytics.md`)
- [ ] `P6-02` Impl: Equity curve, stat bar, rejection analysis, intelligence accuracy

### Phase 7 — Household Wealth

- [ ] `P7-01` Spec: Household Dashboard (`docs/specs/household.md`)
- [ ] `P7-02` Impl: Net worth, mandate vs actual, rebalance proposal
- [ ] `P7-03` Spec: 401K Plan (`docs/specs/employer-plan.md`)
- [ ] `P7-04` Impl: Fund menu, elections, path comparison

### Phase 8 — Risk & Controls

- [ ] `P8-01` Spec: Risk Controls (`docs/specs/risk-controls.md`)
- [ ] `P8-02` Impl: Gate panel, freeze, trading toggle, drawdown tracker

### Phase 9 — AI Chat & Research

- [ ] `P9-01` Spec: AI Chat (`docs/specs/ai-chat.md`)
- [ ] `P9-02` Impl: Chat threads, grounded responses, context entry points
- [ ] `P9-03` Spec: Research & Experiments (`docs/specs/research.md`)
- [ ] `P9-04` Impl: Experiment tracker, backtest viewer, decision replay

### Phase 10 — Audit & Compliance

- [ ] `P10-01` Spec: Audit Log (`docs/specs/audit.md`)
- [ ] `P10-02` Impl: Event log, hash verification

---

## 6. What This Is NOT

- No paper trading execution UI — the backend executes autonomously
- No order entry forms — the ORB worker submits all orders
- No manual portfolio building — holdings come from broker via Alpaca
- No invented data sources — everything traces to a real endpoint
- No code before spec — this rule is enforced by the agent workflow

---

## 7. How to Start a Feature

```
1. Run: /ux-researcher <feature-name>
   → Produces: user journey, edge cases, acceptance criteria

2. Run: /feature-specwriter <feature-name>
   → Reads: journey map
   → Produces: docs/specs/<feature>.md (component tree, API calls, state, interactions)

3. Run: /api-mapper <feature-name>
   → Reads: feature spec
   → Produces: src/lib/api/hooks/<feature>.ts (TQ hooks + Zod schemas)

4. Run: /ui-implementer <feature-name>
   → Reads: feature spec + API hooks
   → Produces: React components in src/features/<feature>/
```

No step may be skipped. The `ui-implementer` will refuse to implement if no spec exists.
