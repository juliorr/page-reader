import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { looksBlocked } from './blocked.js';
import { normalizeUrl, selectLinks, slugify } from './links.js';

const USAGE = `Usage: ./read.sh <url> [<url>...] [options]

  --depth <n>      Levels of links to follow (default 0: only the given URLs)
  --max-links <n>  Maximum links followed per page (default 10)
  --match <regex>  Only follow links whose URL or text matches
  --all-sites      Also follow links to other sites
  --help           Show this help`;

const OUTPUT_ROOT = process.env.OUTPUT_DIR ?? 'output';
const PROFILE_DIR = process.env.PROFILE_DIR ?? 'profile';

function fail(message) {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(2);
}

function readOptions() {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        depth: { type: 'string', default: '0' },
        'max-links': { type: 'string', default: '10' },
        match: { type: 'string' },
        'all-sites': { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    });
  } catch (error) {
    fail(error.message);
  }
  const { values, positionals } = parsed;
  if (values.help) {
    console.log(USAGE);
    process.exit(0);
  }
  if (!positionals.length) fail('At least one URL is required.');

  const count = (name) => {
    if (!/^\d+$/.test(values[name])) fail(`--${name} must be a non-negative integer.`);
    return Number(values[name]);
  };
  let match;
  try {
    match = values.match ? new RegExp(values.match, 'i') : undefined;
  } catch (error) {
    fail(error.message);
  }
  const urls = positionals.map((raw) => normalizeUrl(raw) ?? fail(`Invalid URL: ${raw}`));
  return { urls, depth: count('depth'), maxLinks: count('max-links'), match, allSites: values['all-sites'] };
}

/** Scrolls down in steps so lazy content loads, with a cap for infinite feeds. */
async function scrollThrough(page) {
  for (let step = 0; step < 15; step++) {
    await page.mouse.wheel(0, 800);
    await page.waitForTimeout(250);
    const atBottom = await page.evaluate(
      () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 5,
    );
    if (atBottom) break;
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function readPage(context, url) {
  const page = await context.newPage();
  try {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    // Many sites never go idle, so this wait is best effort.
    await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {});
    await scrollThrough(page);
    const content = await page.evaluate(() => ({
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content ?? '',
      text: document.body?.innerText ?? '',
      structured: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent.trim()),
      links: [...document.querySelectorAll('a[href]')].map((a) => ({
        url: a.href,
        text: (a.innerText || a.getAttribute('aria-label') || a.title || '').replace(/\s+/g, ' ').trim(),
      })),
    }));
    const status = response?.status() ?? null;
    const blocked = looksBlocked({ status, title: content.title, text: content.text });
    const screenshot = await page.screenshot({ timeout: 15_000 }).catch(() => null);
    return { ...content, finalUrl: page.url(), status, blocked, screenshot };
  } finally {
    await page.close();
  }
}

function toMarkdown(url, result, links) {
  const parts = [
    `# ${result.title || url}`,
    [
      `- Requested: ${url}`,
      `- Final URL: ${result.finalUrl}`,
      `- HTTP status: ${result.status ?? 'unknown'}`,
      `- Possibly blocked: ${result.blocked ? 'YES' : 'no'}`,
      `- Read at: ${new Date().toISOString()}`,
    ].join('\n'),
  ];
  if (result.description) parts.push(`## Description\n\n${result.description}`);
  parts.push(`## Content\n\n${result.text.replace(/\n{3,}/g, '\n\n').trim()}`);
  if (result.structured.length) {
    parts.push(`## Structured data\n\n${result.structured.map((s) => `\`\`\`json\n${s}\n\`\`\``).join('\n\n')}`);
  }
  parts.push(`## Links (${links.length})\n\n${links.map((l) => `- ${l.text || '(no text)'}: ${l.url}`).join('\n')}`);
  return `${parts.join('\n\n')}\n`;
}

async function main() {
  const options = readOptions();
  const runName = new Date().toISOString().replace(/[:.]/g, '-');
  const runDir = path.join(OUTPUT_ROOT, runName);

  // read.sh allows one container at a time, so any existing lock is left over from a crash.
  for (const lock of ['SingletonLock', 'SingletonCookie', 'SingletonSocket']) {
    await rm(path.join(PROFILE_DIR, lock), { force: true });
  }
  const context = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: false,
    chromiumSandbox: true,
    viewport: { width: 1366, height: 768 },
    locale: process.env.READER_LOCALE ?? 'es-MX',
    timezoneId: process.env.READER_TIMEZONE ?? 'America/Mexico_City',
  });

  await mkdir(runDir, { recursive: true });

  const queue = options.urls.map((url) => ({ url, depth: 0, from: null }));
  const seen = new Set(options.urls);
  const pages = [];
  try {
    for (let i = 0; i < queue.length; i++) {
      const { url, depth, from } = queue[i];
      if (i > 0) await new Promise((r) => setTimeout(r, 1_000 + Math.random() * 1_500));
      const name = `${String(i + 1).padStart(3, '0')}-${slugify(url)}`;
      try {
        const result = await readPage(context, url);
        const links = selectLinks(result.links, { from: result.finalUrl, allSites: true });
        await writeFile(path.join(runDir, `${name}.md`), toMarkdown(url, result, links));
        if (result.screenshot) await writeFile(path.join(runDir, `${name}.png`), result.screenshot);
        pages.push({ url, from, depth, file: `${name}.md`, title: result.title, status: result.status, blocked: result.blocked });
        console.log(`${result.blocked ? 'BLOCKED?' : 'OK'} [${result.status}] ${url}\n   -> output/${runName}/${name}.md`);

        if (depth < options.depth && !result.blocked) {
          const next = selectLinks(links, { from: result.finalUrl, allSites: options.allSites, match: options.match })
            .filter((l) => !seen.has(l.url))
            .slice(0, options.maxLinks);
          for (const link of next) {
            seen.add(link.url);
            queue.push({ url: link.url, depth: depth + 1, from: url });
          }
        }
      } catch (error) {
        const message = error.message.split('\n')[0];
        pages.push({ url, from, depth, error: message });
        console.error(`ERROR ${url}\n   ${message}`);
      }
    }
  } finally {
    await context.close();
    await writeFile(path.join(runDir, 'index.json'), `${JSON.stringify(pages, null, 2)}\n`);
  }
  console.log(`\nIndex: output/${runName}/index.json`);
  if (pages.every((p) => p.error || p.blocked)) process.exitCode = 1;
}

await main();
