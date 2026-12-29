const TRACKING_PARAM = /^(utm_.*|gclid|fbclid|msclkid|mc_eid)$/i;

/** Returns a canonical http(s) URL, or null when the input cannot be visited. */
export function normalizeUrl(raw, base) {
  let url;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAM.test(key)) url.searchParams.delete(key);
  }
  return url.href;
}

const siteOf = (url) => new URL(url).host.replace(/^www\./, '');

export function selectLinks(links, { from, allSites = false, match } = {}) {
  const selected = new Map();
  for (const { url: raw, text } of links) {
    const url = normalizeUrl(raw, from);
    if (!url || selected.has(url)) continue;
    if (!allSites && siteOf(url) !== siteOf(from)) continue;
    if (match && !match.test(url) && !match.test(text)) continue;
    selected.set(url, { url, text });
  }
  return [...selected.values()];
}

export function slugify(raw) {
  const { host, pathname, search } = new URL(raw);
  return `${host.replace(/^www\./, '')}${pathname}${search}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 80)
    .replace(/^-|-$/g, '');
}
