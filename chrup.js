/* =====================================================================
   Interaktívny SVG chrup (horná a dolná čeľusť, pohľad zhora).
   - myš / dotyk: prejdenie zvýrazní zub, kliknutie zobrazí kartu služby
   - klávesnica: jeden Tab do chrupu, šípky vľavo/vpravo = susedný zub,
     hore/dole = druhá čeľusť, Enter/medzerník = vybrať, Home/End
   - tlačidlá pod chrupom: celý chrup, stoličky, predné zuby, zuby múdrosti,
     ďasná, RTG
   Ktorá oblasť patrí ku ktorej službe, je v ZONES nižšie (id služieb z data.js).
   ===================================================================== */
(function () {
  'use strict';
  const D = window.ZUB;
  const U = window.ZUBU;
  const { s, h } = U;
  const root = document.getElementById('chart');
  if (!root) return;

  /* ---------- oblasti → služby ---------- */
  const ZONES = {
    all:    { service: 'prevencia', kicker: 'Celý chrup' },
    molar:  { service: 'vyplne',    kicker: 'Stoličky a črenové zuby' },
    front:  { service: 'esteticke', kicker: 'Predné zuby' },
    wisdom: { service: 'chirurgia', kicker: 'Zuby múdrosti' },
    gum:    { service: 'hygiena',   kicker: 'Ďasná' },
    rtg:    { service: 'rtg',       kicker: 'Röntgen' }
  };
  // poloha zuba od stredu (1 = stredný rezák … 8 = zub múdrosti) → oblasť
  const zoneOf = (k) => (k <= 3 ? 'front' : k <= 7 ? 'molar' : 'wisdom');
  const TOOTH_NAME = ['', 'stredný rezák', 'bočný rezák', 'špičák', 'prvý črenový zub', 'druhý črenový zub', 'prvá stolička', 'druhá stolička', 'zub múdrosti'];
  const QUAD_SIDE = ['', 'vpravo hore', 'vľavo hore', 'vľavo dole', 'vpravo dole'];

  // šírka (pozdĺž oblúka) a hĺbka zuba v mm – približné anatomické pomery
  const W = [0, 8.5, 6.6, 7.6, 7, 6.6, 10.2, 9.2, 8.6];
  const DP = [0, 6.6, 6, 7.8, 8.4, 8.4, 10.4, 9.8, 9.2];

  /* ---------- geometria oblúka (elipsa) ---------- */
  const VB = { w: 400, h: 500 };
  const ARCH = {
    upper: { cx: 200, cy: 236, rx: 142, ry: 192, dir: -1, T: 1.44 },
    lower: { cx: 200, cy: 266, rx: 132, ry: 176, dir: 1, T: 1.44 }
  };
  const pt = (a, t) => ({ x: a.cx + a.rx * Math.sin(t), y: a.cy + a.dir * a.ry * Math.cos(t) });

  // rozdelenie zubov podľa dĺžky oblúka (nie rovnomerne podľa uhla)
  function placeTeeth(a) {
    const N = 400, len = [0];
    let prev = pt(a, 0);
    for (let i = 1; i <= N; i++) {
      const p = pt(a, (a.T * i) / N);
      len.push(len[i - 1] + Math.hypot(p.x - prev.x, p.y - prev.y));
      prev = p;
    }
    const total = len[N];
    const sumW = W.reduce((x, y) => x + y, 0);
    const scale = total / sumW;               // px na mm
    const out = [];
    let acc = 0;
    for (let k = 1; k <= 8; k++) {
      const target = acc + W[k] / 2;
      acc += W[k];
      const want = (target / sumW) * total;
      let i = len.findIndex((l) => l >= want);
      if (i < 0) i = N;
      const t = (a.T * i) / N;
      out.push({ k, t, scale });
    }
    return out;
  }

  // tvar zuba v miestnych súradniciach (x pozdĺž oblúka, y smerom von)
  function toothShape(k, w, d) {
    const body = [], detail = [];
    if (k <= 2) {                                         // rezáky: úzky obdĺžnik so zaoblením
      body.push(s('rect', { class: 't-body', x: -w / 2, y: -d / 2, width: w, height: d, rx: Math.min(w, d) * 0.45 }));
      detail.push(s('path', { class: 't-detail', d: `M${-w * 0.3} ${d * 0.12}H${w * 0.3}` }));
    } else if (k === 3) {                                 // špičák: zašpicatený ovál
      body.push(s('path', { class: 't-body', d: `M0 ${-d / 2}C${w * 0.6} ${-d / 2} ${w / 2} ${d / 2} 0 ${d / 2}C${-w / 2} ${d / 2} ${-w * 0.6} ${-d / 2} 0 ${-d / 2}Z` }));
      detail.push(s('circle', { class: 't-detail', cx: 0, cy: 0, r: Math.min(w, d) * 0.12 }));
    } else if (k <= 5) {                                  // črenové: ovál s ryhou
      body.push(s('ellipse', { class: 't-body', cx: 0, cy: 0, rx: w / 2, ry: d / 2 }));
      detail.push(s('path', { class: 't-detail', d: `M${-w * 0.28} 0Q0 ${d * 0.12} ${w * 0.28} 0` }));
    } else {                                              // stoličky a zuby múdrosti: zaoblený štvorec s krížom rýh
      body.push(s('rect', { class: 't-body', x: -w / 2, y: -d / 2, width: w, height: d, rx: Math.min(w, d) * 0.32 }));
      detail.push(s('path', { class: 't-detail', d: `M${-w * 0.28} ${-d * 0.05}Q0 ${d * 0.1} ${w * 0.28} ${-d * 0.05}M0 ${-d * 0.3}V${d * 0.3}` }));
    }
    return [...body, ...detail];
  }

  /* ---------- zostavenie SVG ---------- */
  const svg = s('svg', { viewBox: `0 0 ${VB.w} ${VB.h}`, 'aria-hidden': 'false', focusable: 'false' });
  const defs = s('defs', {},
    s('linearGradient', { id: 'scan-grad', x1: 0, y1: 0, x2: 0, y2: 1 },
      s('stop', { offset: 0, 'stop-color': '#4fb9a6', 'stop-opacity': 0 }),
      s('stop', { offset: 0.5, 'stop-color': '#4fb9a6', 'stop-opacity': 0.55 }),
      s('stop', { offset: 1, 'stop-color': '#4fb9a6', 'stop-opacity': 0 })));
  svg.append(defs);
  svg.append(s('text', { class: 'jaw-label', x: 200, y: 16, 'text-anchor': 'middle' }, document.createTextNode('Horná čeľusť')));
  svg.append(s('text', { class: 'jaw-label', x: 200, y: 496, 'text-anchor': 'middle' }, document.createTextNode('Dolná čeľusť')));
  const hint = s('text', { class: 'chart-hint', x: 200, y: 256, 'text-anchor': 'middle' }, document.createTextNode('Ťuknite na zub alebo ďasno'));
  svg.append(hint);

  // ďasná (za zubami)
  const gums = [];
  ['upper', 'lower'].forEach((jaw) => {
    const a = ARCH[jaw];
    let d = '';
    for (let i = 0; i <= 60; i++) {
      const t = -a.T - 0.08 + ((2 * a.T + 0.16) * i) / 60;
      const p = pt(a, t);
      d += `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }
    const g = s('path', { class: 'gum', d });
    const hit = s('path', { class: 'gum-hit', d });
    gums.push(g);
    svg.append(g, hit);
    hit.addEventListener('pointerenter', () => gums.forEach((x) => x.classList.add('is-hover')));
    hit.addEventListener('pointerleave', () => gums.forEach((x) => x.classList.remove('is-hover')));
    hit.addEventListener('click', () => selectZone('gum'));
  });

  // zuby – poradie pre klávesnicu: horná čeľusť zľava doprava (18 … 11, 21 … 28), potom dolná (48 … 41, 31 … 38)
  const teeth = { upper: [], lower: [] };
  let order = 0;
  ['upper', 'lower'].forEach((jaw) => {
    const a = ARCH[jaw];
    const placed = placeTeeth(a);
    // z pohľadu diváka: vľavo je pravá strana pacienta (kvadrant 1 hore, 4 dole)
    const sides = jaw === 'upper' ? [{ q: 1, sign: -1 }, { q: 2, sign: 1 }] : [{ q: 4, sign: -1 }, { q: 3, sign: 1 }];
    sides.forEach(({ q, sign }) => {
      const list = sign < 0 ? [...placed].reverse() : placed;
      list.forEach(({ k, t, scale }) => {
        const tt = sign * t;
        const p = pt(a, tt);
        // smer dotyčnice → otočenie zuba
        const ang = Math.atan2(a.dir * -a.ry * Math.sin(tt), a.rx * Math.cos(tt)) * 180 / Math.PI;
        const w = W[k] * scale * 0.94, d = DP[k] * scale * 1.22;
        const num = `${q}${k}`;
        const label = `Zub ${num} – ${TOOTH_NAME[k]} ${QUAD_SIDE[q]}`;
        const g = s('g', { class: 'tooth', role: 'button', tabindex: '-1', 'data-k': k, 'data-num': num, 'aria-label': label },
          s('g', { transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${ang.toFixed(1)})` },
            s('g', { class: 't-scale' }, toothShape(k, w, d))));
        g.style.setProperty('--i', String(order++));
        g._info = { k, q, num, label, zone: zoneOf(k), jaw };
        teeth[jaw].push(g);
        svg.append(g);
      });
    });
  });
  const allTeeth = [...teeth.upper, ...teeth.lower];
  allTeeth[0].tabIndex = 0;                       // jediná zastávka tabulátora (roving tabindex)

  // RTG skenovací pás
  svg.append(s('rect', { class: 'xray-scan', x: 0, y: -40, width: VB.w, height: 60 }));
  root.append(svg);

  /* ---------- karta služby ---------- */
  const card = {
    empty: document.getElementById('chart-empty'),
    body: document.getElementById('chart-body'),
    kicker: document.getElementById('cc-kicker'),
    title: document.getElementById('cc-title'),
    desc: document.getElementById('cc-desc'),
    points: document.getElementById('cc-points'),
    price: document.getElementById('cc-price'),
    book: document.getElementById('cc-book')
  };
  let currentService = null;
  card.book.addEventListener('click', () => { if (currentService) U.book(currentService); });

  function priceFor(serviceId) {
    const it = D.priceList.flatMap((c) => c.items).find((x) => x.service === serviceId);
    if (!it) return 'podľa rozsahu ošetrenia';
    return it.price === 'insurance' ? 'hradí poisťovňa' : it.price;
  }

  function showCard(serviceId, kicker) {
    const svc = D.services.find((x) => x.id === serviceId);
    if (!svc) return;
    currentService = serviceId;
    card.empty.hidden = true;
    card.body.hidden = false;
    // reštart animácie karty
    card.body.style.animation = 'none';
    void card.body.offsetWidth;
    card.body.style.animation = '';
    card.kicker.textContent = kicker;
    card.title.textContent = svc.name;
    card.desc.textContent = svc.desc;
    card.points.replaceChildren(...svc.points.map((p) => h('li', { text: p })));
    card.price.textContent = priceFor(serviceId);
    card.book.setAttribute('aria-label', `Objednať: ${svc.name}`);
  }

  /* ---------- výber ---------- */
  const chips = [...document.querySelectorAll('#chart-zones .zone-chip')];
  function clearActive() {
    allTeeth.forEach((t) => t.classList.remove('is-active'));
    gums.forEach((g) => g.classList.remove('is-active'));
    root.classList.remove('has-active', 'xray');
    chips.forEach((c) => c.setAttribute('aria-pressed', 'false'));
  }

  function selectTooth(g) {
    clearActive();
    g.classList.add('is-active');
    root.classList.add('has-active');
    const z = ZONES[g._info.zone];
    showCard(z.service, `${g._info.label.replace(' – ', ' · ')}`);
    hint.textContent = `Vybraný zub ${g._info.num}`;
  }

  function selectZone(zone) {
    clearActive();
    const z = ZONES[zone];
    const chip = chips.find((c) => c.dataset.zone === zone);
    chip?.setAttribute('aria-pressed', 'true');
    if (zone === 'gum') {
      gums.forEach((g) => g.classList.add('is-active'));
    } else if (zone === 'rtg') {
      void root.offsetWidth;
      root.classList.add('xray');
    } else {
      root.classList.add('has-active');
      allTeeth.filter((t) => zone === 'all' || t._info.zone === zone).forEach((t) => t.classList.add('is-active'));
    }
    showCard(z.service, z.kicker);
    hint.textContent = z.kicker;
  }

  chips.forEach((c) => {
    c.setAttribute('aria-pressed', 'false');
    c.addEventListener('click', () => selectZone(c.dataset.zone));
  });

  /* ---------- myš a dotyk ---------- */
  allTeeth.forEach((g) => {
    g.addEventListener('pointerenter', () => g.classList.add('is-hover'));
    g.addEventListener('pointerleave', () => g.classList.remove('is-hover'));
    g.addEventListener('click', () => { focusTooth(g, false); selectTooth(g); });
  });

  /* ---------- klávesnica ---------- */
  function focusTooth(g, focus = true) {
    allTeeth.forEach((t) => { t.tabIndex = -1; });
    g.tabIndex = 0;
    if (focus) g.focus();
  }
  svg.addEventListener('keydown', (e) => {
    const cur = e.target.closest('.tooth');
    if (!cur) return;
    const jaw = cur._info.jaw;
    const list = teeth[jaw];
    const i = list.indexOf(cur);
    let next = null;
    switch (e.key) {
      case 'ArrowRight': next = list[Math.min(list.length - 1, i + 1)]; break;
      case 'ArrowLeft': next = list[Math.max(0, i - 1)]; break;
      case 'ArrowUp': case 'ArrowDown': {
        const other = teeth[jaw === 'upper' ? 'lower' : 'upper'];
        next = other[i];
        break;
      }
      case 'Home': next = list[0]; break;
      case 'End': next = list[list.length - 1]; break;
      case 'Enter': case ' ': e.preventDefault(); selectTooth(cur); return;
      default: return;
    }
    e.preventDefault();
    if (next) focusTooth(next);
  });
  svg.addEventListener('focusin', (e) => e.target.closest('.tooth')?.classList.add('is-hover'));
  svg.addEventListener('focusout', (e) => e.target.closest('.tooth')?.classList.remove('is-hover'));

  /* ---------- úvodná animácia, keď chrup príde do obrazu ---------- */
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((en) => {
      if (en.some((x) => x.isIntersecting)) { root.classList.add('ready'); io.disconnect(); }
    }, { threshold: 0.2 });
    io.observe(root);
  } else {
    root.classList.add('ready');
  }
})();
