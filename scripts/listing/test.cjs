'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { reviewed } = require('./build.cjs');
const { create, freeze, observations, validate } = require('./engine.js');
const profile = require('./axis.json');
const catalog = require('../../data/products.json');
const lp = readFileSync(join(__dirname, '../../products/axis/sales.html'), 'utf8');
const offer = reviewed(catalog, lp, profile);
const unknown = ['1', null, '不明', '不明', '不明', ''];
const observed = ['2', 72345, '緑', '見積もり', '件数', '販売9876件・売上保証'];

test('build checks reviewed AXIS terms and source fingerprints', () => {
  assert.equal(offer.price, 10000);
  assert.equal(offer.name, 'AXIS');
  assert.throws(() => reviewed([], lp, profile));
  assert.throws(() => reviewed([...catalog, ...catalog], lp, profile));
  for (const patch of [{price: 9000}, {status: 'consultation_only'}, {summary: '変更'}]) {
    const changed = catalog.map(p => p.id === 'axis' ? {...p, ...patch} : p);
    assert.throws(() => reviewed(changed, lp, profile));
  }
  assert.throws(() => reviewed(catalog, lp.replace('実装見積書', '実装作業'), profile));
});

for (const [channel, height] of [['coconala', 1016], ['lancers', 686]]) {
  test(channel + ' keeps its own dimensions, copy and observations', () => {
    const p = offer.channels[channel];
    const { designs, stats } = create(offer, channel, p.samples);
    assert.deepEqual(designs.map(d => d.variant), ['A', 'B', 'C']);
    assert.equal(stats.total, p.samples.length);
    for (const d of designs) {
      assert.deepEqual(d.art.size, [1220, height]);
      assert.match(d.fields.タイトル, /ます$/);
      assert.equal(d.fields.設計料金, '10,000円');
      assert.match(d.fields[p.section], /実装・導入は別契約/);
      assert.equal(d.fields[p.request], offer.before);
    }
    const trial = create(offer, channel, [observed]);
    assert.doesNotMatch(JSON.stringify(trial.designs), /9876|売上保証|72,?345/);
  });
}

test('unknowns stay out of tallies and explicit absence remains an observation', () => {
  const rows = [unknown, ['3', 8000, '黄', '設計書', 'なし', '']];
  assert.deepEqual(create(offer, 'coconala', rows).stats, {
    total: 2, prices: [8000], colors: {黄: 1}, themes: {設計書: 1}, numbers: {なし: 1}
  });
});

test('reject bad rows without silently discarding them', () => {
  assert.throws(() => create(offer, 'constructor', []));
  for (const row of [unknown, null, {}, [...observed, 'lancers'], observed.slice(1)]) {
    assert.throws(() => validate([unknown, row]));
  }
  for (const [column, value] of [[0, 'https://www.lancers.jp/menu/detail/2'], [1, -1], [1, 0.5],
    [1, '10000'], [2, ''], [3, 'invalid'], [4, 0], [5, 'x'.repeat(81)]]) {
    const row = [...observed];
    row[column] = value;
    assert.throws(() => validate([unknown, row]));
  }
  const rows = Array.from({length: 61}, (_, i) => [String(i + 1), ...unknown.slice(1)]);
  validate(rows.slice(0, 60));
  assert.throws(() => validate(rows));
});

test('observed themes and colors affect challengers only', () => {
  const base = create(offer, 'coconala', []).designs;
  const next = create(offer, 'coconala', [observed]).designs;
  assert.deepEqual(next[0], base[0]);
  assert.equal(base[1].tag, '見積もり');
  assert.equal(next[1].tag, '仕様書');
  assert.equal(base[1].art.color, '緑');
  assert.ok(next.slice(1).every(d => d.art.color !== '緑'));
});

