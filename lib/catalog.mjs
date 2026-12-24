// The public PlantMorph catalogue (https://plantmorph.com/catalog.json): fetching it, searching it, resolving a
// species. Pure functions apart from fetchCatalog, so they can be tested without the network.

export const DEFAULT_SITE = 'https://plantmorph.com';
export const GROUPS = ['trees', 'shrubs', 'perennials', 'grasses', 'groundcovers', 'climbers'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Lower case, no accents, hyphens and underscores as spaces: "Érable_palmé" and "erable palme" match. */
export const fold = text => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[_\-'’‘]+/g, ' ').trim();

/** The species id as the catalogue writes it (underscores), from an id or a URL slug (hyphens). */
export const toId = text => String(text ?? '').trim().toLowerCase().replace(/-/g, '_');

/** Month number 1–12 from "6", "june", "jun" or "juin". */
export function parseMonth(value) {
  const text = fold(value);
  if (/^\d{1,2}$/.test(text) && +text >= 1 && +text <= 12) return +text;
  const fr = ['janv', 'fevr', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];
  const en = MONTHS.findIndex(m => text.startsWith(m));
  if (en >= 0) return en + 1;
  const f = fr.findIndex(m => text.startsWith(m) || m.startsWith(text) && text.length >= 3);
  return f >= 0 ? f + 1 : null;
}

const haystack = s => fold([s.id, s.taxon, s.cultivar, s.name_fr, s.family, ...(s.synonyms ?? []), s.stratum, s.group, s.foliage].join(' '));

// English names (names_en), ranked as on the public MCP server. A word matches from its start: "apple" does not find "maple".
const englishTokens = s => fold((s.names_en ?? []).join(' ')).split(/\s+/).filter(Boolean);
const singular = word => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word);
const matchesWords = (s, words) => {
  const text = haystack(s), english = englishTokens(s);
  return words.every(w => text.includes(w) || english.some(token => token.startsWith(singular(w))));
};
/** 3: the whole name; 2: its first or last words ("oak" for "Cork oak", not "Oak-leaved hydrangea"); otherwise 0. */
const englishScore = (s, words) => {
  const phrase = words.map(singular).join(' ');
  const names = (s.names_en ?? []).map(name => fold(name.replaceAll('-', '')).split(/\s+/).map(singular).join(' '));
  return Math.max(0, ...names.map(name => (name === phrase ? 3 : name.startsWith(`${phrase} `) || name.endsWith(` ${phrase}`) ? 2 : 0)));
};

/**
 * Species matching every word and every filter, best first: an exact taxon or name ranks above a word found
 * somewhere in the record, and a botanical or French name above an English one.
 * Filters: group, month (flowering), maxHeight, maxWidth (metres, measured model), pack.
 */
export function search(catalog, query, filters = {}) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const phrase = words.join(' ');
  const pack = filters.pack ? catalog.packs?.find(p => p.id === filters.pack) : null;
  if (filters.pack && !pack) throw new UsageError(`Unknown pack "${filters.pack}". Packs: ${(catalog.packs ?? []).map(p => p.id).join(', ')}.`);
  if (filters.group && !GROUPS.includes(filters.group)) throw new UsageError(`Unknown type "${filters.group}". Types: ${GROUPS.join(', ')}.`);
  const rows = [];
  for (const s of catalog.species) {
    if (!matchesWords(s, words)) continue;
    if (filters.group && s.group !== filters.group) continue;
    if (filters.month && !(s.flowering_months ?? []).includes(filters.month)) continue;
    if (filters.maxHeight !== undefined && !(s.size_m?.height <= filters.maxHeight)) continue;
    if (filters.maxWidth !== undefined && !(s.size_m?.width <= filters.maxWidth)) continue;
    if (pack && !pack.species.includes(s.id)) continue;
    const names = [s.taxon, s.name_fr, s.cultivar && `${s.taxon} ${s.cultivar}`].filter(Boolean).map(fold);
    const known = names.includes(phrase) || fold(s.id) === phrase ? 3.5 : names.some(n => n.startsWith(phrase)) ? 2.5 : 1;
    rows.push({ s, score: !phrase ? 0 : Math.max(known, englishScore(s, words)) });
  }
  return rows.sort((a, b) => b.score - a.score || fold(a.s.taxon).localeCompare(fold(b.s.taxon))).map(r => r.s);
}

/** One species from an id (with hyphens or underscores) or from words; several candidates are returned as such. */
export function resolve(catalog, idOrWords) {
  const id = toId(idOrWords);
  const exact = catalog.species.find(s => s.id === id);
  if (exact) return { species: exact, candidates: [exact] };
  const candidates = search(catalog, idOrWords);
  const best = candidates.filter(s => fold(s.taxon) === fold(idOrWords) || fold(s.name_fr) === fold(idOrWords));
  if (best.length === 1) return { species: best[0], candidates };
  // An English name settles it only if no botanical or French name did, and if one species alone carries it.
  const words = fold(idOrWords).split(/\s+/).filter(Boolean), english = best.length ? [] : candidates.filter(s => englishScore(s, words) === 3);
  if (english.length === 1) return { species: english[0], candidates };
  return { species: candidates.length === 1 ? candidates[0] : null, candidates };
}

export class UsageError extends Error {}

/** Fetches catalog.json; `fetchImpl` is the global fetch unless a test passes another. */
export async function fetchCatalog(site, { userAgent, fetchImpl = fetch } = {}) {
  const url = `${site.replace(/\/$/, '')}/catalog.json`;
  const response = await fetchImpl(url, { headers: { 'User-Agent': userAgent, Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Could not read the catalogue (${url}: HTTP ${response.status}).`);
  const catalog = await response.json();
  if (!Array.isArray(catalog?.species)) throw new Error(`Unexpected catalogue format at ${url}.`);
  return catalog;
}

/** Botanical name with its cultivar, once: some taxa already carry it ("Lavandula angustifolia 'Hidcote'"). */
export const displayName = s => (s.cultivar && !fold(s.taxon).includes(fold(s.cultivar)) ? `${s.taxon} '${s.cultivar}'` : s.taxon);

/** One line per species, for the terminal. */
export function line(s) {
  const name = displayName(s);
  const size = s.size_m ? `${s.size_m.height} m × ${s.size_m.width} m` : 'size not measured';
  const flag = s.status?.level === 'knowledge' ? '  (not botanically validated)' : '';
  return `${s.id.replace(/_/g, '-').padEnd(34)} ${name} · ${[s.names_en?.[0], s.name_fr].filter(Boolean).join(' · ')} · ${s.group} · ${size}${flag}`;
}
