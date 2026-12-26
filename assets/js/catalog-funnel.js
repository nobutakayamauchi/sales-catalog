(() => {
  'use strict';

  const script = document.currentScript;
  if (!script) return;

  if (!document.querySelector('script[data-sales-contact-hub],script[src$="/contact-hub.js"]')) {
    const contact = document.createElement('script');
    contact.src = new URL('contact-hub.js', script.src).href;
    contact.defer = true;
    contact.dataset.salesContactHub = '1';
    document.head.appendChild(contact);
  }

  const endpoint = (script.dataset.endpoint || '').trim();
  const product = (script.dataset.product || '').trim();
  if (!endpoint || !product) return;

  const DEVICE_KEY = 'wab_funnel_device_id_v1';
  const SESSION_KEY = 'wab_funnel_session_id_v1';
  const PAGE_SENT_PREFIX = 'catalog_funnel_page_sent_v1:';

  function randomId() {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
    return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
  }

  function getOrCreate(area, key) {
    try {
      const storage = globalThis[area];
      let value = storage.getItem(key);
      if (!value) {
        value = randomId();
        storage.setItem(key, value);
      }
      return value;
    } catch (_) {
      return randomId();
    }
  }

  const deviceId = getOrCreate('localStorage', DEVICE_KEY);
  const sessionId = getOrCreate('sessionStorage', SESSION_KEY);
  const params = new URLSearchParams(location.search);
  const trial = script.dataset.motionTrial;
  if (trial && document.documentElement.dataset.inquiryRef) return;
  const sentKey = name => `${PAGE_SENT_PREFIX}${sessionId}:${location.pathname}:${name}`;

  // Use the same random browser ID and per-session view marker as the existing funnel.
  // The receiver retains event_id but discards arbitrary fields. Leave UTM values intact.
  function enroll() {
    if (!trial || !/^[a-z][a-z0-9-]{0,31}$/.test(trial) ||
        typeof globalThis.crypto?.randomUUID !== 'function') return;
    try {
      if (localStorage.getItem(DEVICE_KEY) !== deviceId ||
          sessionStorage.getItem(SESSION_KEY) !== sessionId) return;
      let hash = 2166136261;
      for (const c of trial + ':' + deviceId) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
      const arm = hash < 0 ? 'a' : 'b';
      const prefix = `${trial}.${arm}.`;
      const key = sentKey('lp_view');
      const previous = sessionStorage.getItem(key);
      let token;
      if (previous) {
        // Do not enroll an already-counted visit from a different version or device.
        const [id, owner] = previous.split('|');
        if (owner !== deviceId || !id.startsWith(prefix)) return;
        token = id.slice(prefix.length);
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(token)) return;
      } else {
        token = randomId();
        sessionStorage.setItem(key, prefix + token + '|' + deviceId);
      }
      document.documentElement.dataset.salesMotion = arm === 'b' ? 'on' : 'off';
      document.documentElement.dataset.inquiryRef = trial + '.' + token;
      return { prefix, viewId: previous ? null : prefix + token };
    } catch (_) { /* Storage unavailable: keep the ordinary funnel and static page. */ }
  }

  const cohort = enroll();

  function sourceHost() {
    try { return document.referrer ? new URL(document.referrer).hostname : ''; } catch (_) { return ''; }
  }

  function payload(eventName, id) {
    return {
      event_id: id || randomId(),
      event: eventName,
      product,
      device_id: deviceId,
      session_id: sessionId,
      path: location.pathname,
      source: sourceHost(),
      twclid: params.get('twclid') || '',
      utm_source: params.get('utm_source') || '',
      utm_medium: params.get('utm_medium') || '',
      utm_campaign: params.get('utm_campaign') || '',
      utm_content: params.get('utm_content') || '',
      campaign_id: params.get('campaign_id') || '',
      line_item_id: params.get('line_item_id') || '',
    };
  }

  function send(eventName, id) {
    // Preserve existing HTML hooks. These are the receiver's consultation event names.
    if (trial && eventName === 'contact_click') eventName = 'consult_click';
    if (trial && eventName === 'contact_click_view') eventName = 'consult_cta_view';
    if (cohort && eventName === 'consult_click') id = cohort.prefix + randomId();
    const body = JSON.stringify(payload(eventName, id));
    try {
      if (navigator.sendBeacon) {
        const blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
        if (navigator.sendBeacon(endpoint, blob)) return;
      }
    } catch (_) {}
    try {
      fetch(endpoint, {
        method: 'POST', mode: 'cors', keepalive: true,
        headers: { 'content-type': 'text/plain;charset=UTF-8' }, body,
      }).catch(() => {});
    } catch (_) {}
  }

  function sendOnce(eventName) {
    const key = sentKey(eventName);
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch (_) {}
    send(eventName);
  }

  if (!cohort) sendOnce('lp_view');
  else if (cohort.viewId) send('lp_view', cohort.viewId);

  const marks = [25, 50, 75, 90];
  let ticking = false;
  function checkScroll() {
    ticking = false;
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    const percent = Math.min(100, Math.round((scrollY / max) * 100));
    for (const mark of marks) if (percent >= mark) sendOnce(`scroll_${mark}`);
  }
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(checkScroll);
  }, { passive: true });
  checkScroll();

  document.addEventListener('click', event => {
    const link = event.target.closest && event.target.closest('a[data-funnel-event]');
    if (!link) return;
    const eventName = (link.dataset.funnelEvent || '').trim();
    if (eventName) send(eventName);
  }, { capture: true });

  if (typeof IntersectionObserver === 'function') {
    const seen = new Set();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const eventName = (entry.target.dataset.funnelEvent || '').trim();
        if (!eventName || seen.has(eventName)) continue;
        seen.add(eventName);
        sendOnce(`${eventName}_view`);
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.6 });
    document.querySelectorAll('a[data-funnel-event]').forEach(link => observer.observe(link));
  }
})();