const options = {trial: 'axis-01', start: '2026-12-29', days: 7, challenger: 'C'};
test('exact plan and blank counts use adjacent half-open windows across January', async () => {
  const plan = await freeze(offer, 'coconala', [], options);
  const { designs } = create(offer, 'coconala', []);
  const digest = d => createHash('sha256').update(JSON.stringify(['axis','coconala',d.fields,d.art])).digest('hex');
  const arms = [
    {variant: 'A', creative: digest(designs[0]), start: '2026-12-29', end: '2027-01-05'},
    {variant: 'C', creative: digest(designs[2]), start: '2027-01-05', end: '2027-01-12'}
  ];
  const expected = {schema: 'listing-plan/v1', product: 'axis', channel: 'coconala',
    price_jpy: 10000, trial: 'axis-01', arms};
  assert.deepEqual(observations(plan), {...expected, schema: 'listing-counts/v1',
    arms: arms.map(a => ({...a, impressions: null, views: null, inquiries: null, orders: null, verified: false}))});
  assert.deepEqual(plan, expected);
  assert.deepEqual(await freeze(offer, 'coconala', [unknown], options), plan);
  const changed = await freeze(offer, 'coconala', [observed], options);
  assert.deepEqual(changed.arms[0], plan.arms[0]);
  assert.notEqual(changed.arms[1].creative, plan.arms[1].creative);
});

test('reject invalid trials, periods, dates and arms', async () => {
  for (const patch of [{trial: ''}, {trial: '../test'}, {trial: 'a'.repeat(65)}, {days: 1},
    {days: '7'}, {start: '2026-02-29'}, {challenger: 'A'}]) {
    await assert.rejects(freeze(offer, 'lancers', [], {...options, ...patch}));
  }
});

test('reopening a backup also checks observations that did not change the selected design', async () => {
  const { backup, unpack } = require('./engine.js');
  const saved = await backup({channel:'coconala',rows:[[...observed]]});
  assert.deepEqual(await unpack(JSON.parse(JSON.stringify(saved))), saved.data);
  saved.data.rows[0][1]++;
  await assert.rejects(unpack(saved));
});

test('mobile paste keeps a single ID for the selected marketplace', () => {
  const { listingId } = require('./engine.js');
  const { coconala, lancers } = profile.channels;
  assert.equal(listingId(' 123 ', coconala), '123');
  assert.equal(listingId(coconala.base+'123/?source=x#top', coconala), '123');
  assert.equal(listingId(lancers.base+'123', coconala), '');
  assert.equal(listingId(coconala.base+'123/other', coconala), '');
  assert.equal(listingId('https://example.com/'+coconala.base+'123', coconala), '');
});

test('reviewed output fits the draft fields and has no off-platform contact', () => {
  for (const [key,channel] of Object.entries(offer.channels)) {
    for (const {fields} of create(offer,key,channel.samples).designs) {
      assert.doesNotMatch(JSON.stringify(fields), /https?:|mailto:|@|外部決済/);
      if (key==='coconala') {
        assert.ok([...fields.タイトル].length<=25 && [...fields.補足].length<=30);
      }
    }
  }
});

test('the portable HTML compiles and binds to the companion CLI when provided', async t => {
  const html = require('./build.cjs').build();
  const js = html.split('<script>')[1].split('</script>')[0];
  new (require('node:vm').Script)(js);
  assert.ok(js.includes(profile.salesSha256));
  assert.doesNotMatch(html, /<script[^>]*src=|mailto:|<form /);
  if (!process.env.LISTING_TRIAL) {
    t.diagnostic('Pass LISTING_TRIAL=/path/to/listing_trial.py for the optional CLI comparison.');
    return;
  }
  const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
  const { execFileSync } = require('node:child_process');
  const dir = mkdtempSync(join(require('node:os').tmpdir(),'listing-'));
  try {
    for (const [id,p] of Object.entries(profile.channels)) {
      const plan = await freeze(offer,id,p.samples,{...options,start:'2020-01-01'});
      const counts = observations(plan);
      const args = ['-B',process.env.LISTING_TRIAL,join(dir,'plan'),join(dir,'counts')];
      const compare = () => {
        writeFileSync(args[2],JSON.stringify(plan));
        writeFileSync(args[3],JSON.stringify(counts));
        return JSON.parse(execFileSync('python3',args,{encoding:'utf8'}));
      };
      assert.equal(compare().status,'HOLD');
      Object.assign(counts.arms[0],{verified:true,impressions:1000,views:100,inquiries:10,orders:4});
      Object.assign(counts.arms[1],{verified:true,impressions:2000,views:400,inquiries:8,orders:10});
      const out = compare();
      assert.equal(out.status,'OBSERVATION_ONLY');
      assert.equal(out.delta_pp.views_per_impression,10);
      assert.equal(out.delta_pp.inquiries_per_view,-8);
    }
  } finally {
    rmSync(dir,{recursive:true,force:true});
  }
});
