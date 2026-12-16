/* Optional request form on /pilot. js/main.js owns validation, sending and tracking.
   The human check loads only once a visitor opens the form. */
(function () {
  'use strict';
  const section = document.querySelector('[data-pilot-request]');
  const details = section?.querySelector('details');
  if (!details) return;

  const OPEN_KEY = 'n8iv_pilot_request_open';
  let loaded = false;

  details.addEventListener('toggle', () => {
    // Remember the open state so a reload to retry the human check returns here.
    try {
      if (details.open) sessionStorage.setItem(OPEN_KEY, '1');
      else sessionStorage.removeItem(OPEN_KEY);
    } catch (_) {}
    if (!details.open || loaded) return;
    loaded = true;
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    script.async = true;
    document.head.appendChild(script);
  });

  try { if (sessionStorage.getItem(OPEN_KEY) === '1') details.open = true; } catch (_) {}
  section.hidden = false;
})();
