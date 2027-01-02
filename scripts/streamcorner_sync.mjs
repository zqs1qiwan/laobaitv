#!/usr/bin/env node
// Scrape streamcorner.cloud embed URLs into stream/stream.
// - Fixed channels: /stream/channels/<slug> -> first source embed_url
// - Live/current events: homepage cards -> event page -> first 3 source embed_urls
//
// Usage: node scripts/streamcorner_sync.mjs [--dry-run]

import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STREAM_FILE = path.join(ROOT, 'stream', 'stream');

const SITE = 'https://streamcorner.cloud';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const LOGO_BASE = 'https://logo.laobaitv.net/';
const GROUP_CHANNELS = 'StreamCorner';
const GROUP_EVENTS = 'StreamCorner 赛事';

const CHANNELS = [
  { slug: 'amc', logoName: 'AMC', name: 'AMC', logo: 'https://m.media-amazon.com/images/S/pv-target-images/c4526445da1e72faca3e5b485c490386d3d6857c9a8b440bd871afbac79eac6f._SL500_FMpng_.png' },
  { slug: 'cnn', logoName: 'CNN', name: 'CNN', logo: 'https://raw.githubusercontent.com/tv-logo/tv-logos/refs/heads/main/countries/united-states/cnn-us.png' },
  { slug: 'hbo-east', logoName: 'HBO', name: 'HBO EAST', logo: 'https://m.media-amazon.com/images/G/01/digital/video/Linear_Clean_Slate/HBO_EAST_WHITE_1920x1080_f._SL500_FMpng_.png' },
  { slug: 'hbo-hits', logoName: 'HBOHits', name: 'HBO HITS', logo: 'https://m.media-amazon.com/images/G/01/LCXO_Station_Logos/hbo_hits._SL500_FMpng_.png' },
  { slug: 'hbo-comedy', logoName: 'HBOCOMEDY', name: 'HBO Comedy', logo: 'https://m.media-amazon.com/images/G/01/digital/video/Linear_Clean_Slate/HBO_Comedy._SL500_FMpng_.png' },
  { slug: 'hbo-latino', name: 'HBO Latino', logo: 'https://m.media-amazon.com/images/G/01/digital/video/Linear_Clean_Slate/HBO_LAT._SL500_FMpng_.png' },
  { slug: 'hbo-drama', name: 'HBO DRAMA', logo: 'https://m.media-amazon.com/images/G/01/LCXO_Station_Logos/hbo_drama._SL500_FMpng_.png' },
  { slug: 'hbo-west', logoName: 'HBO', name: 'HBO WEST', logo: 'https://m.media-amazon.com/images/G/01/digital/video/Linear_Clean_Slate/HBO_WEST_WHITE_1920x1080_f._SL500_FMpng_.png' },
  { slug: 'hbo-zone', logoName: 'HBOZONE', name: 'HBO MOVIES', logo: 'https://m.media-amazon.com/images/G/01/LCXO_Station_Logos/hbo_movies._SL500_FMpng_.png' },
  { slug: 'nbc-knbc', logoName: 'WNBCNEWYORKNBCEAST', name: 'NBC (KNBC)', logo: 'https://raw.githubusercontent.com/tv-logo/tv-logos/refs/heads/main/countries/united-states/nbc-us.png' },
  { slug: 'nbcs-philadelphia', name: 'NBCS PHILADELPHIA', logo: 'https://raw.githubusercontent.com/tv-logo/tv-logos/refs/heads/main/countries/united-states/nbcsn-philadelphia-us.png' },
  { slug: 'premier-sports-1-uk', logoName: 'PREMIERSPORTS1', name: 'PREMIER SPORTS 1 UK', logo: 'https://raw.githubusercontent.com/tv-logo/tv-logos/refs/heads/main/countries/united-kingdom/premier-sports-1-uk.png' },
  { slug: 'premier-sports-2-uk', logoName: 'PREMIERSPORTS2', name: 'PREMIER SPORTS 2 UK', logo: 'https://raw.githubusercontent.com/tv-logo/tv-logos/refs/heads/main/countries/united-kingdom/premier-sports-2-uk.png' },
];

const BLOCKED_SCRIPTS = [/disable-devtool/i, /popa_corner_cloud/i, /jambalaya/i];
const MAX_EVENT_URLS = 12;

