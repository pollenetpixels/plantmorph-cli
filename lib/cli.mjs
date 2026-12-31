// plantmorph: find a real plant species at real scale and put its free 3D model in your project.
// Nothing waits for a person: no prompt, ever. Exit codes: 0 done, 1 failed, 2 bad usage or more than one match,
// 3 needs PlantMorph Pro.
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_SITE, GROUPS, UsageError, displayName, fetchCatalog, line, parseMonth, resolve, search } from './catalog.mjs';

export const VERSION = '0.1.4';
export const EXIT = Object.freeze({ done: 0, failed: 1, usage: 2, pro: 3 });
const USER_AGENT = `plantmorph-cli/${VERSION} (+https://github.com/pollenetpixels/plantmorph-cli)`;
const PRO_FORMATS = ['skp', 'fbx', 'obj', 'usdz', 'dxf', 'svg'];
const PRO_URL = 'https://plantmorph.com/offres';
const LICENCE_URL = 'https://plantmorph.com/conditions-beta';
const LICENCE = `free for personal and commercial projects, handing the project to a client included; a site or an app may host the models its scene shows; do not sell, share or re-host the file itself (${LICENCE_URL})`;

const HELP = `plantmorph ${VERSION}: free 3D plants at real scale for landscape design

Usage
  plantmorph search <words>      Find species (botanical, English or French name, family, synonym)
  plantmorph add <id or words>   Save the free Éco GLB of one species in your project
  plantmorph info <id>           Sheet of one species: size, flowering, status, credit line
  plantmorph packs               Selections by type of project

Options
  --type <t>        ${GROUPS.join(', ')}
  --flowering <m>   In flower that month (6, june, juin)
  --max-height <m>  Measured model at most this tall (metres)
  --max-width <m>   Measured model at most this wide (metres)
  --pack <id>       Only the species of one pack
  --limit <n>       Search results, 1 to 200 (default 10)
  --dir <path>      Where to save. Default public/models if there is a public folder, otherwise models
  --first           Take the best match instead of listing the candidates
  --force           Replace a file that is already there
  --json            Machine-readable output

Rules for agents
  Real scale: metres, y up, origin at the collar. Never rescale a plant; a smaller plant is another growth stage.
  Never substitute a species: if it is missing, say so (https://github.com/pollenetpixels/plantmorph-catalog/issues).
  Licence of the free Éco model: ${LICENCE}.
  Take the plants the project needs: collecting the catalogue in bulk is not allowed, nor is using the models to create or train a 3D model generator.
  Please keep the credit line with the project.

Exit codes: 0 done, 1 failed, 2 bad usage or several matches, 3 needs PlantMorph Pro.`;

/** Arguments into { command, words, options }; unknown options are an error, never ignored. */
export function parseArgs(argv) {
  const flags = new Set(['first', 'force', 'json', 'help', 'version']);
  const values = new Set(['type', 'flowering', 'max-height', 'max-width', 'pack', 'limit', 'dir', 'format', 'season', 'quality']);
  const options = {}, words = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h') { options.help = true; continue; }
    if (arg === '-v') { options.version = true; continue; }
    if (!arg.startsWith('--')) { words.push(arg); continue; }
    const [name, inline] = arg.slice(2).split(/=(.*)/s);
    if (flags.has(name)) options[name] = true;
    else if (values.has(name)) {
      const value = inline ?? argv[++i];
      if (value === undefined || value.startsWith('--')) throw new UsageError(`--${name} needs a value.`);
      options[name] = value;
    } else throw new UsageError(`Unknown option --${name}. See plantmorph --help.`);
  }
  return { command: words.shift() ?? null, words, options };
}

const number = (value, name) => {
  if (value === undefined) return undefined;
  const n = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) throw new UsageError(`--${name} must be a positive number of metres.`);
  return n;
};

function filtersOf(options) {
  const month = options.flowering !== undefined ? parseMonth(options.flowering) : undefined;
  if (options.flowering !== undefined && !month) throw new UsageError(`--flowering: unknown month "${options.flowering}".`);
  return { group: options.type, month, maxHeight: number(options['max-height'], 'max-height'), maxWidth: number(options['max-width'], 'max-width'), pack: options.pack };
}

const card = s => ({
  id: s.id, taxon: s.taxon, cultivar: s.cultivar ?? null, name_fr: s.name_fr, name_en: s.names_en?.[0] ?? null, family: s.family, type: s.group,
  size_m: s.size_m ?? null, flowering_months: s.flowering_months ?? [], status: s.status?.level ?? null,
  status_label: s.status?.label ?? null, page: s.page, model_url: s.model_url, licence: s.licence ?? null, licence_url: LICENCE_URL, credit: s.credit ?? null
});

