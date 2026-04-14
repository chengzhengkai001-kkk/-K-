# Quant Minute Lab

Quant Minute Lab is a browser-based intraday research tool for minute-level US equity data.

Instead of reading screenshots, this version accepts CSV files with minute OHLCV bars, runs a deterministic opening-range breakout strategy, and returns:

- the latest `BUY`, `SELL`, or `WATCH` signal
- backtest performance metrics
- a price-context chart with VWAP and EMAs
- an equity curve
- the most recent 100 trades

## Supported CSV formats

Preferred:

```csv
timestamp,open,high,low,close,volume
2026-01-02 09:30:00,220.12,221.08,219.84,220.95,845120
```

Also supported:

```csv
date,time,open,high,low,close,volume
2026-01-02,09:30:00,220.12,221.08,219.84,220.95,845120
```

## Current strategy

The engine runs a single, explicit strategy:

- Opening Range Breakout
- VWAP filter
- EMA fast / EMA slow trend filter
- volume-ratio confirmation
- ATR-informed stop placement
- risk-based position sizing
- stop, target, trend exit, and session-close exit handling

## Run locally

1. Set the port if needed:

```powershell
$env:PORT="3000"
```

2. Start the site:

```powershell
node .\server.js
```

3. Open:

```text
http://localhost:3000
```

## Deploy on Render

This repo now includes `render.yaml` and a health check endpoint at `/healthz`.

Typical flow:

1. Push this project to GitHub.
2. In Render, create a new Blueprint or Web Service from that repo.
3. Deploy with:
   - build command: `npm install`
   - start command: `npm start`
4. Render will assign a public `onrender.com` URL.
5. If needed, bind your own domain in Render after the first deploy.

## Notes

- Entries happen at the close of the trigger bar.
- If both stop and target touch within the same bar, the backtest assumes the stop hits first.
- The app does not model slippage, fees, borrow availability, or portfolio-level risk controls.
- This is a research tool, not production trading infrastructure.

## Files

- `server.js`: HTTP server and API route
- `src/quant-engine.js`: CSV parser, indicators, signal logic, and backtest engine
- `public/index.html`: page layout
- `public/app.js`: client workflow and chart rendering
- `public/styles.css`: UI styling
- `public/sample-format.csv`: format example
