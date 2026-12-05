# API Surface Reference

Canonical list of all confirmed endpoints available to the UI. No endpoint may be called that is not in this document.

## alt-backend (`http://localhost:8000/api/v1`)

Authentication:
- **Owner JWT**: `Authorization: Bearer <jwt>` — HS256, max 300s lifetime. Required for all standard endpoints.
- **Reader API Key**: `X-API-Key: <key>` — for `/live/*` and `/intelligence-export/*` endpoints.
- **Publisher API Key**: `X-API-Key: <key>` — for `POST /briefings` only.

Idempotency: All mutation endpoints require `Idempotency-Key: <uuid>` header.

---

### Health
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/health` | None | `{"status": "ok"}` |
| GET | `/api/v1/health` | None | `{"status": "UP"}` |
| GET | `/api/v1/health/ready` | Reader Key | DB + Alpaca check |

### Home & Activity
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/home` | Owner JWT | Next action: INCIDENT/RECEIPT/TICKET/DATA_GAP |
| GET | `/api/v1/activity` | Owner JWT | Paginated; filter by decisionId |
| GET | `/api/v1/session` | Owner JWT | Subject, roles, account IDs, mode |
| GET | `/api/v1/capabilities` | Owner JWT | Platform capabilities |

### Alerts & Briefings
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/alerts` | Owner JWT | INFO/WARNING/CRITICAL; ordered by created_at |
| POST | `/api/v1/alerts/{id}/acknowledge` | Owner JWT | Requires Idempotency-Key |
| GET | `/api/v1/briefings` | Owner JWT | List briefings |
| POST | `/api/v1/briefings` | Publisher Key | Machine-published briefings |
| GET | `/api/v1/briefings/{id}` | Owner JWT | Single briefing |

### Accounts
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/accounts` | Owner JWT | Paginated with cursor |
| POST | `/api/v1/accounts` | Owner JWT | Enroll account |
| POST | `/api/v1/accounts/{id}/sync` | Owner JWT | Queue Alpaca sync (202 async) |
| POST | `/api/v1/accounts/{id}/disconnect` | Owner JWT | Disconnect broker link |
| POST | `/api/v1/accounts/{id}/evidence` | Owner JWT | Stage binary evidence (PDF, CSV, JSON, text; max 10MB) |
| GET | `/api/v1/accounts/{id}/lots` | Owner JWT | Tax lots |
| GET | `/api/v1/accounts/{id}/broker-observations` | Owner JWT | Alpaca positions, orders, fills |
| GET | `/api/v1/accounts/{id}/history` | Owner JWT | Alpaca equity history |

### Trading
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/trading/accounts/{id}/ranked-openings` | Owner JWT | Ranked signal openings + momentum positions |
| PUT | `/api/v1/trading/accounts/{id}/strategy` | Owner JWT | Set/change account strategy |
| GET | `/api/v1/trading/accounts/{id}/strategy` | Owner JWT | Strategy activation + run history |
| GET | `/api/v1/trading/watchlist` | Owner JWT | Strategy watchlist (paginated) |
| GET | `/api/v1/trading/watchlist/{signal_id}/evidence` | Owner JWT | Research evidence for signal |
| GET | `/api/v1/trading/scans` | Owner JWT | Scan runs (paginated, desc) |
| POST | `/api/v1/trading/scans` | Owner JWT | Request new scan (202 async) |

### Orders & Positions
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/orders` | Owner JWT | Orders list; enriched with live Alpaca data |
| GET | `/api/v1/orders/{id}` | Owner JWT | Single order |
| GET | `/api/v1/positions` | Owner JWT | Open positions (live Alpaca proxy) |