/** Where `add` saves: --dir, else public/models in a web project, else models. */
export const defaultDir = cwd => (existsSync(path.join(cwd, 'public')) ? path.join('public', 'models') : 'models');

// ---------- commands ----------

async function cmdSearch(ctx, words, options) {
  const limit = options.limit === undefined ? 10 : Math.round(Number(options.limit));
  if (!(limit >= 1 && limit <= 200)) throw new UsageError('--limit must be between 1 and 200.');
  const catalog = await ctx.catalog(), rows = search(catalog, words.join(' '), filtersOf(options));
  if (options.json) return ctx.json({ count: rows.length, results: rows.slice(0, limit).map(card) }, rows.length ? EXIT.done : EXIT.failed);
  if (!rows.length) {
    ctx.err('No species matches. Do not substitute a "similar" plant: ask for it at https://github.com/pollenetpixels/plantmorph-catalog/issues');
    return EXIT.failed;
  }
  for (const s of rows.slice(0, limit)) ctx.out(line(s));
  if (rows.length > limit) ctx.out(`… ${rows.length - limit} more (--limit).`);
  ctx.out(`\nSave one: plantmorph add ${rows[0].id.replace(/_/g, '-')}`);
  return EXIT.done;
}

/** One species, or the exit code that explains why there is none. */
function pick(ctx, catalog, words, options) {
  if (!words.length) throw new UsageError('Name a species: plantmorph add acer-palmatum');
  const { species, candidates } = resolve(catalog, words.join(' '));
  if (species) return { species };
  if (candidates.length && options.first) return { species: candidates[0] };
  if (!candidates.length) {
    const message = `No species matches "${words.join(' ')}". Do not substitute a "similar" plant: ask for it at https://github.com/pollenetpixels/plantmorph-catalog/issues`;
    if (options.json) return { code: ctx.json({ ok: false, error: 'not_found', message }, EXIT.failed) };
    ctx.err(message);
    return { code: EXIT.failed };
  }
  if (options.json) return { code: ctx.json({ ok: false, error: 'several_matches', candidates: candidates.slice(0, 20).map(card) }, EXIT.usage) };
  ctx.err(`${candidates.length} species match. Add one by its id, or pass --first:`);
  for (const s of candidates.slice(0, 20)) ctx.err(`  ${line(s)}`);
  return { code: EXIT.usage };
}

function needsPro(ctx, options) {
  const reasons = [];
  if (options.format && options.format.toLowerCase() !== 'glb') reasons.push(PRO_FORMATS.includes(options.format.toLowerCase()) ? `format ${options.format}` : `unknown format ${options.format}`);
  if (options.season) reasons.push('another season');
  if (options.quality && options.quality.toLowerCase() !== 'eco') reasons.push(`quality ${options.quality}`);
  if (!reasons.length) return null;
  const message = `Only the free Éco GLB (stage and season of the sheet) is served as a file. ${reasons.join(', ')}: PlantMorph Pro (coming soon, not on sale yet), ${PRO_URL}. The studio shows every season, age and quality on screen for free.`;
  if (options.json) return ctx.json({ ok: false, error: 'pro', message }, EXIT.pro);
  ctx.err(message);
  return EXIT.pro;
}

