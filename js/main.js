/* ================================================================
   N8iV Promotions — main.js
   Scroll reveals, counter animation, bar chart animation,
   nav scroll behavior, attribution flow
   ================================================================ */

// ── 1. NAV: switch to light style over light sections ──────────
(function initNav() {
  const nav = document.querySelector('.nav');
  if (!nav) return;
  const lightSections = document.querySelectorAll('.bg-surface, .bg-page');

  function update() {
    let overLight = false;
    const navBottom = nav.getBoundingClientRect().bottom;
    lightSections.forEach(sec => {
      const r = sec.getBoundingClientRect();
      if (r.top <= navBottom && r.bottom >= navBottom) overLight = true;
    });
    nav.classList.toggle('light', overLight);
  }
  window.addEventListener('scroll', update, { passive: true });
  update();
})();

// ── 2. REVEAL ON SCROLL ────────────────────────────────────────
(function initReveal() {
  const els = document.querySelectorAll('.reveal');
  if (!els.length) return;
  document.documentElement.classList.add('reveal-ready');
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
  els.forEach(el => io.observe(el));
})();

// ── 3. COUNTER ANIMATION ───────────────────────────────────────
(function initCounters() {
  const els = document.querySelectorAll('[data-count]');
  if (!els.length) return;

  const ease = t => 1 - Math.pow(1 - t, 3);

  function run(el) {
    const target   = parseFloat(el.dataset.count);
    const prefix   = el.dataset.prefix   || '';
    const suffix   = el.dataset.suffix   || '';
    const decimals = el.dataset.decimals ? parseInt(el.dataset.decimals) : 0;
    const dur      = 1600;
    const start    = performance.now();

    function step(now) {
      const t   = Math.min((now - start) / dur, 1);
      const val = target * ease(t);
      el.textContent = prefix + val.toFixed(decimals) + suffix;
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { run(e.target); io.unobserve(e.target); } });
  }, { threshold: 0.5 });
  els.forEach(el => io.observe(el));
})();

// ── 4. BAR CHART ANIMATION ─────────────────────────────────────
(function initBars() {
  const bars = document.querySelectorAll('[data-bar]');
  if (!bars.length) return;

  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        const pct = parseFloat(e.target.dataset.bar) || 0;
        e.target.style.transform = 'scaleX(' + (pct / 100) + ')';
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.3 });

  // GPU-friendly fill: full width, animate horizontal scale from 0
  bars.forEach(el => {
    el.style.width = '100%';
    el.style.transformOrigin = 'left';
    el.style.transform = 'scaleX(0)';
    io.observe(el);
  });
})();

// ── 5. MOBILE MENU ────────────────────────────────────────────
(function initMobileMenu() {
  const toggle = document.querySelector('.nav-mobile-toggle');
  const menu   = document.getElementById('mobile-menu');
  if (!toggle || !menu) return;

  function setOpen(open) {
    menu.classList.toggle('open', open);
    toggle.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', open);
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) menu.querySelector('a')?.focus();
    else if (document.activeElement && menu.contains(document.activeElement)) toggle.focus();
  }

  toggle.addEventListener('click', () => setOpen(!menu.classList.contains('open')));

  menu.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => setOpen(false));
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') setOpen(false);
    if (e.key === 'Tab' && menu.classList.contains('open')) {
      const focusable = [...menu.querySelectorAll('a, button')];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
})();

// ── 6. PARALLAX (scroll depth) ─────────────────────────────────
(function initParallax() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches) return;

  // Auto-assign depth to the decorative hero orbs (different rates +
  // opposite directions reads as parallax). Anything with an explicit
  // [data-parallax] speed is honoured too.
  document.querySelectorAll('.hero-glow-1').forEach(el => { if (!el.dataset.parallax) el.dataset.parallax = '0.22'; });
  document.querySelectorAll('.hero-glow-2').forEach(el => { if (!el.dataset.parallax) el.dataset.parallax = '-0.16'; });

  const items = [...document.querySelectorAll('[data-parallax]')]
    .map(el => ({ el, speed: parseFloat(el.dataset.parallax) || 0, base: 0, h: 0 }))
    .filter(i => i.speed);
  if (!items.length) return;

  // Cache each element's document position WITHOUT any transform applied,
  // so the scroll math never feeds back on itself.
  function measure() {
    const y = window.scrollY;
    for (const it of items) {
      it.el.style.transform = '';
      const r = it.el.getBoundingClientRect();
      it.base = r.top + y;
      it.h = r.height;
    }
    update();
  }

  let ticking = false;
  function update() {
    const viewportCenter = window.scrollY + window.innerHeight / 2;
    for (const it of items) {
      const elementCenter = it.base + it.h / 2;
      const offset = (elementCenter - viewportCenter) * it.speed;
      it.el.style.transform = `translate3d(0, ${(-offset).toFixed(1)}px, 0)`;
    }
    ticking = false;
  }
  function onScroll() { if (!ticking) { requestAnimationFrame(update); ticking = true; } }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', measure, { passive: true });
  measure();

  // Honour a runtime switch to reduced motion: stop and reset transforms.
  reduce.addEventListener?.('change', e => {
    if (e.matches) {
      window.removeEventListener('scroll', onScroll);
      items.forEach(i => { i.el.style.transform = ''; });
    }
  });
})();

