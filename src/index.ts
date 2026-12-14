#!/usr/bin/env node
/**
 * asa - Amazon Scraper API CLI.
 *
 * Usage:
 *   asa product B09HN3Q81F             # scrape one product
 *   asa product B09HN3Q81F --domain de # specific marketplace
 *   asa product B09HN3Q81F --zip 10001 # delivery location (ZIP / postcode)
 *   asa search "wireless headphones"   # keyword search (--page N to paginate)
 *   asa offers B09HN3Q81F              # all sellers' offers for an ASIN
 *   asa bestsellers --category electronics   # Best Sellers chart page (50 ranks)
 *   asa categories                     # Best Sellers category ids (free)
 *   asa batch items.json               # batch submit from a local file
 *
 * Auth: reads API key from:
 *   - ASA_API_KEY environment variable (preferred)
 *   - ~/.asa/credentials (a file containing `api_key=asa_live_...`)
 *
 * Minimal by design - heavy lifting stays in the SDK.
 */
import { AmazonScraperAPI } from 'amazon-scraper-api-sdk';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const VERSION = '0.2.0';

function loadApiKey(): string | null {
  if (process.env.ASA_API_KEY) return process.env.ASA_API_KEY;
  try {
    const p = join(homedir(), '.asa', 'credentials');
    const raw = readFileSync(p, 'utf-8');
    const m = raw.match(/api_key\s*=\s*(.+)/);
    return m ? m[1].trim() : null;
  } catch {
    return null;
  }
}

function usage(): never {
  console.log(`asa v${VERSION} - Amazon Scraper API CLI

Usage:
  asa product <ASIN> [--domain com|de|co.uk|...] [--language en_US|de_DE|...] [--zip CODE]
  asa search <QUERY> [--domain com] [--sort best_match|price_asc|price_desc|avg_customer_review|newest] [--page N] [--zip CODE]
  asa offers <ASIN> [--domain com] [--page N | --all-pages [--max-pages 1-10]] [--condition new|used] [--prime-only] [--zip CODE]
  asa bestsellers [--domain com] [--list best_sellers|new_releases] [--category ID|SLUG|URL] [--page 1|2] [--country XX]
  asa categories [--domain com] [--list best_sellers|new_releases] [--category ID|SLUG] [--country XX]
  asa batch <FILE.json> [--endpoint amazon.product|amazon.search|amazon.offers|amazon.bestsellers] [--webhook https://...]
  asa batch-status <BATCH_ID>
  asa --version

--zip (alias --zip-code) sets the delivery location: a US ZIP (10001), UK postcode
("SW1A 1AA"), DE PLZ (10115) and more. Prices, Buy Box, stock and delivery dates
are returned as a shopper there sees them. No extra credits.

Cost: 5 credits per successful request (offers: per page returned; a partial
Best Sellers page is free). categories is free. Failed requests cost 0.

Output is JSON on stdout; errors go to stderr with exit code 1.

Auth (set ONE of these):
  ASA_API_KEY=asa_live_...  (env var, preferred)
  ~/.asa/credentials        (file format: api_key=asa_live_...)

Docs: https://amazonscraperapi.com/docs`);
  process.exit(0);
}

const args = process.argv.slice(2);
if (args.length === 0 || args[0] === '--help' || args[0] === '-h') usage();
if (args[0] === '--version' || args[0] === '-v') {
  console.log(VERSION);
  process.exit(0);
}

const apiKey = loadApiKey();
if (!apiKey) {
  console.error('error: no API key found. Set ASA_API_KEY env var or create ~/.asa/credentials');
  console.error('Get a key at https://app.amazonscraperapi.com');
  process.exit(1);
}

// ASA_BASE_URL overrides the API host (for testing against a local server).
const client = new AmazonScraperAPI(apiKey, process.env.ASA_BASE_URL ? { baseUrl: process.env.ASA_BASE_URL } : {});

function arg(flag: string, fallback?: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1) return fallback;
  return args[idx + 1];
}

function flag(name: string): boolean {
  return args.includes(name);
}

function num(name: string): number | undefined {
  const v = arg(name);
  return v === undefined ? undefined : Number(v);
}

function zip(): string | undefined {
  return arg('--zip') ?? arg('--zip-code');
}

async function main() {
  const cmd = args[0];
  try {
    switch (cmd) {
      case 'product': {
        const q = args[1];
        if (!q) { console.error('error: ASIN required'); process.exit(1); }
        const r = await client.product({
          query: q,
          domain: (arg('--domain') ?? 'com') as any,
          language: arg('--language'),
          zip_code: zip(),
        });
        console.log(JSON.stringify(r, null, 2));
        break;
      }
      case 'search': {
        const q = args[1];
        if (!q) { console.error('error: query required'); process.exit(1); }
        const r = await client.search({
          query: q,
          domain: (arg('--domain') ?? 'com') as any,
          sort_by: arg('--sort') as any,
          start_page: num('--page'),
          zip_code: zip(),
        });
        console.log(JSON.stringify(r, null, 2));
        break;
      }
      case 'offers': {
        const q = args[1];
        if (!q) { console.error('error: ASIN required'); process.exit(1); }
        const r = await client.offers({
          query: q,
          domain: (arg('--domain') ?? 'com') as any,
          page: num('--page'),
          all_pages: flag('--all-pages') ? true : undefined,
          max_pages: num('--max-pages'),
          condition: arg('--condition') as any,
          prime_only: flag('--prime-only') ? true : undefined,
          zip_code: zip(),
        });
        console.log(JSON.stringify(r, null, 2));
        break;
      }
      case 'bestsellers': {
        const r = await client.bestsellers({
          domain: (arg('--domain') ?? 'com') as any,
          list: arg('--list') as any,
          category: arg('--category'),
          page: num('--page') as any,
          country: arg('--country'),
        });
        console.log(JSON.stringify(r, null, 2));
        break;
      }
      case 'categories': {
        const r = await client.bestsellerCategories({
          domain: (arg('--domain') ?? 'com') as any,
          list: arg('--list') as any,
          category: arg('--category'),
          country: arg('--country'),
        });
        console.log(JSON.stringify(r, null, 2));
        break;
      }
      case 'batch': {
        const file = args[1];
        if (!file) { console.error('error: JSON file path required'); process.exit(1); }
        const items = JSON.parse(readFileSync(file, 'utf-8'));
        const r = await client.createBatch({
          endpoint: (arg('--endpoint') ?? 'amazon.product') as any,
          items,
          webhook_url: arg('--webhook'),
        });
        console.log(JSON.stringify(r, null, 2));
        break;
      }
      case 'batch-status': {
        const id = args[1];
        if (!id) { console.error('error: batch id required'); process.exit(1); }
        const r = await client.getBatch(id);
        console.log(JSON.stringify(r, null, 2));
        break;
      }
      default:
        console.error(`unknown command: ${cmd}`);
        usage();
    }
  } catch (e: any) {
    console.error(`error: ${e.message}`);
    if (e.body) console.error(JSON.stringify(e.body, null, 2));
    process.exit(1);
  }
}

main();