### Tickets
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/tickets` | Owner JWT | All tickets for scope |
| GET | `/api/v1/tickets/{id}` | Owner JWT | Ticket detail with legs |
| POST | `/api/v1/tickets/{id}/decline` | Owner JWT | Decline ticket → DECLINED |
| POST | `/api/v1/tickets/{id}/request-manual-clearance` | Owner JWT | → PENDING_CLEARANCE |
| GET | `/api/v1/tickets/{id}/receipt` | Owner JWT | Trade receipt |

### Market
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/market/clock` | Owner JWT | is_open, next_open, next_close |
| GET | `/api/v1/market/calendar` | Owner JWT | Market sessions (paginated) |
| GET | `/api/v1/market/quotes` | Owner JWT | Real-time quotes by instrument ID |
| GET | `/api/v1/market/instruments/{id}/bars` | Owner JWT | OHLCV bars (date range, paginated) |
| GET | `/api/v1/market/news` | Owner JWT | News list (optional instrument filter, paginated) |
| GET | `/api/v1/market/regime` | Owner JWT | **503 — not implemented** |

### Risk
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/risk` | Owner JWT | Live risk snapshot (Alpaca equity, blockers) |
| GET | `/api/v1/risk/history` | Owner JWT | Historical risk snapshots |

### Controls
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/controls` | Owner JWT | Gate status, trading_mode, bot_mode |
| POST | `/api/v1/controls/freeze` | Owner JWT | gate_status → FROZEN |
| GET | `/api/v1/controls/trading` | Owner JWT | Full autonomy status (grant, drawdown, alerts, positions) |
| POST | `/api/v1/controls/trading/enable` | Owner JWT | Enable new entries |
| POST | `/api/v1/controls/trading/disable` | Owner JWT | Block new entries |
| GET | `/api/v1/controls/standing-paper` | Owner JWT | Standing paper grant status |
| POST | `/api/v1/controls/standing-paper/enable` | Owner JWT | Enable standing paper |
| POST | `/api/v1/controls/standing-paper/disable` | Owner JWT | Disable standing paper |

### Household Wealth
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/household` | Owner JWT | Full summary (all accounts + holdings) |
| GET | `/api/v1/household/mandate` | Owner JWT | Current investment mandate |
| POST | `/api/v1/household/mandates` | Owner JWT | Save new mandate |
| POST | `/api/v1/household/plans` | Owner JWT | Propose rebalance plan |
| GET | `/api/v1/household/plans` | Owner JWT | List plans (paginated) |
| GET | `/api/v1/household/plans/{id}` | Owner JWT | Specific plan |
| GET | `/api/v1/household/plans/{id}/receipt` | Owner JWT | Wealth plan receipt |

### Employer Plans (401K)
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/employer-plans/{id}/menu` | Owner JWT | Fund menu |
| GET | `/api/v1/employer-plans/{id}/elections` | Owner JWT | Current elections |
| POST | `/api/v1/employer-plans/{id}/comparisons` | Owner JWT | Compare keep/correct/catch-up/future-only |
| POST | `/api/v1/plan-imports/{import_id}/confirm` | Owner JWT | Confirm staged import |
| POST | `/api/v1/plan-comparisons/{id}/select` | Owner JWT | Select plan path (KEEP only) |
| GET | `/api/v1/plan-decisions/{id}/receipt` | Owner JWT | Plan decision receipt |

### Chat (Grounded Hermes AI)
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/threads` | Owner JWT | List threads (paginated) |
| POST | `/api/v1/threads` | Owner JWT | Create thread |
| GET | `/api/v1/threads/{id}` | Owner JWT | Thread |
| GET | `/api/v1/threads/{id}/messages` | Owner JWT | Messages (paginated) |
| POST | `/api/v1/threads/{id}/messages` | Owner JWT | Send question → Hermes response |
| GET | `/api/v1/decision-contexts/{kind}/{resourceId}` | Owner JWT | kind: REPLAY/WEALTH_PLAN/SIGNAL/TRADE_RECEIPT |
| POST | `/api/v1/decision-contexts/commentary` | Owner JWT | Hermes commentary (EXPLAIN_OUTCOME, EXPLAIN_EVIDENCE_GAPS, COMPARE_WITH_KEEP) |

### Strategies & Research
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/strategies` | Owner JWT | Strategy catalog |
| GET | `/api/v1/strategies/{id}` | Owner JWT | Strategy detail |
| GET | `/api/v1/strategies/{id}/reports` | Owner JWT | Research reports (paginated) |
| GET | `/api/v1/research-reports/{id}` | Owner JWT | Specific report |
| GET | `/api/v1/backtests/{id}` | Owner JWT | Backtest run |
| GET | `/api/v1/backtests/{id}/trace` | Owner JWT | Simulation trace |
| POST | `/api/v1/research/decision-replays` | Owner JWT | Evaluate household decision replay |
| GET | `/api/v1/research/decision-replays/{id}` | Owner JWT | Stored replay |
| GET | `/api/v1/research/decision-replays/{id}/verification` | Owner JWT | Hash verification |
| GET | `/api/v1/research/decision-replays/{id}/explanation` | Owner JWT | Human-readable explanation |