// ── 6. ACTIVE NAV LINK ──────────────────────────────────────────
(function initActiveNav() {
  const path = location.pathname.split('/').pop().toLowerCase() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach(a => {
    const href = (a.getAttribute('href') || '').toLowerCase();
    if (href === path || (path === '' && href === 'index.html')) {
      a.classList.add('active');
    }
  });
})();

// ── 7. AUDIT REQUEST FORM ─────────────────────────────────────
(function initAuditRequestForm() {
  const form = document.querySelector('[data-audit-request-form]');
  if (!form) return;

  const status = document.getElementById('audit-form-status');
  const button = form.querySelector('button[type="submit"]');
  const buttonHtml = button?.innerHTML || '';
  let requestPending = false;

  function setStatus(message, type) {
    if (!status) return;
    status.textContent = message;
    status.className = 'form-status' + (type ? ' ' + type : '');
    status.setAttribute?.('data-feedback-state', type || (message ? 'pending' : 'idle'));
    form.setAttribute('data-submission-state', type || (message ? 'submitting' : 'idle'));
  }

  function setPending(pending) {
    requestPending = pending;
    form.setAttribute('aria-busy', String(pending));
    if (!button) return;
    button.disabled = pending;
    button.setAttribute('aria-busy', String(pending));
    button.style.opacity = pending ? '0.75' : '';
    button.innerHTML = pending ? 'Sending&hellip;' : buttonHtml;
  }

  // Keep a draft in this tab so a refresh or back swipe doesn't wipe it.
  const DRAFT_KEY = 'n8iv_fit_review_draft';
  const DRAFT_SKIP = new Set(['website', 'sourcePage', 'cf-turnstile-response']);
  function saveDraft() {
    try {
      const draft = {};
      for (const [name, value] of new FormData(form).entries()) {
        if (!DRAFT_SKIP.has(name) && typeof value === 'string') draft[name] = value;
      }
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch (e) {}
  }
  function clearDraft() {
    try { sessionStorage.removeItem(DRAFT_KEY); } catch (e) {}
  }
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    if (draft) {
      Object.entries(draft).forEach(([name, value]) => {
        const field = form.elements.namedItem(name);
        if (field && 'value' in field && !field.value) field.value = value;
      });
    }
  } catch (e) {}
  form.addEventListener('input', saveDraft);
  form.addEventListener('change', saveDraft);

  // The self-audit handoff fills a hidden last name. Once the visitor retypes
  // the first name, that name may not be theirs, so it is dropped.
  const firstName = form.elements.namedItem('firstName');
  const lastName = form.elements.namedItem('lastName');
  if (firstName && lastName && lastName.type === 'hidden') {
    firstName.addEventListener('input', () => { lastName.value = ''; }, { once: true });
  }
  form.addEventListener('input', event => event.target.removeAttribute?.('aria-invalid'));

  function showRetry(reason, action = 'Please try submitting again in a moment.') {
    setStatus(`${reason || 'We could not confirm your request was sent.'} Your details are still here. ${action}`, 'error');
  }

  let tokenWaits = 0;

  // After a successful send the form gives way to the confirmation step.
  const done = document.querySelector('[data-request-done]');
  function showDone() {
    if (!done) return false;
    form.hidden = true;
    // the arrival banner asks the visitor to complete the form; it is done now
    document.querySelector('[data-contact-context]')?.setAttribute('hidden', '');
    done.hidden = false;
    done.querySelector('[tabindex="-1"]')?.focus();
    return true;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (requestPending) return;
    if (!form.reportValidity()) return;

    saveDraft();
    const data = Object.fromEntries(new FormData(form).entries());
    // The Turnstile widget only shows itself when it needs the visitor; until
    // its token arrives the server would reject the request. If it still has
    // no token on the next try, explain how to reload the check.
    if (form.querySelector('.cf-turnstile') && !data['cf-turnstile-response']) {
      if (tokenWaits++ > 0) {
        showRetry('The human check did not load.', 'Check your connection, then reload this page to retry the human check.');
        return;
      }
      setStatus('Still checking that you are human. Try again in a moment.', 'error');
      return;
    }
    tokenWaits = 0; // a token is here: the next wait (after reset) starts with the grace again
    try { Object.assign(data, window.N8iVAttribution?.getPayload?.() || {}); } catch (_) {}
    let hubspotOptOut = false;
    try { hubspotOptOut = localStorage.getItem('n8iv_ga_opt_out') === '1'; } catch (e) {}
    if (hubspotOptOut) {
      data.hubspotOptOut = true;
    } else {
      const cookie = (document.cookie || '').split(';').map(value => value.trim()).find(value => value.startsWith('hubspotutk='));
      if (cookie) data.hutk = cookie.slice('hubspotutk='.length);
      data.pageUri = typeof location !== 'undefined' ? location.href : '';
      data.pageName = document.title;
    }
    setPending(true);
    setStatus('Sending your request...', '');

    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        // A field the visitor can fix: say what is wrong and take them there.
        if (response.status === 400 && result.field && result.error) {
          setStatus(result.error, 'error');
          const field = form.elements.namedItem(result.field);
          if (field && field.type !== 'hidden') {
            field.setAttribute('aria-invalid', 'true');
            field.focus();
          }
          return;
        }
        // Anything else (the human check, the origin check, the rate limit) may
        // not clear immediately: show the reason and a form-only next step.
        if (response.status >= 400 && response.status < 500 && result.error) {
          showRetry(result.error, response.status === 429 ? 'Wait a few minutes before submitting again.' : 'Reload this page to retry the human check, then submit again.');
          return;
        }
        throw new Error(result.error || 'The request could not be sent.');
      }

      if (result.ok !== true) throw new Error('The response did not confirm delivery.');
      form.reset();
      clearDraft();
      try { window.N8iVAttribution?.track?.('contact_request_sent', { form: 'contact_request' }); } catch (_) {}
      // Google Ads imports this GA4 event as the lead conversion, so it fires
      // only after the server confirms delivery. ga-init.js honours the opt-out.
      try { window.gtag?.('event', 'generate_lead', { form_id: 'contact_request' }); } catch (_) {}
      setStatus('Your request was sent. Expect a reply within 1 business day.', 'success');
      showDone();
      try {
        window.n8iv?.('identify', data.email);
        window.n8iv?.('lead', { form: 'contact_request' });
      } catch (_) { /* Tracking must not affect a confirmed submission. */ }
    } catch (error) {
      console.error(error);
      // Keep the form and draft available until delivery is confirmed.
      showRetry('We could not confirm your request was sent.', 'Check your connection and try submitting again. If this continues, return to this form later.');
    } finally {
      setPending(false);
      // Turnstile tokens are single-use; fetch a fresh one for the next submit.
      window.turnstile?.reset?.();
    }
  });
})();

