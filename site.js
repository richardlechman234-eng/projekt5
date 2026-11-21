/* =====================================================================
   Logika hlavnej stránky: hodiny a stav „Teraz ordinuje“, služby, cenník,
   poisťovne, FAQ, MHD, mapa po súhlase, menu, animácie pri scrollovaní.
   Všetky údaje berie z data.js. Text sa vkladá cez textContent (bez innerHTML).
   ===================================================================== */
(function () {
  'use strict';
  const D = window.ZUB;
  const U = window.ZUBU;
  const { h, s } = U;
  const $ = (id) => document.getElementById(id);

  /* ---------- ikony služieb (jednoduché čiarové SVG) ---------- */
  const ICONS = {
    search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4-4'],
    tooth: ['M12 5c-2-1.6-5-2-6.6 0-1.8 2.2-1.2 5.5 0 7.8.8 1.7 1.2 4.8 1.6 6.7.4 1.5 2.2 1.5 2.6 0l1-4c.4-1.2 2.4-1.2 2.8 0l1 4c.4 1.5 2.2 1.5 2.6 0 .4-1.9.8-5 1.6-6.7 1.2-2.3 1.8-5.6 0-7.8C17 3 14 3.4 12 5z'],
    sparkle: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z', 'M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z'],
    scalpel: ['M4 20l9-9', 'M13 11l6-6c1-1 2.5.5 1.5 1.5l-6 6', 'M13 11l1.5 1.5'],
    drop: ['M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z', 'M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5'],
    scan: ['M4 8V5a1 1 0 0 1 1-1h3', 'M16 4h3a1 1 0 0 1 1 1v3', 'M20 16v3a1 1 0 0 1-1 1h-3', 'M8 20H5a1 1 0 0 1-1-1v-3', 'M4 12h16'],
    bolt: ['M13 2L4 14h7l-1 8 9-12h-7z']
  };
  const icon = (name) => s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, (ICONS[name] || ICONS.tooth).map((d) => s('path', { d })));
  U.icon = icon;

  /* ---------- odkazy na Google (z data.js) ---------- */
  document.querySelectorAll('[data-g]').forEach((a) => { if (D.google[a.dataset.g]) a.href = D.google[a.dataset.g]; });

  /* ---------- objednanie konkrétnej služby (z chrupu, služieb, cenníka) ---------- */
  function book(serviceId) {
    window.dispatchEvent(new CustomEvent('zub:book', { detail: { id: serviceId } }));
  }
  U.book = book;

  /* ---------- ordinačné hodiny + stav ---------- */
  const DAY_CAP = ['', 'Pondelok', 'Utorok', 'Streda', 'Štvrtok', 'Piatok', 'Sobota', 'Nedeľa'];
  const DAY_IN = ['', 'v pondelok', 'v utorok', 'v stredu', 'vo štvrtok', 'v piatok', 'v sobotu', 'v nedeľu'];

  function renderHoursTable() {
    const body = $('hours-body');
    if (!body) return;
    const { day } = U.nowParts();
    const todayHoliday = U.isHoliday(U.todayISO());
    body.replaceChildren();
    for (let d = 1; d <= 7; d++) {
      const x = D.hours[d];
      const tr = h('tr', { class: [d === day ? 'today' : '', x ? '' : 'off'].join(' ').trim() || null },
        h('td', { text: DAY_CAP[d] }),
        h('td', { text: x ? `${x.from} – ${x.to}` : 'neordinuje' }),
        h('td', { text: d === day && todayHoliday ? 'dnes sviatok' : (x && x.note) || '' })
      );
      if (d === day) tr.setAttribute('aria-current', 'date');
      body.append(tr);
    }
  }

  // „Teraz ordinuje“ / „Dnes ordinuje od …“ / „Zatvorené“
  function openStatus() {
    const { day, minutes } = U.nowParts();
    const todayISO = U.todayISO();
    const H = D.hours;
    const today = !U.isHoliday(todayISO) && H[day];
    if (today && minutes >= U.toMin(today.from) && minutes < U.toMin(today.to)) {
      return { state: 'open', text: `Teraz ordinuje · do ${today.to}` };
    }
    if (today && minutes < U.toMin(today.from)) {
      return { state: 'later', text: `Dnes ordinuje od ${today.from}` };
    }
    for (let i = 1; i <= 14; i++) {
      const iso = U.addDays(todayISO, i);
      const wd = U.weekday(iso);
      if (!H[wd] || U.isHoliday(iso)) continue;
      const when = i === 1 ? 'zajtra' : DAY_IN[wd];
      return { state: 'closed', text: `Zatvorené · ordinuje ${when} od ${H[wd].from}` };
    }
    return { state: 'closed', text: 'Zatvorené' };
  }

  function renderStatus() {
    const st = openStatus();
    document.querySelectorAll('[data-open-status]').forEach((el) => {
      el.textContent = st.text;
      el.classList.toggle('is-open', st.state === 'open');
    });
    document.querySelectorAll('[data-open-status-pill]').forEach((el) => {
      el.querySelector('[data-open-text]').textContent = st.text;
      el.classList.toggle('is-open', st.state === 'open');
      el.classList.toggle('is-closed', st.state === 'closed');
    });
    renderHoursTable();
  }
  renderStatus();
  setInterval(renderStatus, 60000);

  /* ---------- služby ---------- */
  const grid = $('services-grid');
  if (grid) {
    D.services.forEach((svc) => {
      grid.append(h('article', { class: 'svc reveal' },
        h('div', { class: 'svc-ico' }, icon(svc.icon)),
        h('h3', {}, svc.name, svc.verify ? h('span', { class: 'badge', text: 'overiť' }) : null),
        h('p', { text: svc.short }),
        h('button', { type: 'button', class: 'svc-link', 'aria-label': `Objednať: ${svc.name}`, onclick: () => book(svc.id), text: 'Objednať' })
      ));
    });
  }

  /* ---------- cenník (akordeón) ---------- */
  const priceText = (p) => (p === 'insurance' ? null : p);
  const pricing = $('pricing');
  if (pricing) {
    D.priceList.forEach((cat, idx) => {
      const tbody = h('tbody');
      cat.items.forEach((it) => {
        const pt = priceText(it.price);
        tbody.append(h('tr', {},
          h('td', { text: it.name }),
          h('td', { class: 'p-inc', text: it.includes }),
          h('td', { class: 'p-price' }, pt ? h('span', { class: pt.includes('[') ? 'p-fill' : '', text: pt }) : h('span', { class: 'p-ins', text: 'hradí poisťovňa' })),
          h('td', { class: 'p-act' }, h('button', {
            type: 'button', class: 'btn btn-ghost btn-sm', 'aria-label': `Objednať: ${it.name}`, onclick: () => book(it.service), text: 'Objednať'
          }))
        ));
      });
      pricing.append(h('details', { class: 'price-cat', open: idx === 0 },
        h('summary', {}, h('span', {}, cat.category, h('small', { text: `${cat.items.length} položky` })), h('span', { class: 'chev', 'aria-hidden': 'true' })),
        h('table', { class: 'price-table' },
          h('caption', { class: 'sr-only', text: `Cenník – ${cat.category}` }),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Služba' }), h('th', { scope: 'col', text: 'Čo zahŕňa' }), h('th', { scope: 'col', text: 'Cena' }), h('th', { scope: 'col' }, h('span', { class: 'sr-only', text: 'Objednanie' })))),
          tbody)
      ));
    });
  }

  /* ---------- poisťovne ---------- */
  const ins = $('insurers');
  if (ins) D.insurers.forEach((n) => ins.append(h('li', { text: n })));

  /* ---------- FAQ ---------- */
  const faq = $('faq-list');
  if (faq) {
    D.faq.forEach((f) => {
      const a = h('div', { class: 'faq-a' }, h('p', { text: f.a }));
      if (f.link) {
        const ext = /^https?:/.test(f.link.href);
        a.append(h('p', {}, h('a', { href: f.link.href, target: ext ? '_blank' : null, rel: ext ? 'noopener noreferrer' : null, text: f.link.text + (ext ? ' ↗' : ' →') })));
      }
      faq.append(h('details', {}, h('summary', {}, h('span', { text: f.q }), h('span', { class: 'chev', 'aria-hidden': 'true' })), a));
    });
  }

  /* ---------- MHD ---------- */
  const tr = $('transit');
  if (tr) {
    D.transit.stops.forEach((st) => {
      tr.append(h('div', { class: 'stop' },
        h('span', { class: 'stop-label', text: st.label }),
        h('h4', { text: st.name }),
        st.lines.map((l) => h('div', { class: 'line-row' },
          h('span', { class: `line-badge ${l.type}`, 'aria-label': `${l.type === 'tram' ? 'Električka' : l.type === 'night' ? 'Nočný spoj' : 'Autobus'} ${l.no}`, text: l.no }),
          h('span', { text: l.route }))),
        h('div', { class: 'stop-meta' },
          h('span', { text: st.walk }),
          h('a', { href: st.url, target: '_blank', rel: 'noopener noreferrer', text: 'Odchody na imhd.sk ↗' }))
      ));
    });
    const fs = D.transit.fromStation;
    tr.append(h('div', { class: 'stop' },
      h('span', { class: 'stop-label', text: fs.title }),
      h('ol', { class: 'route-steps' }, fs.steps.map((t) => h('li', { text: t }))),
      h('div', { class: 'stop-meta' }, h('span', { text: `Čas: ${fs.time}` }))
    ));
  }
  const park = $('parking-text');
  if (park) park.textContent = D.parking;

  /* ---------- e-mail a hodnotenie ---------- */
  const em = $('contact-email');
  if (em && D.email) em.replaceChildren(h('a', { href: `mailto:${D.email}`, text: D.email }));
  const rb = $('rating-big');
  if (rb && D.google.rating) {
    rb.replaceChildren(
      h('strong', { text: `${String(D.google.rating).replace('.', ',')} ★` }),
      h('span', { text: `${D.google.reviewCount} recenzií na Google` }));
  }

  /* ---------- mapa Google: až po súhlase alebo kliknutí ----------
     Bez súhlasu sa mapa načíta len po kliknutí na „Zobraziť mapu“ (len pre túto návštevu).
     So súhlasom „Mapy“ sa načíta sama, keď k nej návštevník doscrolluje. */
  const mapBox = $('map');
  if (mapBox) {
    const placeholder = [...mapBox.childNodes];
    const loadMap = () => {
      if (mapBox.classList.contains('loaded')) return;
      mapBox.replaceChildren(h('iframe', {
        title: 'Mapa – Poliklinika Karlova Ves, Líščie údolie 57, Bratislava',
        loading: 'lazy', referrerpolicy: 'no-referrer-when-downgrade', src: D.google.embedUrl
      }));
      mapBox.classList.add('loaded');
    };
    const unloadMap = () => {
      if (!mapBox.classList.contains('loaded')) return;
      mapBox.replaceChildren(...placeholder);
      mapBox.classList.remove('loaded');
    };
    $('map-load').addEventListener('click', loadMap);
    let watch = null;
    const loadWhenVisible = () => {
      if (!('IntersectionObserver' in window)) { loadMap(); return; }
      watch?.disconnect();
      watch = new IntersectionObserver((en) => { if (en.some((e) => e.isIntersecting)) { watch.disconnect(); loadMap(); } }, { rootMargin: '300px' });
      watch.observe(mapBox);
    };
    if (window.ZubConsent && window.ZubConsent.maps) loadWhenVisible();
    window.addEventListener('zub:consent', (e) => {
      if (e.detail.maps) loadWhenVisible();
      else { watch?.disconnect(); unloadMap(); }
    });
  }

  /* ---------- navigácia: tieň pri scrollovaní, mobilné menu ---------- */
  const nav = $('nav');
  const menu = $('menu');
  const menuBtn = $('menu-btn');
  const bar = $('action-bar');
  function onScroll() {
    nav?.classList.toggle('scrolled', window.scrollY > 10);
    bar?.classList.toggle('show', window.scrollY > 300);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  function setMenu(open) {
    if (!menu) return;
    // menu sa zobrazí tesne pod lištou (výška topbaru + pruhu návrhu sa mení)
    document.documentElement.style.setProperty('--nav-top', `${Math.max(0, nav.getBoundingClientRect().bottom)}px`);
    menu.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Zavrieť menu' : 'Otvoriť menu');
    document.body.classList.toggle('locked', open);
  }
  menuBtn?.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  menu?.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu?.classList.contains('open')) { setMenu(false); menuBtn.focus(); }
  });
  window.matchMedia('(min-width: 981px)').addEventListener('change', (m) => { if (m.matches) setMenu(false); });

  /* ---------- animácie pri scrollovaní ---------- */
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('in'));
  }
})();