### Audit & Operations
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/audit/events` | Owner JWT | Last 100 audit events |
| GET | `/api/v1/audit/verification` | Owner JWT | Hash chain verification for sequence range |
| GET | `/api/v1/diagnostics` | Owner JWT | System component diagnostics |
| GET | `/api/v1/reconciliations` | Owner JWT | Paper sync reconciliation records |
| POST | `/api/v1/reconciliations` | Owner JWT | Request reconciliation (202 async) |
| GET | `/api/v1/reconciliations/{id}` | Owner JWT | Specific reconciliation |

### Live Data (SSE + Polling — Reader Key)
| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/live/account` | Equity, cash, buying_power, day P&L |
| GET | `/api/v1/live/positions` | Enriched positions + ORB DB context |
| GET | `/api/v1/live/worker-status` | Phase, session info, countdown, `session_pnl_usd`, `session_stats` (all 5 counters inline) |
| GET | `/api/v1/live/stream` | **SSE** — account + positions every interval seconds (2–30s) |
| GET | `/api/v1/live/orb/session` | Session summary: phase, stats counters (attempted / filled / stopped / target_hit), gross P&L |
| GET | `/api/v1/live/orb/trades` | Closed trades (entry/exit price, realized P&L, risk multiple R, hold duration minutes, exit reason: stopped/target_hit/eod) + open positions (ORB state, stop price) |
| GET | `/api/v1/live/orb/candidates` | All 20 frozen candidates: OR data, RVOL rank, intel tier (approved/doubtful/unranked), breakout occurred flag, current position state |

Rate limit: 30 req / 60s / IP on all `/live/*` endpoints.

### Intelligence Export (Reader Key)
| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/intelligence-export/capabilities` | Provenance verification |
| GET | `/api/v1/intelligence-export/sessions` | Past ORB sessions (up to 90) |
| GET | `/api/v1/intelligence-export/sessions/current` | Current session + lifecycle phase |
| GET | `/api/v1/intelligence-export/universe` | Pre-market universe for session |
| GET | `/api/v1/intelligence-export/snapshots` | Snapshot list |
| GET | `/api/v1/intelligence-export/snapshots/{id}` | Full snapshot payload |
| GET | `/api/v1/intelligence-export/executions` | Positions with lifecycle timestamps |
| GET | `/api/v1/intelligence-export/performance` | Closed trade P&L, win/loss |
| GET | `/api/v1/intelligence-export/decisions` | Intelligence attribution per signal |
| GET | `/api/v1/intelligence-export/signals` | All breakout signals + rejection reasons |
| GET | `/api/v1/intelligence-export/premarket-scan` | Raw TradingView scan candidates |
| GET | `/api/v1/intelligence-export/strategy-config` | Active strategy rule manifest |
| GET | `/api/v1/intelligence-export/aggregate-performance` | Cross-session P&L summary |
| GET | `/api/v1/intelligence-export/candidate-heat` | OR quality heatmap per candidate |
| GET | `/api/v1/intelligence-export/rejection-stats` | Rejection reason distribution |
| GET | `/api/v1/intelligence-export/intelligence-accuracy` | P&L by intelligence tier |

---

## alt-agi (`http://localhost:8090`)

Authentication: `Authorization: Bearer <ALT_AGI_API_TOKEN>` (skipped in dev when empty)

### Health
| Method | Path |
|---|---|
| GET | `/health` |

