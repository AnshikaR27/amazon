# Pooja Dry Fruit — Seller Dashboard

Next.js app for managing Pooja's Amazon India dry fruit store.

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Create .env.local and add your Anthropic API key
cp .env.local.example .env.local
# Edit .env.local and paste your key

# 3. Run dev server
npm run dev
# Open http://localhost:3000
```

## Pages

| Page | Route | Description |
|---|---|---|
| Home | `/` | Dashboard with links to all tools |
| Pricing | `/pricing` | Launch & steady price calculator with full fee breakdown |
| Title AI | `/title-generator` | AI-generated Amazon titles (3 options per product) |
| Listing Scanner | `/listing-generator` | Photo of packet → complete Amazon listing |
| Meri Kamai | `/meri-kamai` | What to charge mama — 3 payment models |

## Market Prices

Put your scraped `market_prices.json` file in the `/public` folder. The pricing tool loads it automatically. Without it, estimated fallback prices are used.

## Deploying to Vercel

```bash
npm install -g vercel
vercel
# Follow prompts, add ANTHROPIC_API_KEY in Vercel dashboard
```
