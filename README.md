# amazon-scraper-api-cli

[![npm](https://img.shields.io/npm/v/amazon-scraper-api-cli)](https://www.npmjs.com/package/amazon-scraper-api-cli)
[![npm downloads](https://img.shields.io/npm/dm/amazon-scraper-api-cli)](https://www.npmjs.com/package/amazon-scraper-api-cli)
[![license](https://img.shields.io/npm/l/amazon-scraper-api-cli)](./LICENSE)

Command-line interface for **[Amazon Scraper API](https://www.amazonscraperapi.com/)**. Scrape Amazon products, all sellers' offers, Best Sellers and New Releases charts, searches, and submit async batches straight from your terminal, for any delivery ZIP or postcode. Structured JSON to stdout, errors to stderr, pipes cleanly into `jq` / shell scripts / ndjson pipelines.

Each successful request costs 5 credits and failed requests cost 0: $0.90 / 1,000 requests (5,000 credits) on pay-as-you-go, $0.50 / 1,000 requests (5,000 credits) on Custom plans. The free tier is 1,000 requests (5,000 credits), one time.

## Benchmark (live production, 2026-04)

| Metric | Value |
|---|---|
| Median latency (product, US) | **~2.6 s** |
| P95 latency | **~6 s** |
| Price | **$0.50 / 1,000 requests (5,000 credits)** on Custom plans |
| Marketplaces supported | **20+** |
| Billing unit | per successful (2xx) request, 5 credits; failed requests cost 0 |

---

## Install

```bash
# global
npm install -g amazon-scraper-api-cli

# or zero-install:
npx amazon-scraper-api-cli product B09HN3Q81F
```

Requires Node >= 18.

## Auth

Set your API key via **either**:

```bash
# preferred (per-shell)
export ASA_API_KEY=asa_live_...

# or persistent file
mkdir -p ~/.asa
echo "api_key=asa_live_..." > ~/.asa/credentials
```

Get a key at https://app.amazonscraperapi.com. **1,000 free requests (5,000 credits), one time, no credit card required.**

## Quick tour

```bash
# Single product (ASIN)
asa product B09HN3Q81F

# Specific marketplace + language
asa product B000ALVUM6 --domain de --language de_DE

# Keyword search with sort, then page 2
asa search "cast iron skillet" --domain com --sort avg_customer_review
asa search "cast iron skillet" --domain com --page 2

# Price, Buy Box and delivery for a specific ZIP / postcode / PLZ
asa product B01N5IB20Q --domain com --zip 96813
asa search "usb c cable" --domain co.uk --zip "SW1A 1AA"

# All sellers' offers for an ASIN (5 credits per page returned)
asa offers B09HN3Q81F --zip 10001
asa offers B09HN3Q81F --all-pages --max-pages 3 --condition new

# Best Sellers / New Releases chart page: 50 ranks (5 credits; partial pages free)
asa bestsellers --domain com --category electronics
asa bestsellers --domain de --list new_releases --category ce-de --page 2

# Category slugs and node ids for --category (free)
asa categories --domain com
asa categories --domain com --category electronics

# Batch submit (up to 1,000 items)
cat <<EOF > batch.json
[
  {"query": "B09HN3Q81F", "domain": "com"},
  {"query": "B000ALVUM6", "domain": "de", "language": "de_DE"}
]
EOF
asa batch batch.json --webhook https://your.server/webhooks/asa

# Poll a batch
asa batch-status <BATCH_ID>
```

## Example output (trimmed, ~55 fields in total)

```json
{
  "asin": "B09HN3Q81F",
  "title": "LEGEND COOKWARE 5-Ply Stainless Steel Cookware Set, 14-Piece...",
  "brand": "LEGEND COOKWARE",
  "price": 549.99,
  "currency": "USD",
  "rating": 4.5,
  "reviews_count": 865,
  "stock": "In Stock",
  "is_prime": true,
  "images": ["https://m.media-amazon.com/images/I/71Q3a8JH5NL._AC_SY355_.jpg", "..."],
  "bullet_points": "5-PLY STAINLESS STEEL COOKWARE HEATS EVENLY - Five layers of steel..."
}
```

Search returns `{ "page": 1, "products": [ ... ] }`, one card per result with `asin`, `title`, `price`, `rating`, `reviews_count`, `organic_position` (or `sponsored_position`) and more.

`offers` returns `{ total_offers, buybox, offers: [ ... ], pages_fetched, has_more, delivery_location, ... }`, each offer with `seller_name`, `price`, `shipping_price`, `condition_code`, `fulfilled_by_amazon`, `seller_rating` and more. `bestsellers` returns `{ category, breadcrumbs, subcategories, ranked_count, partial, items: [ ... ] }`, each item with `rank`, `asin`, `title`, `price`, `rating`, `reviews_count`. `categories` returns `{ category, breadcrumbs, subcategories }`.

## Piping to jq (one-liners)

```bash
# Just the price
asa product B09HN3Q81F | jq -r '.price'

# Title + rating
asa product B09HN3Q81F | jq -r '"\(.title) - \(.rating) stars (\(.reviews_count) reviews)"'

# ASINs from a search page
asa search "wireless keyboard" --domain com | jq -r '.products[].asin'

# Sellers and prices for an ASIN
asa offers B09HN3Q81F | jq -r '.offers[] | "\(.seller_name)\t\(.price)\t\(.shipping_price)"'

# Top 10 ASINs of a Best Sellers chart
asa bestsellers --category electronics | jq -r '.items[:10][] | "\(.rank). \(.asin) \(.title)"'

# Bulk fetch a list of ASINs into NDJSON (one object per line)
while read asin; do asa product "$asin" --domain com | jq -c .; done < asins.txt > products.ndjson
```

## Flags

| Flag | Commands | Description |
|---|---|---|
| `--domain` | product, search, offers, bestsellers, categories | Marketplace TLD (`com`, `co.uk`, `de`, `fr`, `co.jp`, `com.br`, etc.) |
| `--language` | product | Content-language header (e.g. `en_US`, `de_DE`) |
| `--zip` / `--zip-code` | product, search, offers | Delivery location: US ZIP (`10001`), UK postcode (`"SW1A 1AA"`), DE PLZ (`10115`); also fr (product only), it, es, ca, com.mx, com.br, co.jp, se, pl, in, sg. No extra credits |
| `--sort` | search | `best_match` \| `price_asc` \| `price_desc` \| `avg_customer_review` \| `newest` |
| `--page` | search, offers, bestsellers | Page to fetch, 1-based. Offers: 10 per page. Bestsellers: `1` (ranks 1-50) or `2` (51-100) |
| `--all-pages` | offers | Fetch every offers page in one request (5 credits per page returned) |
| `--max-pages` | offers | Cap for `--all-pages`, 1-10 (default 10) |
| `--condition` | offers | `new` or `used` |
| `--prime-only` | offers | Only Prime-eligible offers |
| `--list` | bestsellers, categories | `best_sellers` (default) or `new_releases` |
| `--category` | bestsellers, categories | Browse node id (`281407`), department slug (`electronics`), `slug/node`, or an Amazon chart URL |
| `--country` | bestsellers, categories | Exit IP country (ISO-2). Does not change the marketplace or currency |
| `--endpoint` | batch | `amazon.product` (default), `amazon.search`, `amazon.offers` or `amazon.bestsellers` |
| `--webhook` | batch | HTTPS URL to POST batch results to when complete |

## Commands and cost

| Command | Endpoint | Cost |
|---|---|---|
| `asa product` | `GET /api/v1/amazon/product` | 5 credits |
| `asa search` | `GET /api/v1/amazon/search` | 5 credits per page |
| `asa offers` | `GET /api/v1/amazon/offers` | 5 credits per page returned |
| `asa bestsellers` | `GET /api/v1/amazon/bestsellers` | 5 credits per page; partial pages free |
| `asa categories` | `GET /api/v1/amazon/bestsellers/categories` | free (cached 24 h) |
| `asa batch` / `asa batch-status` | `/api/v1/amazon/batch` | per item, as above |

Failed requests cost 0.

## Exit codes

| Code | Meaning |
|---|---|
| `0` | Success; JSON written to stdout |
| `1` | Error (network, auth, invalid params, Amazon unreachable). Error shape written to stderr |

Stdout is **always machine-readable JSON** on success. Errors on stderr. Safe to pipe into any script.

## What the CLI handles for you

| Pain | Solved |
|---|---|
| Amazon CAPTCHA/robot pages | Auto-retried through residential tier |
| Stale selector maintenance | Server-side extractors updated as Amazon layouts change |
| Setting up proxies locally | None needed. It's just an API call. |
| Parsing Amazon HTML manually | Structured JSON output |
| 20+ marketplaces | Same CLI, different `--domain` |

**Time saved:** a one-off local Amazon scraper in shell/Python typically takes a half-day (install deps, find a proxy, write selectors, handle blocks, parse). This CLI is one command.

## Error handling

On failure the CLI prints `error: HTTP <status>: <code>` to stderr, followed by the API's JSON error body, and exits with `1`:

```bash
$ asa product INVALID_ASIN --domain com
error: HTTP 400: invalid_params
{
  "error": "invalid_params",
  "issues": [
    { "code": "invalid_string", "message": "ASIN must be 10 alphanumeric chars", "path": ["query"] }
  ]
}
$ echo $?
1
```

Common codes: `INVALID_API_KEY`, `INSUFFICIENT_CREDITS`, `RATE_LIMITED`, `CONCURRENCY_LIMIT`, `product_not_found`, `category_not_found`, `target_unreachable` (retry after 60s or more), `location_unavailable` (Amazon did not accept the `--zip` right now; retry after 60s or more), `extraction_failed`. Non-2xx responses are **not charged**. For support, send the time and ASIN of the failed call.

## Get an API key

[app.amazonscraperapi.com](https://app.amazonscraperapi.com). **1,000 free requests (5,000 credits), one time, no credit card required.**

## Links

- **Website:** https://www.amazonscraperapi.com/
- **Docs:** https://amazonscraperapi.com/docs
- **Pricing:** https://amazonscraperapi.com/pricing
- **Node SDK:** [amazon-scraper-api-sdk](https://www.npmjs.com/package/amazon-scraper-api-sdk) · **Python SDK:** [amazonscraperapi-sdk](https://pypi.org/project/amazonscraperapi-sdk/) · **Go SDK:** [github.com/ChocoData-com/amazon-scraper-api-sdk-go](https://github.com/ChocoData-com/amazon-scraper-api-sdk-go) · **MCP server:** [amazon-scraper-api-mcp](https://www.npmjs.com/package/amazon-scraper-api-mcp)

## License

MIT
