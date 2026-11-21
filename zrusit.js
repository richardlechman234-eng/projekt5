/* =====================================================================
   Zrušenie termínu pacientom (zrusit.html?t=TOKEN).
   Zobrazí iba službu, dátum, čas a stav – žiadne osobné údaje.
   Lehota na zrušenie online: data.js → booking.cancelHoursBefore
   (rovnaká hodnota musí byť v supabase/schema.sql → zub_setting).
   ===================================================================== */
(function () {
  'use strict';
  const D = window.ZUB;
  const U = window.ZUBU;
  const $ = (id) => document.getElementById(id);
  const STATES = ['state-loading', 'state-found', 'state-done', 'state-invalid'];
  const show = (id) => STATES.forEach((s) => { $(s).hidden = s !== id; });
  const STATUS = { pending: 'čaká na potvrdenie', confirmed: 'potvrdený', cancelled: 'zrušený', rejected: 'zamietnutý' };
  const tooLateMsg = `Termín už nie je možné zrušiť online, zavolajte prosím na ${D.phoneDisplay}.`;
  const GENERIC = 'Odkaz je neplatný alebo termín už prebehol. Ak potrebujete termín zmeniť, zavolajte nám prosím.';

  if (!U.live) $('demo-note').hidden = false;
  let token = new URLSearchParams(location.search).get('t') || '';

  /* ---------- načítanie termínu ---------- */
  async function fetchByToken(t) {
    if (U.live) {
      const rows = await U.rpc('get_reservation_by_token', { p_token: t });
      return (rows && rows[0]) || null;
    }
    // DEMO: hľadanie v prehliadači
    const r = U.demo.all().find((x) => x.cancel_token === t && x.date >= U.todayISO());
    if (!r) return null;
    return {
      service: r.service, date: r.date, time_slot: r.time_slot, status: r.status,
      can_cancel: ['pending', 'confirmed'].includes(r.status) && U.hoursUntil(r.date, r.time_slot) >= D.booking.cancelHoursBefore
    };
  }

  async function load() {
    $('lost').hidden = false;
    if (!token || token.length < 32) {
      show('state-invalid');
      $('invalid-text').textContent = token ? GENERIC : 'Na zrušenie potrebujete odkaz z potvrdenia objednávky. Ak ho nemáte, nájdite termín podľa rezervačného kódu a telefónu nižšie.';
      if (!token) $('lost').open = true;
      return;
    }
    show('state-loading');
    let r = null;
    try {
      r = await fetchByToken(token);
    } catch (e) {
      show('state-invalid');
      $('invalid-text').textContent = `Termín sa nepodarilo načítať. Skúste to o chvíľu znova alebo zavolajte na ${D.phoneDisplay}.`;
      return;
    }
    if (!r) { show('state-invalid'); $('invalid-text').textContent = GENERIC; return; }

    $('r-service').textContent = r.service;
    $('r-date').textContent = U.skDate(String(r.date).slice(0, 10), true);
    $('r-time').textContent = String(r.time_slot).slice(0, 5);
    $('r-status').textContent = STATUS[r.status] || r.status;
    const form = $('cancel-form');
    const late = $('too-late');
    if (r.status === 'cancelled') {
      form.hidden = true; late.hidden = false; late.textContent = 'Tento termín je už zrušený.';
    } else if (!r.can_cancel) {
      form.hidden = true; late.hidden = false; late.textContent = tooLateMsg;
    } else {
      form.hidden = false; late.hidden = true;
    }
    show('state-found');
  }

  /* ---------- zrušenie ---------- */
  let busy = false;
  $('cancel-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const ok = await U.confirmDialog({
      title: 'Naozaj zrušiť termín?',
      text: `${$('r-service').textContent}, ${$('r-date').textContent} o ${$('r-time').textContent}. Termín sa uvoľní pre iných pacientov.`,
      ok: 'Áno, zrušiť termín', cancel: 'Nie, ponechať', danger: true
    });
    if (!ok) return;
    busy = true;
    const btn = $('cancel-btn');
    const err = $('cancel-error');
    btn.disabled = true; btn.textContent = 'Ruším…'; err.hidden = true;
    const reason = $('reason').value || null;
    try {
      let res;
      if (U.live) {
        res = await U.rpc('cancel_reservation', { p_token: token, p_reason: reason });
      } else {
        const r = U.demo.all().find((x) => x.cancel_token === token);
        if (!r) res = 'invalid';
        else if (r.status === 'cancelled') res = 'already';
        else if (U.hoursUntil(r.date, r.time_slot) < D.booking.cancelHoursBefore) res = 'too_late';
        else { U.demo.update(r.id, { status: 'cancelled', cancelled_at: new Date().toISOString(), cancelled_by: 'patient', cancel_reason: reason }); res = 'ok'; }
      }
      if (res === 'ok' || res === 'already') {
        $('done-text').textContent = `Termín ${$('r-date').textContent} o ${$('r-time').textContent} je zrušený. Ďakujeme, že ste nám dali vedieť – čas môžeme ponúknuť inému pacientovi.`;
        show('state-done');
        $('state-done').focus();
      } else if (res === 'too_late') {
        err.textContent = tooLateMsg; err.hidden = false;
      } else {
        show('state-invalid'); $('invalid-text').textContent = GENERIC;
      }
    } catch (ex) {
      console.error(ex);
      err.textContent = `Zrušenie sa nepodarilo. Skúste to znova alebo zavolajte na ${D.phoneDisplay}.`;
      err.hidden = false;
    } finally {
      busy = false; btn.disabled = false; btn.textContent = 'Zrušiť termín';
    }
  });

  /* ---------- „Stratili ste odkaz?“ ---------- */
  const DEMO_ATTEMPTS = 'zub-demo-attempts';
  function demoRateLimited(code) {
    let list = [];
    try { list = JSON.parse(sessionStorage.getItem(DEMO_ATTEMPTS)) || []; } catch (_) { /* */ }
    const hourAgo = Date.now() - 3600e3;
    list = list.filter((x) => x.at > hourAgo);
    const n = list.filter((x) => x.code === code).length;
    list.push({ code, at: Date.now() });
    try { sessionStorage.setItem(DEMO_ATTEMPTS, JSON.stringify(list)); } catch (_) { /* */ }
    return n >= 5;
  }

  $('lost-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const f = e.target.elements;
    const code = f.code.value.toUpperCase().replace(/\s/g, '');
    const err = $('lost-error');
    err.hidden = true;
    if (!/^[A-Z2-9]{6}$/.test(code)) { err.textContent = 'Rezervačný kód má 6 znakov (písmená a číslice).'; err.hidden = false; f.code.focus(); return; }
    if (!U.phoneOk(f.phone.value)) { err.textContent = 'Zadajte telefón, ktorý ste uviedli pri objednaní.'; err.hidden = false; f.phone.focus(); return; }
    busy = true;
    const btn = $('lost-btn');
    btn.disabled = true; btn.textContent = 'Hľadám…';
    try {
      let t = null;
      if (U.live) {
        t = await U.rpc('find_reservation', { p_code: code, p_phone: f.phone.value });
      } else {
        if (demoRateLimited(code)) throw new U.RpcError('rate_limited', 'rate_limited');
        const r = U.demo.all().find((x) => x.code === code && U.normPhone(x.phone) === U.normPhone(f.phone.value) && x.date >= U.todayISO());
        t = r ? r.cancel_token : null;
      }
      if (!t) {
        err.textContent = 'Termín s týmto kódom a telefónom sme nenašli. Skontrolujte údaje alebo nám zavolajte.';
        err.hidden = false;
        return;
      }
      token = t;
      history.replaceState(null, '', `?t=${encodeURIComponent(t)}`);
      $('lost').open = false;
      await load();
      $('state-found').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (ex) {
      err.textContent = ex.code === 'rate_limited'
        ? `Príliš veľa pokusov. Skúste to o hodinu alebo zavolajte na ${D.phoneDisplay}.`
        : `Vyhľadanie sa nepodarilo. Skúste to znova alebo zavolajte na ${D.phoneDisplay}.`;
      err.hidden = false;
    } finally {
      busy = false; btn.disabled = false; btn.textContent = 'Nájsť termín';
    }
  });

  load();
})();
