// Load with defer after any trial assignment. No analytics or product dependency.
(() => {
  'use strict';
  if (document.documentElement.dataset.salesMotion !== 'on' ||
      typeof IntersectionObserver !== 'function' ||
      !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) return;

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      entry.target.dataset.motionSeen = '';
    }
  });
  // Watch each card independently, including vertically stacked cards on phones.
  for (const item of document.querySelectorAll('[data-motion="reveal"], [data-motion="stagger"] > *')) {
    if (!('motionSeen' in item.dataset)) observer.observe(item);
  }
})();