async function cmdAdd(ctx, words, options) {
  const pro = needsPro(ctx, options);
  if (pro !== null) return pro;
  const catalog = await ctx.catalog(), { species: s, code } = pick(ctx, catalog, words, options);
  if (!s) return code;
  if (!s.model_url) throw new Error(`The catalogue gives no file for ${s.id}.`);
  const dir = path.resolve(ctx.cwd, options.dir ?? defaultDir(ctx.cwd));
  const file = path.join(dir, path.basename(new URL(s.model_url).pathname));
  const relative = path.relative(ctx.cwd, file).split(path.sep).join('/');
  if (existsSync(file) && !options.force) {
    const message = `${relative} is already there. Pass --force to replace it.`;
    if (options.json) return ctx.json({ ok: false, error: 'exists', file: relative, message }, EXIT.failed);
    ctx.err(message);
    return EXIT.failed;
  }
  const response = await ctx.fetch(s.model_url, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new Error(`Download failed (${s.model_url}: HTTP ${response.status}).`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.subarray(0, 4).toString('ascii') !== 'glTF') throw new Error(`${s.model_url} is not a GLB file.`);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(file, data);
  if (options.json) return ctx.json({ ok: true, ...card(s), file: relative, bytes: data.length }, EXIT.done);
  ctx.out(`${displayName(s)} (${s.name_fr}): saved ${relative} (${Math.round(data.length / 1024)} KB)`);
  if (s.size_m) ctx.out(`Real size ${s.size_m.height} m tall, ${s.size_m.width} m wide. Metres, y up, origin at the collar: do not scale it.`);
  if (s.status?.level === 'knowledge') ctx.out('Botanical status: from model knowledge, not botanically validated.');
  ctx.out(`SketchUp 2024 Pro or Studio: File > Import, pick the .glb. three.js: new GLTFLoader().load('/${relative.replace(/^public\//, '')}', (gltf) => scene.add(gltf.scene));`);
  ctx.out(`Licence: ${LICENCE}`);
  ctx.out(`Credit: ${s.credit}`);
  return EXIT.done;
}

async function cmdInfo(ctx, words, options) {
  const catalog = await ctx.catalog(), { species: s, code } = pick(ctx, catalog, words, options);
  if (!s) return code;
  if (options.json) return ctx.json({ ok: true, ...s, licence_url: LICENCE_URL }, EXIT.done);
  const rows = [
    ['Species', displayName(s)], ['English name', (s.names_en ?? []).join(', ') || null], ['French name', s.name_fr], ['Family', s.family],
    ['Type', `${s.group} (${s.stratum_fr ?? s.stratum})`], ['Foliage', s.foliage_fr ?? s.foliage],
    ['Model size', s.size_m ? `${s.size_m.height} m × ${s.size_m.width} m (stage and season of the sheet)` : 'not measured'],
    ['Declared adult', s.declared_adult_m?.height ? `${s.declared_adult_m.height} m × ${s.declared_adult_m.width ?? '?'} m` : null],
    ['Flowering', s.flowering_fr ?? ((s.flowering_months ?? []).join(', ') || null)], ['Status', s.status?.label],
    ['Page', s.page], ['Free Éco GLB', s.model_url], ['Licence', LICENCE], ['Credit', s.credit]
  ].filter(([, v]) => v);
  for (const [k, v] of rows) ctx.out(`${k.padEnd(15)} ${v}`);
  ctx.out(s.habitat
    ? '\nHardiness is not recorded. Exposure and soil: --json gives the wild habitat of the species in Europe (what it tolerates, not a garden requirement). Check them for the site.'
    : '\nExposure, soil and hardiness are not recorded for this species: check them for the site.');
  return EXIT.done;
}

async function cmdPacks(ctx, words, options) {
  const catalog = await ctx.catalog(), packs = catalog.packs ?? [];
  if (options.json) return ctx.json({ packs }, EXIT.done);
  for (const p of packs) ctx.out(`${p.id.padEnd(22)} ${p.label_fr} (${p.species.length}) · ${p.pitch_fr ?? ''}`);
  ctx.out('\nList one: plantmorph search --pack <id> --limit 50');
  return EXIT.done;
}

const COMMANDS = { search: cmdSearch, add: cmdAdd, get: cmdAdd, info: cmdInfo, packs: cmdPacks };

/**
 * Runs one command line and returns its exit code. Everything outside the process (output, network, folder,
 * site) comes in through `env`, so tests run it without the network.
 */
export async function run(argv, env = {}) {
  const out = env.out ?? (text => process.stdout.write(`${text}\n`));
  const err = env.err ?? (text => process.stderr.write(`${text}\n`));
  const fetchImpl = env.fetch ?? fetch;
  const site = env.site ?? process.env.PLANTMORPH_SITE ?? DEFAULT_SITE;
  let cached = null, wantsJson = false;
  const ctx = {
    out, err, cwd: env.cwd ?? process.cwd(), fetch: fetchImpl,
    json: (data, code) => { out(JSON.stringify(data, null, 2)); return code; },
    catalog: () => (cached ??= fetchCatalog(site, { userAgent: USER_AGENT, fetchImpl }))
  };
  try {
    const { command, words, options } = parseArgs(argv);
    wantsJson = Boolean(options.json);
    if (options.version) { out(VERSION); return EXIT.done; }
    if (options.help || !command || command === 'help') { out(HELP); return command || options.help ? EXIT.done : EXIT.usage; }
    const handler = COMMANDS[command];
    if (!handler) throw new UsageError(`Unknown command "${command}". Commands: search, add, info, packs.`);
    return await handler(ctx, words, options);
  } catch (error) {
    const code = error instanceof UsageError ? EXIT.usage : EXIT.failed;
    if (wantsJson) return ctx.json({ ok: false, error: code === EXIT.usage ? 'usage' : 'failed', message: error.message }, code);
    err(error.message);
    return code;
  }
}
