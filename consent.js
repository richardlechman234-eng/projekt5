/* =====================================================================
   Súhlas s cookies a externým obsahom (§ 109 ods. 8 zákona č. 452/2021 Z. z.)
   Web nepoužíva žiadne sledovacie ani analytické cookies. Jediný obsah tretej
   strany je mapa Google – načíta sa až po súhlase alebo po kliknutí.
   Voľba sa uloží do localStorage (nevyhnutné úložisko) na 12 mesiacov.
   Pre ostatné skripty: window.ZubConsent.maps (true/false) a udalosť „zub:consent“.
   ===================================================================== */
(function () {
  'use strict';
  const KEY = 'zub-consent';
  const VERSION = 1;                               // zvýšte, ak pribudne nová kategória → opýtame sa znova
  const MAX_AGE = 365 * 24 * 3600 * 1000;          // 12 mesiacov

  function read() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.v === VERSION && Date.now() - s.ts < MAX_AGE) return s;
    } catch (_) { /* súkromné okno / zablokované úložisko */ }
    return null;
  }
  let state = read();

  window.ZubConsent = {
    get decided() { return !!state; },
    get maps() { return !!(state && state.maps); },
    open: openSettings
  };

  function save(maps) {
    state = { v: VERSION, maps: !!maps, ts: Date.now() };
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) { /* voľba platí aspoň do zatvorenia stránky */ }
    banner?.remove();
    banner = null;
    if (dlg?.open) dlg.close();
    window.dispatchEvent(new CustomEvent('zub:consent', { detail: { maps: !!maps } }));
  }

  // pevný text (žiadne údaje od používateľa) → bezpečné vytvoriť zo šablóny
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

  /* ---------- lišta ---------- */
  let banner = null;
  function showBanner() {
    banner = el(`
      <section class="cc" aria-label="Súhlas s cookies">
        <div class="cc-in">
          <p><strong>Cookies a externý obsah.</strong> Používame len nevyhnutné úložisko v prehliadači (napr. zapamätanie tejto voľby).
          S vaším súhlasom zobrazíme aj mapu Google, ktorá ukladá cookies spoločnosti Google. Žiadnu analytiku ani reklamu nepoužívame.
          <a href="cookies.html">Viac o cookies</a></p>
          <div class="cc-btns">
            <button type="button" class="btn btn-primary btn-sm" data-cc="all">Prijať všetko</button>
            <button type="button" class="btn btn-primary btn-sm" data-cc="none">Iba nevyhnutné</button>
            <button type="button" class="btn btn-ghost btn-sm" data-cc="settings">Nastavenia</button>
          </div>
        </div>
      </section>`);
    banner.addEventListener('click', (e) => {
      const a = e.target.closest('[data-cc]')?.dataset.cc;
      if (a === 'all') save(true);
      else if (a === 'none') save(false);
      else if (a === 'settings') openSettings();
    });
    document.body.append(banner);
  }

  /* ---------- nastavenia ---------- */
  let dlg = null;
  function openSettings() {
    if (!dlg) {
      dlg = el(`
        <dialog class="cc-dlg" aria-labelledby="cc-dlg-title">
          <h2 id="cc-dlg-title">Nastavenia cookies</h2>
          <p>Vyberte, čo smieme na tomto webe používať. Voľbu môžete kedykoľvek zmeniť cez „Nastavenia cookies“ v pätičke.</p>
          <div class="cc-cat">
            <label><input type="checkbox" checked disabled> <span>Nevyhnutné – vždy aktívne</span></label>
            <p>Zapamätanie vašej voľby o cookies (localStorage, 12 mesiacov). Bez nich web nefunguje, súhlas nepotrebujú.</p>
          </div>
          <div class="cc-cat">
            <label><input type="checkbox" name="maps"> <span>Mapy – Google Maps</span></label>
            <p>Zobrazenie mapy s polohou ambulancie priamo na stránke. Google Ireland Ltd. pri tom získa vašu IP adresu a môže ukladať cookies.
            Bez súhlasu mapu načítame len vtedy, keď na ňu sami kliknete.</p>
          </div>
          <div class="cc-btns">
            <button type="button" class="btn btn-primary btn-sm" data-cc="save">Uložiť výber</button>
            <button type="button" class="btn btn-primary btn-sm" data-cc="all">Prijať všetko</button>
            <button type="button" class="btn btn-ghost btn-sm" data-cc="none">Iba nevyhnutné</button>
          </div>
          <p class="cc-more"><a href="cookies.html">Podrobnosti o cookies</a> · <a href="ochrana-osobnych-udajov.html">Ochrana osobných údajov</a></p>
        </dialog>`);
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) { dlg.close(); return; }
        const a = e.target.closest('[data-cc]')?.dataset.cc;
        if (a === 'save') save(dlg.querySelector('[name=maps]').checked);
        else if (a === 'all') save(true);
        else if (a === 'none') save(false);
      });
      document.body.append(dlg);
    }
    dlg.querySelector('[name=maps]').checked = !!(state && state.maps);   // nikdy nie predvyplnené bez súhlasu
    dlg.showModal();
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-cookie-settings]')) { e.preventDefault(); openSettings(); }
  });

  const start = () => { if (!state) showBanner(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
