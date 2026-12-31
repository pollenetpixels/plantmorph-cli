import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { displayName, fold, parseMonth, resolve, search, toId } from '../lib/catalog.mjs';
import { EXIT, parseArgs, run } from '../lib/cli.mjs';

const SITE = 'https://plantmorph.test';
const species = (id, extra = {}) => ({
  id, taxon: extra.taxon ?? id, cultivar: null, name_fr: extra.name_fr ?? id, family: 'Rosaceae', synonyms: [],
  stratum: 'shrub', stratum_fr: 'Arbuste', group: 'shrubs', foliage: 'deciduous', size_m: { height: 1.5, width: 1.2 },
  flowering_months: [5, 6], status: { level: 'knowledge', label: 'From model knowledge, not botanically validated' },
  page: `${SITE}/plantes/${id.replace(/_/g, '-')}`, model_url: `${SITE}/modeles/${id.replace(/_/g, '-')}-eco.glb`,
  licence: 'LicenseRef-PlantMorph', credit: `${extra.taxon ?? id} by PlantMorph (${SITE}/plantes/${id.replace(/_/g, '-')})`,
  ...extra
});
const CATALOG = {
  site: SITE, count: 4,
  packs: [{ id: 'ville', label_fr: 'Jardin de ville', pitch_fr: 'Petits espaces', species: ['acer_palmatum'] }],
  species: [
    species('acer_palmatum', { taxon: 'Acer palmatum', name_fr: 'Érable palmé du Japon', names_en: ['Japanese maple'], family: 'Sapindaceae', group: 'trees', size_m: { height: 4.05, width: 4.72 }, flowering_months: [4, 5] }),
    species('acer_campestre', { taxon: 'Acer campestre', name_fr: 'Érable champêtre', names_en: ['Field maple', 'Hedge maple'], family: 'Sapindaceae', group: 'trees', size_m: { height: 6, width: 5 } }),
    species('salvia_nemorosa_caradonna', { taxon: 'Salvia nemorosa', cultivar: 'Caradonna', name_fr: 'Sauge des bois', group: 'perennials', size_m: { height: 0.6, width: 0.5 }, flowering_months: [6, 7, 8], status: { level: 'documented', label: 'Documented' } }),
    species('hydrangea_paniculata_limelight', { taxon: 'Hydrangea paniculata', cultivar: 'Limelight', name_fr: 'Hortensia paniculé', family: 'Hydrangeaceae' })
  ]
};
const GLB = Buffer.concat([Buffer.from('glTF'), Buffer.alloc(60)]);

/** A fake network: the catalogue and the GLB files, with the requests it saw. */
function fakeFetch({ status = 200 } = {}) {
  const seen = [];
  const impl = async (url, init) => {
    seen.push({ url, agent: init?.headers?.['User-Agent'] });
    if (url === `${SITE}/catalog.json`) return new Response(JSON.stringify(CATALOG), { status });
    if (url.startsWith(`${SITE}/modeles/`) && CATALOG.species.some(s => s.model_url === url)) return new Response(GLB, { status });
    return new Response('not found', { status: 404 });
  };
  return { impl, seen };
}

async function cli(argv, { cwd, fetch = fakeFetch().impl } = {}) {
  const out = [], err = [];
  const code = await run(argv, { out: t => out.push(t), err: t => err.push(t), fetch, site: SITE, cwd: cwd ?? os.tmpdir() });
  return { code, out: out.join('\n'), err: err.join('\n') };
}
const tmp = () => fs.mkdtemp(path.join(os.tmpdir(), 'plantmorph-cli-'));

test('words fold: accents, hyphens and case do not matter', () => {
  assert.equal(fold('Érable_palmé-du Japon'), 'erable palme du japon');
  assert.equal(toId('acer-palmatum'), 'acer_palmatum');
  assert.equal(parseMonth('juin'), 6);
  assert.equal(parseMonth('June'), 6);
  assert.equal(parseMonth('7'), 7);
  assert.equal(parseMonth('mai'), 5);
  assert.equal(parseMonth('août'), 8);
  assert.equal(parseMonth('13'), null);
  assert.equal(displayName({ taxon: "Lavandula angustifolia 'Hidcote'", cultivar: 'Hidcote' }), "Lavandula angustifolia 'Hidcote'");
  assert.equal(displayName({ taxon: 'Salvia nemorosa', cultivar: 'Caradonna' }), "Salvia nemorosa 'Caradonna'");
});