// ── NEWSLETTER SIGNUP ─────────────────────────────────────────
(function initNewsletterForm() {
  const form = document.querySelector('[data-newsletter-form]');
  if (!form) return;

  const status = document.getElementById('newsletter-status');
  const button = form.querySelector('button[type="submit"]');
  const buttonHtml = button?.innerHTML || 'Subscribe';
  const GENERIC_ERROR = 'We could not add you to the list. Please try again in a moment.';
  let newsletterPending = false;

  function setStatus(message, type) {
    if (!status) return;
    status.textContent = message;
    status.className = 'form-status newsletter-status' + (type ? ' ' + type : '');
    status.setAttribute?.('data-feedback-state', type || (message ? 'pending' : 'idle'));
    form.setAttribute('data-submission-state', type || (message ? 'submitting' : 'idle'));
  }

  function setPending(pending) {
    newsletterPending = pending;
    form.setAttribute('aria-busy', String(pending));
    if (!button) return;
    button.disabled = pending;
    button.setAttribute('aria-busy', String(pending));
    button.innerHTML = pending ? 'Subscribing...' : buttonHtml;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (newsletterPending) return;
    if (!form.reportValidity()) return;

    const data = Object.fromEntries(new FormData(form).entries());
    if (!data['cf-turnstile-response']) {
      setStatus('The human check is not ready. Try again in a moment. If it does not load, reload this page. Your email is still here.', 'error');
      return;
    }

    setPending(true);
    setStatus('Subscribing...', '');
    let message = GENERIC_ERROR;

    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok !== true) {
        if (result.error) message = result.error;
        throw new Error(message);
      }

      form.reset();
      try { window.N8iVAttribution?.track?.('newsletter_signup', { form: 'insights_newsletter' }); } catch (_) {}
      setStatus("You're subscribed. Watch your inbox for the next issue.", 'success');
      try {
        window.n8iv?.('identify', data.email);
        window.n8iv?.('lead', { form: 'insights_newsletter' });
      } catch (_) { /* Tracking must not affect a confirmed submission. */ }
    } catch (error) {
      console.error(error);
      setStatus(`${message} Your email is still here. Check your connection and try again.`, 'error');
    } finally {
      setPending(false);
      // Turnstile tokens are single-use; fetch a fresh one for the next submit.
      window.turnstile?.reset?.();
    }
  });
})();

