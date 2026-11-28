/* =====================================================================
   Spoločné pomocné funkcie pre všetky stránky.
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

  /* ---------- sviatky a dovolenka ---------- */
  const isHoliday = (iso) => (D.holidays || []).includes(iso) || (D.closedDays || []).includes(iso);

  /* ---------- pruh „Návrh webstránky“ ---------- */
  function draftBanner() {
    if (!D.draft || document.querySelector('.draft-bar')) return;
    document.body.prepend(h('div', { class: 'draft-bar', role: 'note' },
      h('span', { text: 'Návrh webstránky – nejde o oficiálny web ambulancie' })));
  }

  window.ZUBU = {
    h, s, todayISO, nowParts, toMin, fromMin, parseISO, toISO, addDays, weekday,
    DAY_NAMES, DAY_SHORT, MONTHS, MONTHS_GEN, skDate, isHoliday, draftBanner
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draftBanner);
  else draftBanner();
})();