test('search: by French name, by genus, with filters, exact name first', () => {
  assert.deepEqual(search(CATALOG, 'erable').map(s => s.id), ['acer_campestre', 'acer_palmatum']);
  assert.equal(search(CATALOG, 'Acer palmatum')[0].id, 'acer_palmatum');
  assert.deepEqual(search(CATALOG, '', { group: 'trees', maxHeight: 5 }).map(s => s.id), ['acer_palmatum']);
  assert.deepEqual(search(CATALOG, '', { month: 8 }).map(s => s.id), ['salvia_nemorosa_caradonna']);
  assert.deepEqual(search(CATALOG, '', { pack: 'ville' }).map(s => s.id), ['acer_palmatum']);
  assert.throws(() => search(CATALOG, '', { group: 'cactus' }), /Unknown type/);
});

test('resolve: an id with hyphens, an exact name, or several candidates', () => {
  assert.equal(resolve(CATALOG, 'acer-palmatum').species.id, 'acer_palmatum');
  assert.equal(resolve(CATALOG, 'Sauge des bois').species.id, 'salvia_nemorosa_caradonna');
  const several = resolve(CATALOG, 'acer');
  assert.equal(several.species, null);
  assert.equal(several.candidates.length, 2);
});

test('English names: found in the singular or plural, shown, and never taken for a different species', async () => {
  assert.deepEqual(search(CATALOG, 'maples').map(s => s.id), ['acer_campestre', 'acer_palmatum']);
  assert.deepEqual(search(CATALOG, 'hedge maple').map(s => s.id), ['acer_campestre']);
  assert.equal(resolve(CATALOG, 'japanese maple').species.id, 'acer_palmatum');
  assert.equal(resolve(CATALOG, 'maple').species, null, 'two maples: the caller chooses');
  assert.deepEqual(search(CATALOG, 'apple'), [], 'not found inside "maple"');
  const shared = { species: [species('a_one', { names_en: ['Rock rose'] }), species('b_two', { names_en: ['Rock rose'] })] };
  assert.equal(resolve(shared, 'rock rose').species, null, 'a name two species carry settles nothing');
  assert.match((await cli(['info', 'acer-campestre'])).out, /English name\s+Field maple, Hedge maple/);
  assert.equal(JSON.parse((await cli(['search', 'japanese maple', '--json'])).out).results[0].name_en, 'Japanese maple');
  assert.equal(JSON.parse((await cli(['search', 'sauge', '--json'])).out).results[0].name_en, null, 'a catalogue without English names still works');
});

test('the version is the same in the package and in the program', async () => {
  const pkg = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal((await cli(['--version'])).out, pkg.version);
});

test('options: unknown ones are an error, never ignored', () => {
  assert.deepEqual(parseArgs(['search', 'acer', '--type=trees', '--json']), { command: 'search', words: ['acer'], options: { type: 'trees', json: true } });
  assert.throws(() => parseArgs(['add', 'acer', '--colour', 'red']), /Unknown option --colour/);
  assert.throws(() => parseArgs(['add', 'acer', '--dir']), /needs a value/);
});