// Preserve offer context from CTA through the contact form.
(function initContactContext() {
  const context = document.querySelector('[data-contact-context]');
  const form = document.querySelector('[data-audit-request-form]');
  if (!context || !form) return;
  const params = new URLSearchParams(location.search);
  const source = form.querySelector('[name="sourcePage"]');
  if (params.get('from') === 'self-audit') {
    let result = null;
    try { result = JSON.parse(sessionStorage.getItem('n8iv_self_audit_result') || 'null'); } catch (e) {}
    const title = context.querySelector('strong');
    const note = context.querySelector('span');
    if (title) title.textContent = result ? `Your Revenue Self-Audit score: ${result.score}/100 (${result.band}).` : 'You came from the Revenue Self-Audit.';
    if (note) note.textContent = 'Your score is context for the review, not a verified attribution result. Add or confirm your details to request a free Fit Review. Your written Fit Summary follows within 48 hours after the completed review.';
    context.hidden = false;
    if (source) source.value = result ? `N8iV Revenue Self-Audit → Fit Review (score ${result.score}/100)` : 'N8iV Revenue Self-Audit → Fit Review';
    return;
  }
  if (params.get('pilot') !== 'b2b-attribution') return;
  context.hidden = false;
  if (source) source.value = 'N8iV Promotions $750 B2B Attribution Pilot';
})();

// Track meaningful conversion clicks consistently across pages.
(function initConversionTracking() {
  document.querySelectorAll('a[href*="/contact"], a[href*="b2b-attribution-pilot"], a[href*="revenue-self-audit"]').forEach(link => {
    link.addEventListener('click', () => {
      window.N8iVAttribution?.track?.('conversion_cta_clicked', {
        label: (link.textContent || '').trim().slice(0, 80),
        destination: link.getAttribute('href') || '',
        page: location.pathname
      });
    });
  });
})();

// ── 8. PROBLEM CARD HOVER PARALLAX ────────────────────────────
(function initCapabilityTabs() {
  const tabs = [...document.querySelectorAll('[data-capability-tab]')];
  if (!tabs.length) return;

  function activate(tab, moveFocus = false) {
    tabs.forEach(item => {
      const selected = item === tab;
      const panel = document.getElementById(item.dataset.capabilityTab);
      item.classList.toggle('active', selected);
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
      if (panel) {
        panel.hidden = !selected;
        panel.classList.toggle('active', selected);
      }
    });
    if (moveFocus) tab.focus();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      let next = index;
      if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = tabs.length - 1;
      activate(tabs[next], true);
    });
  });

  activate(tabs.find(tab => tab.classList.contains('active')) || tabs[0]);
})();

// Integrations scroll: a visible pause / play control (hover also pauses).
(function initStackMarquee() {
  const marquee = document.querySelector('[data-stack-marquee]');
  const toggle = document.querySelector('[data-stack-toggle]');
  if (!marquee || !toggle) return;
  const text = toggle.querySelector('.stack-toggle-text');
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    const paused = !marquee.classList.contains('is-paused');
    marquee.classList.toggle('is-paused', paused);
    toggle.dataset.paused = String(paused);
    if (text) text.textContent = paused ? 'Play' : 'Pause';
    toggle.setAttribute('aria-label', paused ? 'Play the integrations scroll' : 'Pause the integrations scroll');
  });
})();

(function initCardTilt() {
  document.querySelectorAll('.problem-card').forEach(card => {
    card.addEventListener('mousemove', e => {
      const r = card.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width  - 0.5) * 6;
      const y = ((e.clientY - r.top)  / r.height - 0.5) * 6;
      card.style.transform = `perspective(600px) rotateY(${x}deg) rotateX(${-y}deg) translateY(-4px)`;
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });
})();
