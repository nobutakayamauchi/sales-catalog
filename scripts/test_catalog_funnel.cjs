// Exercise the real LP hooks and tracker offline. Neither transport leaves the VM.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const tracker = new vm.Script(read('assets/js/catalog-funnel.js'));

function visit(product, storage, beacon, observer = true) {
  const html = read(`products/${product}/sales.html`);
  const scripts = html.match(/<script\b[^>]*\/catalog-funnel\.js"[^>]*>/g) || [];
  assert.equal(scripts.length, 1);
  const slug = scripts[0].match(/data-product="([^"]+)"/)[1];
  assert.equal(slug, product);
  const links = [...html.matchAll(/<a\b[^>]*data-funnel-event="([^"]+)"[^>]*>/g)]
    .map(([, funnelEvent]) => ({ dataset: { funnelEvent } }));
  const hooks = links.map(link => link.dataset.funnelEvent);
  links.push({ dataset: { funnelEvent: 'contact_complete' } }); // never infer success
  const events = [], observed = [];
  let click, expose;
  const capture = body => {
    const event = JSON.parse(body);
    assert.equal(event.product, product);
    assert.equal(event.utm_source, 'fixture');
    events.push(event.event);
  };
  const context = {
    URLSearchParams, innerHeight: 800, scrollY: 1000, addEventListener() {},
    location: { pathname: `/products/${product}/sales.html`, search: '?utm_source=fixture' },
    localStorage: storage, sessionStorage: storage,
    document: {
      currentScript: { dataset: { product: slug, endpoint: 'https://example.invalid/' } },
      documentElement: { scrollHeight: 1800, dataset: {} },
      querySelector: () => true,
      querySelectorAll: s => s === 'a[data-funnel-event]' ? links : [],
      addEventListener(type, fn) { if (type === 'click') click = fn; }
    },
    Blob: class { constructor([body]) { this.body = body; } },
    navigator: { sendBeacon(url, blob) { if (beacon) capture(blob.body); return beacon; } },
    fetch: async (url, options) => capture(options.body)
  };
  if (observer) context.IntersectionObserver = class {
    constructor(fn) { expose = fn; }
    observe(target) { observed.push(target); }
    unobserve() {}
  };
  tracker.runInNewContext(context);
  const enter = isIntersecting => expose(observed.map(target => ({ target, isIntersecting })));
  if (observer) {
    enter(false);
    assert.ok(!events.some(name => name.endsWith('_cta_view') || name.endsWith('_click_view')));
    enter(true);
    enter(true);
  }
  for (const link of links) click({ target: { closest: () => link } });
  return { hooks, events };
}

for (const product of ['axis', 'bridgepatch']) {
  const values = new Map([['wab_funnel_session_id_v1', 'session-fixture'],
    [`catalog_funnel_page_sent_v1:session-fixture:/products/${product}/sales.html:contact_click_view`, '1']]);
  const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) };
  const first = visit(product, storage, product === 'axis');
  assert.deepEqual(first.hooks, ['contact_click', 'next_product_click']);
  const clicks = ['consult_click', 'next_product_click'];
  assert.deepEqual(first.events, ['lp_view', 'scroll_25', 'scroll_50', 'scroll_75', 'scroll_90',
    'consult_cta_view', 'next_product_click_view', ...clicks]);
  assert.deepEqual(visit(product, storage, true).events, clicks, 'only views deduplicate');
  assert.deepEqual(visit(product, storage, false, false).events, clicks, 'clicks without observer');
}
console.log('Catalog funnel passed: AXIS, BridgePatch, consultation and navigation.');