### Skills Registry
| Method | Path | Notes |
|---|---|---|
| GET | `/v1/skills` | 8 registered skill names and versions |
| GET | `/v1/skills/{name}` | Full SKILL.md content |

### Snapshots
| Method | Path | Notes |
|---|---|---|
| POST | `/v1/snapshots` | Publish observation snapshot |
| GET | `/v1/snapshots` | List with filters; paginated |
| GET | `/v1/snapshots/{id}` | Single snapshot |

### Intelligence Records
| Method | Path | Notes |
|---|---|---|
| POST | `/v1/intelligence` | Publish intelligence record |
| GET | `/v1/intelligence` | List (filters: skill_name, strategy_id, session_date, etc.) |
| GET | `/v1/intelligence/{id}` | Single record |
| GET | `/v1/intelligence/history` | Full audit trail (max 500) |
| GET | `/v1/intelligence/skill-coverage` | Per-skill run counts + timing (requires strategy_id) |
| GET | `/v1/intelligence/generating` | Active generation entries (TTL 120s) |

### Pre-Market Scan
| Method | Path | Notes |
|---|---|---|
| GET | `/v1/premarket-scan` | Today's scan candidates from PremktScanResult intelligence |

### Analytics (deterministic — no LLM)
| Method | Path | Notes |
|---|---|---|
| POST | `/v1/analytics/market` | Market regime features from return series + bars |
| POST | `/v1/analytics/ranking` | Rank candidates by weighted scoring |
| POST | `/v1/analytics/portfolio` | Portfolio exposure + concentration metrics |
| POST | `/v1/analytics/execution` | Execution quality (slippage, fill ratio) |
| POST | `/v1/analytics/performance` | Performance stats (Sortino, Calmar, VaR, GARCH) |

### Market Data Proxy (public — no key needed for most)
| Method | Path | Notes |
|---|---|---|
| GET | `/v1/market-data/daily` | Daily OHLCV from Yahoo Finance (cached 5min) |
| GET | `/v1/market-data/regime-inputs` | Pre-formatted SPY+QQQ+VIX inputs |
| GET | `/v1/market-data/sec-filings` | SEC EDGAR filings by symbol |
| GET | `/v1/market-data/news` | Financial news via Marketaux (requires MARKETAUX_API_TOKEN) |
| GET | `/v1/market-data/etf-flow` | Institutional ETF flows (71 ETFs, 1-day lag, free) |
| GET | `/v1/market-data/gap-scanner` | TradingView gap scanner |
| GET | `/v1/market-data/sector-uptrend` | % sector ETFs in confirmed uptrend (cached 5min) |

### Session Dashboard
| Method | Path | Notes |
|---|---|---|
| GET | `/v1/session/today` | Full dashboard: all 8 skills + pipeline + DB health (requires strategy_id) |
| GET | `/v1/session/history` | Same shape for past session_date |
| GET | `/v1/session/stream` | **SSE** — real-time intelligence events (requires strategy_id) |
| GET | `/v1/session/events/stats` | SSE bus stats (active_subscribers, etc.) |
| GET | `/v1/session/dates` | Session dates with records (for date picker) |

### Pipeline
| Method | Path | Notes |
|---|---|---|
| GET | `/v1/pipeline/status` | Enabled/running state, run history, config |
| POST | `/v1/pipeline/trigger` | Manually trigger deterministic pipeline |
| GET | `/v1/pipeline/runs` | Last 100 runs with per-step timing |

### Database Admin
| Method | Path | Notes |
|---|---|---|
| GET | `/v1/db/stats` | Row counts, file size, alert status |
| POST | `/v1/db/purge` | Purge expired data (dry_run=true by default) |
| POST | `/v1/db/checkpoint` | Force WAL flush |

### Experiments
| Method | Path | Notes |
|---|---|---|
| POST | `/v1/experiments` | Create experiment spec |
| GET | `/v1/experiments` | List experiment specs |
| GET | `/v1/experiments/{id}` | Spec + all results |
| POST | `/v1/experiments/{id}/results` | Add result (auto-runs compare + assess) |
