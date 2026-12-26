// Offline DOM and collector doubles. No network, mail client or customer data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const html = read('products/axis/sales.html');
const tracker = new vm.Script(read('assets/js/catalog-funnel.js'));
const motion = new vm.Script(read('assets/js/sales-motion.js'));
const trial = html.match(/data-motion-trial="([^"]+)"/)[1];
const pathname = '/sales-catalog/products/axis/sales.html';
const deviceKey = 'wab_funnel_device_id_v1';
const sessionKey = 'wab_funnel_session_id_v1';
let serial = 0;
const uuid = () => '00000000-0000-4000-8000-' + String(++serial).padStart(12, '0');
const storage = (data = {}) => ({
  getItem: k => data[k] || null,
  setItem: (k, v) => { data[k] = v; }
});

function visit({ device, session = storage(), experiment = trial, reduce = false,
                 blocked, observer = true, secure = true, beacon = true } = {}) {
  const dataset = { salesMotion: 'off' };
  const events = [], listeners = [], watchers = [];
  const link = { dataset: { funnelEvent: 'contact_click' } };
  const card = { dataset: {} };
  const context = {
    URL, URLSearchParams, innerHeight: 850, scrollY: 0, addEventListener() {},
    location: { pathname, search: '?utm_content=original&arm=a&variant=b' },
    crypto: secure ? { randomUUID: uuid } : {},
    localStorage: storage({ [deviceKey]: device }), sessionStorage: session,
    navigator: { sendBeacon(url, blob) {
      if (beacon) events.push(JSON.parse(blob.data));
      return beacon;
    } },
    Blob: class { constructor([body]) { this.data = body; } },
    fetch: async (url, {body}) => { events.push(JSON.parse(body)); },
    matchMedia: () => ({ matches: !reduce }),
    document: {
      documentElement: { dataset, scrollHeight: 8000 },
      currentScript: { dataset: { endpoint: 'https://example.invalid/', product: 'axis', motionTrial: experiment } },
      querySelector: () => true,
      querySelectorAll: s => s.includes('funnel') ? [link] : [card],
      addEventListener(type, fn) { if (type === 'click') listeners.push(fn); }
    }
  };
  if (blocked) Object.defineProperty(context, blocked, {get() { throw new Error('denied'); }});
  if (observer) context.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; this.targets = new Set(); watchers.push(this); }
    observe(t) { this.targets.add(t); }
    unobserve(t) { this.targets.delete(t); }
  };
  context.window = context;
  vm.createContext(context);
  tracker.runInContext(context);
  motion.runInContext(context);
  return {
    dataset, events, card, rerun: () => tracker.runInContext(context),
    click() { for (const fn of listeners) fn({target: {closest: () => link}}); },
    enter(visible) {
      for (const w of watchers) {
        w.callback([...w.targets].map(target => ({target, isIntersecting: visible})));
      }
    }
  };
}

assert.equal(trial, 'axis-m1');
assert.match(html, /catalog-funnel\.js"[^>]+defer>[\s\S]*sales-motion\.js" defer>[\s\S]*contact-hub\.js" defer>/);
assert.match(html, /data-funnel-event="contact_click"/);
assert.match(html, /data-motion="stagger"/);
assert.match(read('assets/css/sales-motion.css'), /prefers-reduced-motion: no-preference/);

const devices = ['00000001-0000-4000-8000-000000000001', '00000002-0000-4000-8000-000000000001'];
for (const [i, device] of devices.entries()) {
  const session = storage();
  const v = visit({ device, session, beacon: !i });
  const arm = i ? 'b' : 'a';
  assert.equal(v.dataset.salesMotion, i ? 'on' : 'off');
  v.enter(false);
  assert.deepEqual(v.card.dataset, {});
  v.enter(true);
  v.enter(true);
  assert.equal('motionSeen' in v.card.dataset, Boolean(i));
  v.rerun();
  v.click();
  assert.deepEqual(v.events.map(e => e.event), ['lp_view', 'consult_cta_view', 'consult_click']);
  const [view, , click] = v.events;
  for (const e of [view, click]) {
    assert.equal(e.utm_content, 'original');
    assert.ok(e.event_id.startsWith(trial + '.' + arm + '.'));
    assert.ok(e.event_id.length <= 80);
    assert.equal(e.path, pathname);
    assert.equal(e.device_id, device);
  }
  assert.notEqual(view.event_id, click.event_id);
  assert.equal(v.dataset.inquiryRef, view.event_id.replace('.' + arm + '.', '.'));
  assert.ok(!v.dataset.inquiryRef.includes(device));
  const reload = visit({ device, session });
  assert.equal(reload.events.length, 0);
  assert.deepEqual(reload.dataset, v.dataset);
  const next = visit({ device, reduce: true });
  next.enter(true);
  assert.equal(next.dataset.salesMotion, v.dataset.salesMotion);
  assert.notEqual(next.dataset.inquiryRef, v.dataset.inquiryRef);
  assert.deepEqual(next.card.dataset, {});
  assert.equal(visit({device, session, experiment: 'axis-m2'}).dataset.inquiryRef, undefined);
  assert.equal(visit({device: devices[1-i], session}).dataset.inquiryRef, undefined);
}
for (const options of [{blocked:'localStorage'}, {blocked:'sessionStorage'}, {secure:false},
                       {experiment:''}, {experiment:'bad/slug'}]) {
  const v = visit(options);
  v.enter(true);
  assert.equal(v.dataset.salesMotion, 'off');
  assert.equal(v.dataset.inquiryRef, undefined);
  assert.equal(v.events[0].event, 'lp_view');
  assert.ok(!v.events[0].event_id.includes('axis-m1'));
}
const legacy = visit({experiment:''});
legacy.click();
assert.equal(legacy.events[1].event, 'contact_click');
const basic = visit({device: devices[1], observer:false});
basic.click();
assert.equal(basic.events[1].event, 'consult_click');
assert.deepEqual(basic.card.dataset, {});
console.log('Motion contracts passed: A/B, static fallback, reload, campaign, view and click.');
