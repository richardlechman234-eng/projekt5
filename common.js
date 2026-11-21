/* =====================================================================
   Spoločné pomocné funkcie pre všetky stránky (web, zrušenie, admin).
   Nič tu netreba meniť – údaje sú v data.js.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.ZUB;
  const TZ = 'Europe/Bratislava';

  /* ---------- tvorba HTML prvkov bez innerHTML ----------
     h('a', { href: '#', class: 'btn' }, 'Text', inyPrvok)
     Text sa vždy vkladá ako textContent, takže dáta od používateľa sa nikdy
     nevykonajú ako HTML (ochrana pred XSS). */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
    return el;
  }

  /* SVG prvky (chrup, ikony) */
  const SVGNS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, ...kids) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, String(v));
    for (const kid of kids.flat()) if (kid) el.append(kid);
    return el;
  }

  /* ---------- čas v Bratislave ---------- */
  // dnešný dátum RRRR-MM-DD podľa slovenského času (nie UTC)
  const isoInTZ = (date) => new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(date);
  const todayISO = () => isoInTZ(new Date());

  function nowParts() {
    const p = new Intl.DateTimeFormat('en-GB', {
      timeZone: TZ, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(new Date());
    const get = (t) => p.find((x) => x.type === t).value;
    return {
      day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday')) + 1,
      minutes: (Number(get('hour')) % 24) * 60 + Number(get('minute'))
    };
  }

  const toMin = (hhmm) => { const [a, b] = hhmm.split(':').map(Number); return a * 60 + b; };
  const fromMin = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

  // práca s dátumami ako s „kalendárnymi dňami“ (UTC, aby nevadil letný čas)
  const parseISO = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const toISO = (dt) => dt.toISOString().slice(0, 10);
  const addDays = (iso, n) => { const d = parseISO(iso); d.setUTCDate(d.getUTCDate() + n); return toISO(d); };
  const weekday = (iso) => ((parseISO(iso).getUTCDay() + 6) % 7) + 1;   // 1 = pondelok … 7 = nedeľa

  const DAY_NAMES = ['', 'pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota', 'nedeľa'];
  const DAY_SHORT = ['', 'Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'];
  const MONTHS = ['január', 'február', 'marec', 'apríl', 'máj', 'jún', 'júl', 'august', 'september', 'október', 'november', 'december'];
  const MONTHS_GEN = ['januára', 'februára', 'marca', 'apríla', 'mája', 'júna', 'júla', 'augusta', 'septembra', 'októbra', 'novembra', 'decembra'];

  function skDate(iso, withDay) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    return `${withDay ? DAY_NAMES[weekday(iso)] + ' ' : ''}${d}. ${MONTHS_GEN[m - 1]} ${y}`;
  }

  /* Minúty od polnoci „teraz“ v Bratislave vs. začiatok termínu – koľko hodín zostáva. */
  function hoursUntil(dateISO, hhmm) {
    const today = todayISO();
    const { minutes } = nowParts();
    const days = Math.round((parseISO(dateISO) - parseISO(today)) / 864e5);
    return (days * 1440 + toMin(hhmm) - minutes) / 60;
  }

  /* ---------- ordinačné dni a termíny ---------- */
  const isHoliday = (iso) => (D.holidays || []).includes(iso) || (D.closedDays || []).includes(iso);

  // Je deň objednateľný? (ordinuje sa, nie je sviatok, je v okne „dnes … +daysAhead“, služba v ten deň)
  function dayStatus(iso, serviceId) {
    const today = todayISO();
    if (iso < today) return 'past';
    if (iso > addDays(today, D.booking.daysAhead)) return 'far';
    const wd = weekday(iso);
    if (wd >= 6) return 'weekend';
    if (!D.hours[wd]) return 'closed';
    if (isHoliday(iso)) return 'holiday';
    const svc = D.services.find((x) => x.id === serviceId);
    if (svc && svc.days && !svc.days.includes(wd)) return 'service';
    if (slotsFor(iso).length === 0) return 'past';   // dnes už nie je žiadny voľný čas
    return 'open';
  }

  // Všetky časy termínov pre daný deň podľa ordinačných hodín (bez obsadenosti)
  function slotsFor(iso) {
    const h = D.hours[weekday(iso)];
    if (!h) return [];
    const len = D.booking.slotMinutes;
    const out = [];
    let earliest = -1;
    if (iso === todayISO()) earliest = nowParts().minutes + D.booking.minHoursAhead * 60;
    for (let m = toMin(h.from); m + len <= toMin(h.to); m += len) {
      if (m >= earliest) out.push(fromMin(m));
    }
    return out;
  }

  /* ---------- Supabase (REST RPC bez knižnice) ---------- */
  const SB = D.supabase || {};
  const live = !!(SB.url && SB.publishableKey);

  class RpcError extends Error {
    constructor(message, code) { super(message); this.code = code; }
  }

  // Zavolá databázovú funkciu. 15 s timeout, aby formulár nevisel donekonečna.
  async function rpc(fn, args) {
    const headers = { 'Content-Type': 'application/json', apikey: SB.publishableKey };
    if (SB.publishableKey.startsWith('eyJ')) headers.Authorization = `Bearer ${SB.publishableKey}`;   // starší „anon“ kľúč
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(`${SB.url.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`, {
        method: 'POST', headers, body: JSON.stringify(args || {}), signal: ctrl.signal
      });
      const text = await res.text();
      const body = text ? JSON.parse(text) : null;
      if (!res.ok) {
        // vlastné chyby z SQL (raise exception 'slot_taken' …) prídu v poli message
        const msg = (body && (body.message || body.hint)) || `HTTP ${res.status}`;
        throw new RpcError(msg, msg.split(':')[0].trim());
      }
      return body;
    } catch (e) {
      if (e.name === 'AbortError') throw new RpcError('timeout', 'timeout');
      if (e instanceof RpcError) throw e;
      throw new RpcError(e.message || 'network', 'network');
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- DEMO režim: „databáza“ v prehliadači ----------
     Keď Supabase nie je nastavený, rezervácie sa uložia iba do localStorage
     tohto prehliadača, aby sa dal predviesť celý postup (objednanie, admin,
     zrušenie). Nič sa nikam neodosiela. */
  const DEMO_KEY = 'zub-demo-reservations';
  const demo = {
    all() {
      try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || []; } catch (_) { return []; }
    },
    save(list) {
      try { localStorage.setItem(DEMO_KEY, JSON.stringify(list)); } catch (_) { /* súkromné okno */ }
    },
    add(row) { const l = demo.all(); l.push(row); demo.save(l); },
    update(id, patch) { demo.save(demo.all().map((r) => (r.id === id ? Object.assign({}, r, patch) : r))); },
    // ukážkové obsadené termíny: stále rovnaké pre daný deň (nie náhodné pri každom načítaní)
    fakeTaken(iso) {
      let seed = 0;
      for (const ch of iso) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
      const slots = slotsFor(iso);
      return slots.filter((_, i) => ((seed >> (i % 24)) & 7) === 0 || (seed + i * 7) % 5 === 0);
    }
  };

  // náhodný reťazec z bezpečného generátora (token na zrušenie, kód)
  function randomString(len, alphabet) {
    const bytes = new Uint8Array(len);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  }
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // bez O/0, I/1 – ľahko sa prepíše

  /* ---------- telefón a e-mail ---------- */
  const normPhone = (v) => {
    let n = String(v || '').replace(/[\s/().-]/g, '');
    if (n.startsWith('00')) n = '+' + n.slice(2);
    if (n.startsWith('+421')) n = '0' + n.slice(4);
    return n;
  };
  const phoneOk = (v) => /^0\d{9}$/.test(normPhone(v)) || /^\+\d{8,15}$/.test(normPhone(v));
  const emailOk = (v) => /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/.test(String(v).trim()) && String(v).trim().length <= 200;

  /* ---------- .ics súbor (pridať do kalendára) ---------- */
  function icsEscape(t) { return String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function downloadIcs({ service, date, time, code, cancelUrl, uid }) {
    const start = `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;
    const endMin = toMin(time) + D.booking.slotMinutes;
    const end = `${date.replace(/-/g, '')}T${fromMin(endMin).replace(':', '')}00`;
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const a = D.address;
    const desc = [
      'ČAKÁ NA POTVRDENIE – termín platí až po potvrdení ambulanciou (telefonicky alebo e-mailom).',
      `Služba: ${service}`,
      `Rezervačný kód: ${code}`,
      `Zrušiť termín: ${cancelUrl}`,
      `Kde: ${a.building}, ${a.street}, ${a.pavilion}, ${a.floor}, dvere č. ${a.door}`,
      `Telefón: ${D.phoneDisplay}`
    ].join('\n');
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zubna ambulancia//Rezervacia//SK', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VTIMEZONE', 'TZID:Europe/Bratislava',
      'BEGIN:STANDARD', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'END:STANDARD',
      'BEGIN:DAYLIGHT', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'END:DAYLIGHT',
      'END:VTIMEZONE',
      'BEGIN:VEVENT',
      `UID:${uid}@zubna-ambulancia`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Europe/Bratislava:${start}`,
      `DTEND;TZID=Europe/Bratislava:${end}`,
      `SUMMARY:${icsEscape(`Zubár (čaká na potvrdenie): ${service}`)}`,
      `LOCATION:${icsEscape(`${a.building}, ${a.street}, ${a.zip} ${a.city}`)}`,
      `DESCRIPTION:${icsEscape(desc)}`,
      `URL:${cancelUrl}`,
      'STATUS:TENTATIVE',
      'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:O 2 hodiny máte termín u zubára', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ];
    // riadky dlhšie ako 75 znakov zalomiť (RFC 5545)
    const folded = lines.map((l) => {
      const out = [];
      while (l.length > 74) { out.push(l.slice(0, 74)); l = ' ' + l.slice(74); }
      out.push(l);
      return out.join('\r\n');
    }).join('\r\n');
    const blob = new Blob([folded + '\r\n'], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = h('a', { href: url, download: `termin-${date}.ics` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // adresa stránky zrušenia (funguje lokálne aj na GitHub Pages)
  const cancelUrl = (token) => new URL(`zrusit.html?t=${encodeURIComponent(token)}`, location.href).href;

  /* ---------- vlastný potvrdzovací dialóg (nie alert/confirm) ---------- */
  function confirmDialog({ title, text, ok, cancel, danger }) {
    return new Promise((resolve) => {
      const dlg = h('dialog', { class: 'confirm-dlg', 'aria-labelledby': 'cdlg-t', 'aria-describedby': 'cdlg-d' },
        h('h2', { id: 'cdlg-t', text: title }),
        h('p', { id: 'cdlg-d', text }),
        h('div', { class: 'row-actions' },
          h('button', { type: 'button', class: danger ? 'btn btn-danger' : 'btn btn-primary', 'data-v': '1', text: ok || 'Potvrdiť' }),
          h('button', { type: 'button', class: 'btn btn-ghost', 'data-v': '0', text: cancel || 'Späť' })
        )
      );
      let result = false;
      dlg.addEventListener('click', (e) => {
        const v = e.target.closest('[data-v]')?.dataset.v;
        if (v != null) { result = v === '1'; dlg.close(); }
        else if (e.target === dlg) dlg.close();
      });
      dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
      document.body.append(dlg);
      dlg.showModal();
      dlg.querySelector('[data-v="0"]').focus();   // bezpečnejšia voľba má predvolený fokus
    });
  }

  /* ---------- pruh „Návrh webstránky“ ---------- */
  function draftBanner() {
    if (!D.draft || document.querySelector('.draft-bar')) return;
    document.body.prepend(h('div', { class: 'draft-bar', role: 'note' },
      h('span', { text: 'Návrh webstránky – nejde o oficiálny web ambulancie' })));
  }

  window.ZUBU = {
    h, s, todayISO, nowParts, toMin, fromMin, parseISO, toISO, addDays, weekday,
    DAY_NAMES, DAY_SHORT, MONTHS, MONTHS_GEN, skDate, hoursUntil,
    dayStatus, slotsFor, isHoliday, live, rpc, RpcError, demo, randomString, CODE_ALPHABET,
    normPhone, phoneOk, emailOk, downloadIcs, cancelUrl, confirmDialog, draftBanner
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draftBanner);
  else draftBanner();
})();
