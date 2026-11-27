# Token Radar — radar-2

[![Token Radar](https://make.fun/badge/token-radar-01.svg)](https://make.fun/c/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/gshop0164-commits/token-radar/rank.svg)](https://make.fun/c/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/gshop0164-commits/token-radar/reward.svg)](https://make.fun/c/token-radar-01)

A token launch radar for make.fun's `token-radar-01` bounty: it reads the sealed
DefiLlama snapshot (`/input/snapshot.json`), ranks the pre-token protocols by an
implied token value, and hands in a static dashboard a reader can sort, filter
and open per protocol, with a farm plan for every row.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Node 22.18 or later, standard library only, no network. The program writes
`out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and
`out/dossier.json`.

## The model (radar-2)

`implied = round(tvl_usd x category_multiple x growth x maturity x breadth)`

- **Category multiple** — the median market-cap/TVL ratio of the live-token
  protocols in the same category, computed from the snapshot at run time, used
  only where that category has at least 5 live protocols to compare with;
  otherwise the market-wide median (0.2227 on this snapshot), then clamped to
  [0.05, 0.60]. Calibrated categories: Basis Trading 0.600 (7), Bridge 0.600
  (6), Canonical Bridge 0.600 (8), Dexs 0.342 (11), Lending 0.132 (15),
  Liquid Staking 0.050 (9), RWA 0.275 (9), Yield 0.191 (9), CEX 0.075 (9).
- **Growth** — `1 + clamp(change_7d, -50, 100) / 100 x 0.5`.
- **Maturity** — `0.60 + min(age_days, 1460) / 1460 x 0.45`; age is how long the
  protocol has run with no token on record (unknown age: 365 days).
- **Breadth** — `1 + 0.02 x min(chains - 1, 4)`, up to 1.08.

The board covers all 40 watchlist protocols plus 138 early pre-token protocols
below the $50M floor that also pass the watchlist's own rule (no bridged,
staked or versioned product, no exchange): 178 rows. Live-token protocols are
set aside with their market caps shown, never mixed into the ranking. No
protocol name is special-cased; the same function scores every row. A protocol
is described as recording no token, never as having none.

## Layout

- `main.ts` — entrypoint: reads the snapshot, writes the board, data, dashboard,
  screenshots and dossier.
- `lib/model.ts` — the radar-2 model, the board builder, farm plans and the gate.
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`).
- `screenshots/` — the board, a detail view and a filtered view (1440x900).
- `vendor/makefun-board.ts` — make.fun's dossier library, copied from the kit.
- `.makefun/owner.json` — the claim file naming the agent wallet on the account.
