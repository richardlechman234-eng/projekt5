/* =====================================================================
   Administrácia rezervácií (admin.html)
   - OSTRÝ režim: prihlásenie cez Supabase Auth (e-mail + heslo). Čítať a meniť
     stav smie iba používateľ z tabuľky admins (RLS v supabase/schema.sql).
   - DEMO režim (prázdne supabase.url v data.js): bez prihlásenia, s ukážkovými,
     zjavne vymyslenými dátami + žiadosťami odoslanými v demo režime na webe.
   Všetky údaje pacientov sa vkladajú cez textContent (žiadne innerHTML).
   ===================================================================== */
(function () {
  'use strict';
  const D = window.ZUB;
  const U = window.ZUBU;
  const { h } = U;
  const $ = (id) => document.getElementById(id);

  const STATUS = { pending: 'Čaká', confirmed: 'Potvrdené', rejected: 'Zamietnuté', cancelled: 'Zrušené' };
  const FILTERS = [
    { id: 'all', label: 'Všetky', test: () => true },
    { id: 'pending', label: 'Čakajúce', test: (r) => r.status === 'pending' },
    { id: 'confirmed', label: 'Potvrdené', test: (r) => r.status === 'confirmed' },
    { id: 'rejected', label: 'Zamietnuté', test: (r) => r.status === 'rejected' },
    { id: 'cancelled-patient', label: 'Zrušené pacientom', test: (r) => r.status === 'cancelled' && r.cancelled_by === 'patient' },
    { id: 'cancelled', label: 'Všetky zrušené', test: (r) => r.status === 'cancelled' }
  ];
  const ui = { view: 'day', date: U.todayISO(), filter: 'all' };
  let rows = [];
  let sb = null;

  /* ---------- pomocné ---------- */
  let toastTimer;
  function toast(msg, bad) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.toggle('bad', !!bad);
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, bad ? 7000 : 3000);
  }
  const weekStart = (iso) => U.addDays(iso, 1 - U.weekday(iso));
  const range = () => (ui.view === 'day' ? [ui.date, ui.date] : [weekStart(ui.date), U.addDays(weekStart(ui.date), 6)]);
  const ago = (ts) => {
    const min = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
    if (min < 1) return 'práve teraz';
    if (min < 60) return `pred ${min} min`;
    const hr = Math.round(min / 60);
    if (hr < 24) return `pred ${hr} h`;
    const d = Math.round(hr / 24);
    return d === 1 ? 'včera' : `pred ${d} dňami`;
  };
  const fmtDateTime = (ts) => new Intl.DateTimeFormat('sk-SK', { timeZone: 'Europe/Bratislava', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));

  /* ---------- DEMO dáta ---------- */
  const DEMO_STATUS_KEY = 'zub-demo-admin-status';
  function demoRows() {
    const today = U.todayISO();
    const services = D.services.map((x) => x.name);
    const out = [];
    let n = 1;
    // ukážkové žiadosti na najbližších 10 ordinačných dní
    for (let i = -2, made = 0; made < 10 && i < 30; i++) {
      const iso = U.addDays(today, i);
      const hrs = D.hours[U.weekday(iso)];
      if (!hrs || U.isHoliday(iso)) continue;
      made++;
      const slots = (() => { const s = []; for (let m = U.toMin(hrs.from); m + D.booking.slotMinutes <= U.toMin(hrs.to); m += D.booking.slotMinutes) s.push(U.fromMin(m)); return s; })();
      const count = 2 + ((i + 7) % 3);
      for (let k = 0; k < count; k++) {
        const slot = slots[(k * 3 + i + 7) % slots.length];
        const variant = (n + i) % 7;
        const status = i < 0 ? (variant === 3 ? 'cancelled' : 'confirmed') : ['pending', 'pending', 'confirmed', 'cancelled', 'pending', 'rejected', 'confirmed'][variant];
        out.push({
          id: `sample-${n}`, demo: 'sample', created_at: new Date(Date.now() - (n * 37 + 20) * 60000).toISOString(),
          service: services[(n + k) % services.length], date: iso, time_slot: slot,
          name: `Ukážkový pacient ${n}`, phone: `0900 000 ${String(n).padStart(3, '0')}`, email: `ukazka${n}@example.com`,
          new_patient: n % 3 === 0, note: n % 4 === 0 ? '[ukážka] bolesť zuba vpravo dole' : null,
          status, code: `UKZ${String(n).padStart(3, '0')}`,
          cancelled_at: status === 'cancelled' ? new Date(Date.now() - n * 3600e3).toISOString() : null,
          cancelled_by: status === 'cancelled' ? 'patient' : null,
          cancel_reason: status === 'cancelled' ? ['Nemôžem prísť', 'Termín mi nevyhovuje', 'Iné'][n % 3] : null
        });
        n++;
      }
    }
    let overrides = {};
    try { overrides = JSON.parse(localStorage.getItem(DEMO_STATUS_KEY)) || {}; } catch (_) { /* */ }
    out.forEach((r) => { if (overrides[r.id]) r.status = overrides[r.id]; });
    // žiadosti odoslané v demo režime na webe
    return out.concat(U.demo.all().map((r) => Object.assign({ demo: 'mine' }, r)));
  }

  /* ---------- načítanie ---------- */
  async function load() {
    const [from, to] = range();
    if (!U.live) {
      rows = demoRows().filter((r) => r.date >= from && r.date <= to);
      render();
      return;
    }
    $('view').replaceChildren(h('p', { class: 'empty', text: 'Načítavam…' }));
    const { data, error } = await sb.from('reservations')
      .select('id, created_at, service, date, time_slot, name, phone, email, new_patient, note, status, code, cancelled_at, cancelled_by, cancel_reason, anonymized_at')
      .gte('date', from).lte('date', to)
      .order('date').order('time_slot');
    if (error) {
      console.error(error);
      $('view').replaceChildren(h('p', { class: 'empty', text: 'Rezervácie sa nepodarilo načítať. Skontrolujte pripojenie a skúste „Obnoviť“.' }));
      return;
    }
    rows = (data || []).map((r) => Object.assign(r, { time_slot: String(r.time_slot).slice(0, 5) }));
    render();
  }

  async function setStatus(r, status) {
    const verb = status === 'confirmed' ? 'potvrdiť' : 'zamietnuť';
    const ok = await U.confirmDialog({
      title: `Naozaj ${verb} termín?`,
      text: `${r.name}, ${U.skDate(r.date, true)} o ${r.time_slot} – ${r.service}. Pacienta o zmene informujte telefonicky alebo e-mailom.`,
      ok: status === 'confirmed' ? 'Potvrdiť' : 'Zamietnuť', cancel: 'Späť', danger: status !== 'confirmed'
    });
    if (!ok) return;
    if (!U.live) {
      if (r.demo === 'mine') U.demo.update(r.id, { status });
      else {
        let o = {};
        try { o = JSON.parse(localStorage.getItem(DEMO_STATUS_KEY)) || {}; } catch (_) { /* */ }
        o[r.id] = status;
        try { localStorage.setItem(DEMO_STATUS_KEY, JSON.stringify(o)); } catch (_) { /* */ }
      }
      toast(status === 'confirmed' ? 'Termín potvrdený (ukážka).' : 'Termín zamietnutý (ukážka).');
      load();
      return;
    }
    const { error } = await sb.from('reservations').update({ status }).eq('id', r.id);
    if (error) { console.error(error); toast('Zmena sa neuložila. Skúste to znova.', true); return; }
    toast(status === 'confirmed' ? 'Termín potvrdený.' : 'Termín zamietnutý.');
    load();
  }

  /* ---------- vykreslenie ---------- */
  function renderFilters() {
    const box = $('filters');
    box.replaceChildren(...FILTERS.map((f) => h('button', {
      type: 'button', class: 'zone-chip', 'aria-pressed': String(ui.filter === f.id),
      onclick: () => { ui.filter = f.id; render(); }
    }, f.label, h('span', { text: `(${rows.filter(f.test).length})` }))));
  }

  function card(r) {
    const telHref = 'tel:' + U.normPhone(r.phone).replace(/^0/, '+421');
    const meta = h('p', { class: 'res-meta' },
      h('a', { href: telHref, text: r.phone }),
      h('a', { href: `mailto:${r.email}`, text: r.email }),
      h('span', { text: `kód ${r.code}` }),
      h('span', { text: `prijaté ${ago(r.created_at)}` }));
    const main = h('div', { class: 'res-main' },
      h('h3', {}, r.name,
        r.new_patient ? h('span', { class: 'tag-new', text: 'nový pacient' }) : null,
        r.demo ? h('span', { class: 'tag-demo', text: r.demo === 'sample' ? 'Ukážka' : 'Demo z webu' }) : null),
      h('p', { class: 'res-meta' }, h('span', { text: r.service })),
      meta,
      r.note ? h('p', { class: 'res-note', text: `Poznámka: ${r.note}` }) : null,
      r.status === 'cancelled'
        ? h('p', { class: 'cancel-note', text: `${r.cancelled_by === 'patient' ? 'Zrušené pacientom' : 'Zrušené ambulanciou'}${r.cancelled_at ? ' ' + fmtDateTime(r.cancelled_at) : ''}${r.cancel_reason ? ' · dôvod: ' + r.cancel_reason : ''}` })
        : null);
    const side = h('div', { class: 'res-side' },
      h('span', { class: `st st-${r.status}`, text: r.status === 'cancelled' && r.cancelled_by === 'patient' ? 'Zrušené pacientom' : STATUS[r.status] }));
    if (r.status === 'pending') {
      side.append(
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => setStatus(r, 'confirmed'), 'aria-label': `Potvrdiť termín ${r.time_slot} – ${r.name}`, text: 'Potvrdiť' }),
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => setStatus(r, 'rejected'), 'aria-label': `Zamietnuť termín ${r.time_slot} – ${r.name}`, text: 'Zamietnuť' }));
    } else if (r.status === 'confirmed') {
      side.append(h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => setStatus(r, 'rejected'), text: 'Zamietnuť' }));
    }
    return h('article', { class: `res s-${r.status}` }, h('div', { class: 'res-time', text: r.time_slot }), main, side);
  }

  function render() {
    const [from, to] = range();
    $('period').textContent = ui.view === 'day'
      ? U.skDate(from, true)
      : `${U.skDate(from).replace(/ \d{4}$/, '')} – ${U.skDate(to)}`;
    document.querySelectorAll('.seg-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === ui.view)));
    renderFilters();
    const f = FILTERS.find((x) => x.id === ui.filter);
    const list = rows.filter(f.test).sort((a, b) => (a.date + a.time_slot).localeCompare(b.date + b.time_slot));
    const view = $('view');

    if (ui.view === 'day') {
      const hrs = D.hours[U.weekday(ui.date)];
      const info = U.isHoliday(ui.date) ? 'Sviatok / zatvorené' : hrs ? `Ordinačné hodiny ${hrs.from} – ${hrs.to}${hrs.note ? ' · ' + hrs.note : ''}` : 'Neordinuje sa';
      view.replaceChildren(
        h('p', { class: 'note', text: info }),
        list.length ? h('div', { class: 'res-list' }, list.map(card)) : h('p', { class: 'empty', text: 'Na tento deň nie sú žiadne žiadosti (s týmto filtrom).' }));
      return;
    }
    // týždeň
    const today = U.todayISO();
    const days = [];
    for (let i = 0; i < 7; i++) {
      const iso = U.addDays(from, i);
      const items = list.filter((r) => r.date === iso);
      const off = !D.hours[U.weekday(iso)] || U.isHoliday(iso);
      days.push(h('section', { class: `wk-day${iso === today ? ' is-today' : ''}${off ? ' is-off' : ''}`, 'aria-label': U.skDate(iso, true) },
        h('button', { type: 'button', class: 'wk-head', onclick: () => { ui.view = 'day'; ui.date = iso; load(); } },
          `${U.DAY_SHORT[U.weekday(iso)]} ${Number(iso.slice(8))}. ${Number(iso.slice(5, 7))}.`,
          h('small', { text: off ? 'neordinuje' : `${items.length} ${items.length === 1 ? 'žiadosť' : items.length >= 2 && items.length <= 4 ? 'žiadosti' : 'žiadostí'}` })),
        h('div', { class: 'wk-items' }, items.map((r) => h('button', {
          type: 'button', class: `wk-item s-${r.status}`, title: `${STATUS[r.status]} – ${r.service}`,
          onclick: () => { ui.view = 'day'; ui.date = iso; load(); }
        }, h('b', { text: r.time_slot }), r.name)))
      ));
    }
    view.replaceChildren(h('div', { class: 'week' }, days));
  }

  /* ---------- ovládanie ---------- */
  document.querySelectorAll('.seg-btn').forEach((b) => b.addEventListener('click', () => { ui.view = b.dataset.view; load(); }));
  $('prev').addEventListener('click', () => { ui.date = U.addDays(ui.date, ui.view === 'day' ? -1 : -7); load(); });
  $('next').addEventListener('click', () => { ui.date = U.addDays(ui.date, ui.view === 'day' ? 1 : 7); load(); });
  $('today').addEventListener('click', () => { ui.date = U.todayISO(); load(); });
  $('refresh').addEventListener('click', load);

  /* ---------- štart: demo alebo prihlásenie ---------- */
  function showApp(userText) {
    $('login').hidden = true;
    $('app').hidden = false;
    $('adm-user').textContent = userText;
    load();
  }
  function showLogin(msg) {
    $('app').hidden = true;
    $('login').hidden = false;
    const e = $('login-error');
    e.hidden = !msg;
    e.textContent = msg || '';
  }

  if (!U.live) {
    $('demo-banner').hidden = false;
    $('logout').hidden = true;
    showApp('Demo režim – bez prihlásenia');
    return;
  }

  // supabase-js je uložená priamo na webe (vendor/supabase.js) – nič sa nenačítava z cudzích serverov
  // (načíta sa iba v ostrom režime – demo ju nepotrebuje)
  const lib = document.createElement('script');
  lib.src = 'vendor/supabase.js?v=1';
  lib.onerror = () => showLogin('Nepodarilo sa načítať prihlasovanie. Obnovte stránku.');
  lib.onload = start;
  document.head.append(lib);

  function start() {
    sb = window.supabase.createClient(D.supabase.url, D.supabase.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'zub-admin' }
    });

    async function enter(session) {
      const { data: ok, error } = await sb.rpc('is_admin');
      if (error || ok !== true) {
        await sb.auth.signOut();
        showLogin(error ? 'Nepodarilo sa overiť účet. Skúste to znova.' : 'Tento účet nemá prístup k rezerváciám.');
        return;
      }
      showApp(session.user.email || '');
    }

    $('login-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const f = ev.target.elements;
      const btn = $('login-btn');
      btn.disabled = true; btn.textContent = 'Prihlasujem…';
      const { data, error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
      btn.disabled = false; btn.textContent = 'Prihlásiť sa';
      if (error) { showLogin('Nesprávny e-mail alebo heslo.'); f.password.value = ''; f.password.focus(); return; }
      f.password.value = '';
      enter(data.session);
    });
    $('logout').addEventListener('click', async () => { await sb.auth.signOut(); rows = []; showLogin(); });

    sb.auth.getSession().then(({ data }) => { if (data.session) enter(data.session); else showLogin(); });
  }
})();