function attr(v) {
  return String(v).replace(/"/g, '&quot;');
}

function extinf({ id, name, logo, group }) {
  const parts = [`#EXTINF:-1 tvg-id="${attr(id)}"`, `tvg-name="${attr(name)}"`];
  if (logo) parts.push(`tvg-logo="${attr(logo)}"`);
  parts.push(`group-title="${attr(group)}"`);
  return `${parts.join(' ')},${name}`;
}

function channelEntry(ch, embedUrl) {
  const logo = ch.logoName ? LOGO_BASE + ch.logoName : ch.logo;
  return [
    extinf({ id: `sc-${ch.slug}`, name: ch.name, logo, group: GROUP_CHANNELS }),
    `webview://${embedUrl}`,
  ];
}

function eventEntry(card, sources) {
  const id = `sc-${card.href.replace(/^\/stream\//, '').replace(/\//g, '-')}`;
  const lines = [extinf({ id, name: card.title, logo: card.logo, group: GROUP_EVENTS })];
  for (const s of sources.slice(0, MAX_EVENT_URLS)) lines.push(`webview://${s.embed_url}`);
  return lines;
}

async function extractSources(page) {
  // Walk the React fiber tree and return every `sources` array item we can find.
  return page.evaluate(() => {
    const root = document.getElementById('root');
    if (!root) return [];
    const key = Object.keys(root).find((k) => k.startsWith('__reactContainer$'));
    if (!key) return [];
    const stack = [root[key]];
    const seen = new Set();
    const out = [];
    let guard = 0;
    while (stack.length && guard++ < 60000) {
      const f = stack.pop();
      if (!f || seen.has(f)) continue;
      seen.add(f);
      const p = f.memoizedProps;
      if (p && typeof p === 'object' && Array.isArray(p.sources)) {
        for (const s of p.sources) {
          if (
            s &&
            typeof s.embed_url === 'string' &&
            s.embed_url.startsWith('http') &&
            !out.some((o) => o.embed_url === s.embed_url)
          ) {
            out.push({ name: s.source_name || '', embed_url: s.embed_url });
          }
        }
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    return out;
  });
}

async function waitForSources(page, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const sources = await extractSources(page);
    if (sources.length) return sources;
    await page.waitForTimeout(500);
  }
  return [];
}

function replaceBlock(text, startMarker, endMarker, body) {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker);
  const block = `${startMarker}\n${body.join('\n')}\n${endMarker}`;
  if (start >= 0 && end > start) {
    return text.slice(0, start) + block + text.slice(end + endMarker.length);
  }
  const trimmed = text.replace(/\s+$/, '');
  return `${trimmed}\n\n${block}\n`;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const context = await browser.newContext({ userAgent: UA, locale: 'en-US', timezoneId: 'UTC' });
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (BLOCKED_SCRIPTS.some((re) => re.test(url))) return route.abort();
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);

  // 1) fixed 24/7 channels
  const channelLines = [];
  let channelOk = 0;
  for (const ch of CHANNELS) {
    try {
      await page.goto(`${SITE}/stream/channels/${ch.slug}`, { waitUntil: 'domcontentloaded' });
      const sources = await waitForSources(page);
      if (!sources.length) {
        console.error(`[channel] ${ch.slug}: no sources`);
        continue;
      }
      channelLines.push(...channelEntry(ch, sources[0].embed_url));
      channelOk += 1;
    } catch (err) {
      console.error(`[channel] ${ch.slug}: ${err.message}`);
    }
  }
  if (channelOk < CHANNELS.length) {
    console.error(`channels incomplete (${channelOk}/${CHANNELS.length}); keeping previous channel block`);
    channelLines.length = 0;
  }

  // 2) current events from homepage
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('a[href^="/stream/"]', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const cards = await page.evaluate(() =>
    [...document.querySelectorAll('a[href^="/stream/"]')].map((a) => ({
      href: a.getAttribute('href'),
      title: (a.querySelector('h3')?.textContent || '').trim(),
      league: [...a.querySelectorAll('p')].map((p) => p.textContent.trim()).filter(Boolean).join(' '),
      live: !!a.querySelector('.live-ribbon'),
      logo: a.querySelector('img')?.getAttribute('src') || '',
    }))
  );
  const seenHref = new Set();
  const uniqueCards = cards.filter((c) => {
    if (!c.href || !c.title || seenHref.has(c.href)) return false;
    if (/24\/7/i.test(c.league)) return false; // 24/7 stream, not a match
    seenHref.add(c.href);
    return true;
  });
  console.log(`homepage cards: ${uniqueCards.length}`);

  const eventLines = [];
  for (const card of uniqueCards) {
    try {
      await page.goto(`${SITE}${card.href}`, { waitUntil: 'domcontentloaded' });
      const sources = await waitForSources(page);
      if (!sources.length) {
        console.error(`[event] ${card.href}: no sources`);
        continue;
      }
      eventLines.push(...eventEntry(card, sources));
    } catch (err) {
      console.error(`[event] ${card.href}: ${err.message}`);
    }
  }

  await browser.close();

  if (!channelLines.length && !eventLines.length) {
    console.error('nothing scraped; leaving stream/stream untouched');
    process.exit(1);
  }

  const original = fs.readFileSync(STREAM_FILE, 'utf8');
  let updated = original;
  if (channelLines.length) {
    updated = replaceBlock(
      updated,
      '# >>> streamcorner-channels >>>',
      '# <<< streamcorner-channels <<<',
      [`# 24/7 channels (${channelLines.length / 2})`, ...channelLines]
    );
  }
  if (eventLines.length) {
    updated = replaceBlock(
      updated,
      '# >>> streamcorner-events >>>',
      '# <<< streamcorner-events <<<',
      [`# current events (auto-generated by scripts/streamcorner_sync.mjs)`, ...eventLines]
    );
  }

  if (dryRun) {
    console.log(updated);
    return;
  }
  if (updated === original) {
    console.log('no change');
    return;
  }
  fs.writeFileSync(STREAM_FILE, updated, 'utf8');
  const eventCount = eventLines.filter((l) => l.startsWith('#EXTINF')).length;
  console.log(`updated ${STREAM_FILE}: channels=${channelLines.length / 2} events=${eventCount}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