test('search prints one line per species and the next command; --json for agents', async () => {
  const text = await cli(['search', 'erable']);
  assert.equal(text.code, EXIT.done);
  assert.match(text.out, /acer-palmatum\s+Acer palmatum · Japanese maple · Érable palmé du Japon · trees · 4.05 m × 4.72 m/);
  assert.match(text.out, /plantmorph add acer-campestre/);
  const json = await cli(['search', 'sauge', '--json']);
  const data = JSON.parse(json.out);
  assert.equal(data.count, 1);
  assert.equal(data.results[0].model_url, `${SITE}/modeles/salvia-nemorosa-caradonna-eco.glb`);
  assert.match(data.results[0].credit, /by PlantMorph \(/);
  assert.equal(data.results[0].licence_url, 'https://plantmorph.com/conditions-beta');
  assert.doesNotMatch(json.out, /CC.BY/);
});

test('nothing found: exit 1 and no substitute offered', async () => {
  const r = await cli(['search', 'baobab']);
  assert.equal(r.code, EXIT.failed);
  assert.match(r.err, /Do not substitute/);
  assert.equal(r.out, '');
});

test('add saves the GLB in public/models of a web project, with credit, size and the scale rule', async () => {
  const cwd = await tmp();
  await fs.mkdir(path.join(cwd, 'public'));
  const net = fakeFetch();
  const r = await cli(['add', 'acer-palmatum'], { cwd, fetch: net.impl });
  assert.equal(r.code, EXIT.done, r.err);
  const saved = await fs.readFile(path.join(cwd, 'public', 'models', 'acer-palmatum-eco.glb'));
  assert.equal(saved.subarray(0, 4).toString(), 'glTF');
  assert.match(r.out, /saved public\/models\/acer-palmatum-eco\.glb/);
  assert.match(r.out, /4.05 m tall.*do not scale it/);
  assert.match(r.out, /SketchUp 2024 Pro or Studio: File > Import/);
  assert.match(r.out, /^Credit: Acer palmatum by PlantMorph/m);
  assert.match(r.out, /^Licence: free for personal and commercial projects.*; do not sell, share or re-host the file itself \(https:\/\/plantmorph\.com\/conditions-beta\)$/m);
  assert.doesNotMatch(r.out, /CC.BY/);
  assert.match(r.out, /not botanically validated/);
  assert.ok(net.seen.every(req => /^plantmorph-cli\//.test(req.agent)), 'a User-Agent naming the tool on every request');
});

test('add: models folder by default, refuses to overwrite without --force, --dir and --json', async () => {
  const cwd = await tmp();
  assert.equal((await cli(['add', 'salvia_nemorosa_caradonna'], { cwd })).code, EXIT.done);
  await fs.access(path.join(cwd, 'models', 'salvia-nemorosa-caradonna-eco.glb'));
  const again = await cli(['add', 'salvia_nemorosa_caradonna'], { cwd });
  assert.equal(again.code, EXIT.failed);
  assert.match(again.err, /^models\/salvia-nemorosa-caradonna-eco\.glb is already there.*--force/);
  assert.equal((await cli(['add', 'salvia_nemorosa_caradonna', '--force'], { cwd })).code, EXIT.done);
  const json = JSON.parse((await cli(['add', 'hydrangea paniculata', '--dir', 'plants', '--json'], { cwd })).out);
  assert.equal(json.ok, true);
  assert.equal(json.file, 'plants/hydrangea-paniculata-limelight-eco.glb');
  assert.equal(json.bytes, GLB.length);
});

test('add with several matches lists them and stops (exit 2), unless --first', async () => {
  const cwd = await tmp();
  const several = await cli(['add', 'acer'], { cwd });
  assert.equal(several.code, EXIT.usage);
  assert.match(several.err, /2 species match/);
  await assert.rejects(fs.access(path.join(cwd, 'models')), 'nothing saved');
  const json = JSON.parse((await cli(['add', 'acer', '--json'], { cwd })).out);
  assert.equal(json.error, 'several_matches');
  const first = await cli(['add', 'acer', '--first'], { cwd });
  assert.equal(first.code, EXIT.done);
});

test('another format, season or quality needs Pro (exit 3), without downloading anything', async () => {
  const net = fakeFetch();
  for (const extra of [['--format', 'skp'], ['--season', 'winter'], ['--quality', 'detail']]) {
    const r = await cli(['add', 'acer-palmatum', ...extra], { fetch: net.impl });
    assert.equal(r.code, EXIT.pro, extra.join(' '));
    assert.match(r.err, /PlantMorph Pro/);
  }
  assert.equal(net.seen.length, 0);
  assert.equal((await cli(['add', 'acer-palmatum', '--format', 'glb'], { cwd: await tmp() })).code, EXIT.done);
});

test('info and packs', async () => {
  const info = await cli(['info', 'acer-palmatum']);
  assert.equal(info.code, EXIT.done);
  assert.match(info.out, /Free Éco GLB\s+https:\/\/plantmorph\.test\/modeles\/acer-palmatum-eco\.glb/);
  assert.match(info.out, /Exposure, soil and hardiness are not recorded/);
  const packs = await cli(['packs']);
  assert.match(packs.out, /ville\s+Jardin de ville \(1\)/);
});

test('usage errors exit 2; a network failure exits 1 with a clear message', async () => {
  assert.equal((await cli([])).code, EXIT.usage);
  assert.equal((await cli(['--help'])).code, EXIT.done);
  assert.equal((await cli(['plant', 'acer'])).code, EXIT.usage);
  assert.equal((await cli(['search', '--limit', '0'])).code, EXIT.usage);
  const down = await cli(['search', 'acer'], { fetch: fakeFetch({ status: 503 }).impl });
  assert.equal(down.code, EXIT.failed);
  assert.match(down.err, /Could not read the catalogue.*503/);
  const json = JSON.parse((await cli(['search', '--type', 'cactus', '--json'])).out);
  assert.equal(json.error, 'usage');
});
