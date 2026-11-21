/* =====================================================================
   Rezervácia termínu: výber služby, vlastný kalendár, časové sloty,
   kontrola údajov, ochrana proti spamu, odoslanie do Supabase (RPC
   create_reservation) alebo DEMO režim, potvrdenie a .ics súbor.
   Nastavenia (dĺžka slotu, sviatky, lehoty) sú v data.js → booking.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.ZUB;
  const U = window.ZUBU;
  const { h } = U;
  const $ = (id) => document.getElementById(id);
  const form = $('booking');
  if (!form) return;

  const F = form.elements;
  const select = $('b-service');
  const calBox = $('cal');
  const slotsBox = $('slots');
  const slotsTitle = $('slots-title');
  const err = $('b-error');
  const submitBtn = $('b-submit');
  const openedAt = Date.now();            // ochrana proti robotom: odoslanie skôr ako za 3 s = robot
  let sending = false;                    // blokovanie dvojitého odoslania

  const state = { date: null, time: null, month: null, taken: {}, last: null };

  /* ---------- texty podľa nastavení ---------- */
  if (!U.live) $('demo-note').hidden = false;
  $('b-legal').textContent = `Objednávka je nezáväzná žiadosť o termín – platí až naše potvrdenie telefonicky alebo e-mailom. Údaje použijeme len na vybavenie objednávky a ${D.booking.retentionMonths} mesiacov po termíne ich anonymizujeme.`;

  /* ---------- služby ---------- */
  select.append(new Option('Vyberte službu…', ''));
  D.services.forEach((svc) => select.append(new Option(svc.name, svc.id)));
  select.append(new Option('Iné / neviem', 'ine'));
  const svcName = (id) => (D.services.find((x) => x.id === id) || { name: 'Iné / neviem' }).name;

  function serviceHint() {
    const svc = D.services.find((x) => x.id === select.value);
    const hint = $('b-service-hint');
    if (svc && svc.days) {
      hint.textContent = `${svc.name}: termíny len v ${svc.days.map((d) => U.DAY_NAMES[d]).join(' a ')} (chirurgické dni).`;
      hint.hidden = false;
    } else if (select.value === 'akutne') {
      hint.textContent = 'Pri akútnej bolesti nám radšej zavolajte na ' + D.phoneDisplay + ' – online žiadosť čaká na potvrdenie.';
      hint.hidden = false;
    } else hint.hidden = true;
  }
  select.addEventListener('change', () => {
    serviceHint();
    // ak vybraný deň pre službu neplatí, zrušiť ho
    if (state.date && U.dayStatus(state.date, select.value) !== 'open') { state.date = null; state.time = null; renderSlots(); }
    renderCal();
    summary();
  });

  // objednanie z chrupu / služieb / cenníka
  window.addEventListener('zub:book', (e) => {
    const id = e.detail && e.detail.id;
    if (id && [...select.options].some((o) => o.value === id)) select.value = id;
    select.dispatchEvent(new Event('change'));
    if (!$('b-done').hidden) showForm();
    $('objednat').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setTimeout(() => (calBox.querySelector('.cal-day[tabindex="0"]') || select).focus({ preventScroll: true }), 650);
  });

  /* ---------- obsadené termíny ---------- */
  // Vráti zoznam obsadených časov pre deň. Databáza vracia IBA časy – žiadne osobné údaje.
  async function loadTaken(iso, force) {
    if (state.taken[iso] && !force) return state.taken[iso];
    let list;
    if (U.live) {
      const rows = await U.rpc('get_taken_slots', { p_date: iso });
      list = (rows || []).map((r) => String(r.time_slot || r).slice(0, 5));
    } else {
      const mine = U.demo.all().filter((r) => r.date === iso && ['pending', 'confirmed'].includes(r.status)).map((r) => r.time_slot);
      list = [...new Set([...U.demo.fakeTaken(iso), ...mine])];
    }
    state.taken[iso] = list;
    return list;
  }
  // celý mesiac naraz (na označenie plne obsadených dní)
  async function loadMonthTaken(days) {
    if (U.live) {
      try {
        const rows = await U.rpc('get_taken_range', { p_from: days[0], p_to: days[days.length - 1] });
        const map = {};
        (rows || []).forEach((r) => { (map[r.date] = map[r.date] || []).push(String(r.time_slot).slice(0, 5)); });
        days.forEach((d) => { state.taken[d] = map[d] || []; });
      } catch (e) { /* nevadí – obsadenosť sa načíta po výbere dňa */ }
    } else {
      await Promise.all(days.map((d) => loadTaken(d)));
    }
  }

  /* ---------- kalendár ---------- */
  const today = U.todayISO();
  const lastDay = U.addDays(today, D.booking.daysAhead);
  state.month = today.slice(0, 7);
  const monthAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  const STATUS_TEXT = {
    past: 'nedá sa objednať', far: 'príliš ďaleko dopredu', weekend: 'víkend – neordinujeme', closed: 'neordinujeme',
    holiday: 'sviatok – neordinujeme', service: 'táto služba sa v tento deň neobjednáva', full: 'plne obsadené', open: 'voľné termíny'
  };

  function dayFull(iso) {
    const t = state.taken[iso];
    if (!t) return false;
    return U.slotsFor(iso).every((x) => t.includes(x));
  }

  function renderCal(focusIso) {
    const ym = state.month;
    const [y, m] = ym.split('-').map(Number);
    const first = `${ym}-01`;
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const lead = U.weekday(first) - 1;

    const prev = h('button', { type: 'button', class: 'cal-nav', 'aria-label': 'Predchádzajúci mesiac', text: '‹' });
    const next = h('button', { type: 'button', class: 'cal-nav', 'aria-label': 'Nasledujúci mesiac', text: '›' });
    prev.disabled = ym <= today.slice(0, 7);
    next.disabled = ym >= lastDay.slice(0, 7);
    prev.addEventListener('click', () => { state.month = monthAdd(ym, -1); renderCal(); refreshMonth(); });
    next.addEventListener('click', () => { state.month = monthAdd(ym, 1); renderCal(); refreshMonth(); });

    const title = `${U.MONTHS[m - 1]} ${y}`;
    const grid = h('div', { class: 'cal-grid', role: 'group', 'aria-label': `Kalendár – ${title}. Šípkami sa presúvate po dňoch.` });
    ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'].forEach((d) => grid.append(h('span', { class: 'cal-dow', 'aria-hidden': 'true', text: d })));
    for (let i = 0; i < lead; i++) grid.append(h('span', { class: 'cal-day blank', 'aria-hidden': 'true' }));

    let tabTarget = null;
    const cells = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${ym}-${String(d).padStart(2, '0')}`;
      let st = U.dayStatus(iso, select.value);
      if (st === 'open' && dayFull(iso)) st = 'full';
      const btn = h('button', {
        type: 'button', class: `cal-day ${st === 'open' ? 'open' : st === 'full' ? 'full' : 'off'}${iso === today ? ' today' : ''}`,
        'data-iso': iso, tabindex: '-1',
        'aria-label': `${U.skDate(iso, true)}, ${STATUS_TEXT[st]}`,
        'aria-disabled': st === 'open' ? null : 'true',
        'aria-pressed': state.date === iso ? 'true' : 'false',
        text: String(d)
      });
      cells.push(btn);
      if (state.date === iso) tabTarget = btn;
      grid.append(btn);
    }
    if (!tabTarget) tabTarget = cells.find((c) => c.classList.contains('open')) || cells[0];
    tabTarget.tabIndex = 0;

    grid.addEventListener('click', (e) => {
      const b = e.target.closest('.cal-day[data-iso]');
      if (b && b.classList.contains('open')) pickDate(b.dataset.iso);
    });
    grid.addEventListener('keydown', (e) => {
      const b = e.target.closest('.cal-day[data-iso]');
      if (!b) return;
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (step) {
        e.preventDefault();
        const target = U.addDays(b.dataset.iso, step);
        if (target.slice(0, 7) !== state.month) {
          if (target < today.slice(0, 7) + '-01' || target > lastDay) return;
          state.month = target.slice(0, 7);
          renderCal(target);
          refreshMonth();
          return;
        }
        const nb = grid.querySelector(`[data-iso="${target}"]`);
        if (nb) { cells.forEach((c) => { c.tabIndex = -1; }); nb.tabIndex = 0; nb.focus(); }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (b.classList.contains('open')) pickDate(b.dataset.iso);
      }
    });

    calBox.replaceChildren(
      h('div', { class: 'cal-head' }, prev, h('h4', { 'aria-live': 'polite', text: title }), next),
      grid,
      h('div', { class: 'cal-legend', 'aria-hidden': 'true' },
        h('span', {}, h('i', { class: 'lg-open' }), 'voľný deň'),
        h('span', {}, h('i', { class: 'lg-sel' }), 'vybraný'),
        h('span', {}, h('i', { class: 'lg-off' }), 'neordinujeme / obsadené'))
    );
    if (focusIso) {
      const fb = grid.querySelector(`[data-iso="${focusIso}"]`);
      if (fb) { cells.forEach((c) => { c.tabIndex = -1; }); fb.tabIndex = 0; fb.focus(); }
    }
  }

  async function refreshMonth() {
    const [y, m] = state.month.split('-').map(Number);
    const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const days = [];
    for (let d = 1; d <= n; d++) {
      const iso = `${state.month}-${String(d).padStart(2, '0')}`;
      if (U.dayStatus(iso) === 'open') days.push(iso);
    }
    if (!days.length) return;
    const focused = document.activeElement?.dataset?.iso;
    await loadMonthTaken(days);
    renderCal(focused && calBox.contains(document.activeElement) ? focused : undefined);
  }

  async function pickDate(iso) {
    state.date = iso;
    state.time = null;
    renderCal(iso);
    await renderSlots(true);
    summary();
  }

  /* ---------- časové sloty ---------- */
  async function renderSlots(force) {
    if (!state.date) {
      slotsTitle.textContent = 'Najprv vyberte deň v kalendári.';
      slotsBox.replaceChildren();
      return;
    }
    slotsTitle.textContent = `Voľné časy – ${U.skDate(state.date, true)}`;
    slotsBox.replaceChildren(h('p', { class: 'slots-loading', text: 'Načítavam voľné termíny…' }));
    let taken = [];
    try {
      taken = await loadTaken(state.date, force);
    } catch (e) {
      slotsBox.replaceChildren(h('p', { class: 'form-error', text: `Obsadenosť sa nepodarilo načítať. Skúste to znova alebo zavolajte na ${D.phoneDisplay}.` }));
      return;
    }
    const all = U.slotsFor(state.date);
    const free = all.filter((t) => !taken.includes(t));
    if (!free.length) {
      slotsBox.replaceChildren(h('p', { class: 'slots-loading', text: 'Tento deň je už obsadený. Vyberte iný deň.' }));
      renderCal();
      return;
    }
    const btns = all.map((t) => {
      const isTaken = taken.includes(t);
      const b = h('button', {
        type: 'button', class: 'slot', role: 'radio', 'data-time': t,
        'aria-checked': state.time === t ? 'true' : 'false',
        'aria-label': isTaken ? `${t} – obsadené` : t,
        tabindex: '-1', text: t
      });
      b.disabled = isTaken;
      return b;
    });
    const firstOk = btns.find((b) => b.getAttribute('aria-checked') === 'true') || btns.find((b) => !b.disabled);
    if (firstOk) firstOk.tabIndex = 0;
    btns.forEach((b, i) => b.style.setProperty('animation-delay', `${Math.min(i, 20) * 18}ms`));
    slotsBox.replaceChildren(...btns);
  }
  function pickTime(t) {
    state.time = t;
    slotsBox.querySelectorAll('.slot').forEach((b) => {
      const on = b.dataset.time === t;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    summary();
  }
  slotsBox.addEventListener('click', (e) => {
    const b = e.target.closest('.slot');
    if (b && !b.disabled) pickTime(b.dataset.time);
  });
  slotsBox.addEventListener('keydown', (e) => {
    const b = e.target.closest('.slot');
    if (!b) return;
    const list = [...slotsBox.querySelectorAll('.slot:not([disabled])')];
    const i = list.indexOf(b);
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (dir) {
      e.preventDefault();
      const n = list[(i + dir + list.length) % list.length];
      pickTime(n.dataset.time);
      n.focus();
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      pickTime(b.dataset.time);
    }
  });

  /* ---------- zhrnutie ---------- */
  function summary() {
    const box = $('b-summary');
    if (!select.value && !state.date) { box.textContent = ''; return; }
    const parts = [];
    if (select.value) parts.push(svcName(select.value));
    if (state.date) parts.push(U.skDate(state.date, true));
    if (state.time) parts.push(`o ${state.time}`);
    box.textContent = `Vaša žiadosť: ${parts.join(', ')}`;
  }

  /* ---------- odoslanie ---------- */
  const showError = (text, field) => {
    err.textContent = text;
    err.hidden = false;
    form.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
    if (field) {
      if (field.setAttribute && field.matches('input, select, textarea')) field.setAttribute('aria-invalid', 'true');
      field.focus();
    }
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    const v = (name) => F[name].value.trim();
    const firstDay = calBox.querySelector('.cal-day[tabindex="0"]') || calBox;
    const firstSlot = slotsBox.querySelector('.slot[tabindex="0"]') || slotsBox;

    const checks = [
      [!select.value, 'Vyberte službu.', select],
      [!state.date, 'Vyberte deň v kalendári.', firstDay],
      [state.date && U.dayStatus(state.date, select.value) !== 'open', 'Vybraný deň už nie je dostupný. Vyberte iný.', firstDay],
      [!state.time, 'Vyberte čas termínu.', firstSlot],
      [v('name').length < 3 || !/\s/.test(v('name')), 'Doplňte meno aj priezvisko.', F.name],
      [!U.phoneOk(v('phone')), 'Zadajte platné telefónne číslo (napr. 0904 123 456).', F.phone],
      [!U.emailOk(v('email')), 'Zadajte platný e-mail.', F.email],
      [v('note').length > 300, 'Poznámka môže mať najviac 300 znakov.', F.note],
      [!F.consent.checked, 'Pre odoslanie potrebujeme váš súhlas s podmienkami.', F.consent]
    ];
    const bad = checks.find(([fail]) => fail);
    if (bad) { showError(bad[1], bad[2]); return; }
    err.hidden = true;
    form.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));

    const row = {
      service: svcName(select.value),
      date: state.date,
      time_slot: state.time,
      name: v('name'),
      phone: v('phone'),
      email: v('email'),
      new_patient: F.new_patient.value === 'yes',
      note: v('note') || null
    };
    // robot: vyplnené skryté pole alebo príliš rýchle odoslanie → tváriť sa ako úspech, nič neuložiť
    const isBot = v('website') !== '' || Date.now() - openedAt < 3000;

    sending = true;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Odosielam…';
    try {
      let result;
      if (isBot) {
        result = { code: U.randomString(6, U.CODE_ALPHABET), token: U.randomString(40, 'abcdefghijklmnopqrstuvwxyz0123456789') };
      } else if (U.live) {
        const r = await U.rpc('create_reservation', {
          p_service: row.service, p_date: row.date, p_time: row.time_slot, p_name: row.name, p_phone: row.phone,
          p_email: row.email, p_new_patient: row.new_patient, p_note: row.note
        });
        result = Array.isArray(r) ? r[0] : r;
      } else {
        // DEMO: uložiť len do tohto prehliadača
        result = { code: U.randomString(6, U.CODE_ALPHABET), token: U.randomString(40, 'abcdefghijklmnopqrstuvwxyz0123456789') };
        U.demo.add(Object.assign({ id: 'demo-' + Date.now(), created_at: new Date().toISOString(), status: 'pending', code: result.code, cancel_token: result.token, demo: true }, row));
      }
      state.taken[row.date] = null;
      state.last = Object.assign({}, row, result);
      showDone();
    } catch (ex) {
      console.error('Rezerváciu sa nepodarilo odoslať', ex);
      if (ex.code === 'slot_taken') {
        showError('Tento čas si medzitým rezervoval niekto iný. Vyberte prosím iný čas.', null);
        state.time = null;
        await renderSlots(true);
      } else if (ex.code === 'too_many') {
        showError(`Na toto telefónne číslo už evidujeme viac žiadostí. Zavolajte nám prosím na ${D.phoneDisplay}.`);
      } else if (ex.code === 'timeout') {
        showError(`Server neodpovedá. Skúste to o chvíľu znova alebo radšej zavolajte na ${D.phoneDisplay}.`);
      } else {
        showError(`Žiadosť sa nepodarilo odoslať. Skúste to znova alebo radšej zavolajte na ${D.phoneDisplay}.`);
      }
    } finally {
      sending = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Odoslať žiadosť o termín';
    }
  });

  function showDone() {
    const L = state.last;
    $('b-done-text').textContent = `${L.service}, ${U.skDate(L.date, true)} o ${L.time_slot}. Termín vám potvrdíme telefonicky alebo e-mailom. Až potom je platný. Ak je to súrne, zavolajte na ${D.phoneDisplay}.`;
    $('b-code').textContent = L.code;
    $('b-cancel').href = U.cancelUrl(L.token);
    $('b-demo').hidden = U.live;
    form.hidden = true;
    const done = $('b-done');
    done.hidden = false;
    done.focus();
    done.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function showForm() {
    $('b-done').hidden = true;
    form.hidden = false;
  }

  $('b-ics').addEventListener('click', () => {
    const L = state.last;
    if (!L) return;
    U.downloadIcs({ service: L.service, date: L.date, time: L.time_slot, code: L.code, cancelUrl: U.cancelUrl(L.token), uid: L.token.slice(0, 16) });
  });
  $('b-again').addEventListener('click', () => {
    form.reset();
    state.date = null; state.time = null;
    serviceHint(); renderCal(); renderSlots(); summary();
    showForm();
    select.focus();
  });

  /* ---------- štart ---------- */
  // ak dnes už nie je voľný deň, otvoriť kalendár na mesiaci s prvým voľným dňom
  for (let i = 0; i <= D.booking.daysAhead; i++) {
    const iso = U.addDays(today, i);
    if (U.dayStatus(iso) === 'open') { state.month = iso.slice(0, 7); break; }
  }
  renderCal();
  refreshMonth();
})();
