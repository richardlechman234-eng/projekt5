# Zubná ambulancia MUDr. Daniela Stanislavová – návrh webu

> **NÁVRH webstránky** pripravený na ponuku ambulancii. Nejde o oficiálny web ambulancie.
> Kým je v režime návrhu, má hore pruh „Návrh webstránky…“ a všetky stránky majú `noindex, nofollow`.

Čisté HTML + CSS + JavaScript, bez buildu. Funguje na GitHub Pages.

## Obsah

| Súbor | Čo robí |
|---|---|
| `data.js` | **všetky údaje webu**: kontakty, hodiny, služby, cenník, poisťovne, FAQ, MHD, sviatky, prepínač návrh/ostrý |
| `common.js` | spoločné funkcie (dátumy v Europe/Bratislava, pruh návrhu) |
| `site.js` | hlavná stránka: stav „Teraz ordinuje“, hodiny, služby, cenník, FAQ, MHD, mapa po súhlase, menu, animácie |
| `chrup.js` | interaktívny SVG chrup (myš, dotyk, klávesnica) |
| `consent.js` | cookie lišta a nastavenia (nevyhnutné / mapy), udalosť `zub:consent` |
| `ochrana-osobnych-udajov.html`, `cookies.html`, `404.html` | podstránky |
| `nastroje/ostry-rezim.mjs` | prepnutie návrh ↔ ostrý režim |
| `assets/` | favicon, ikony, OG obrázok, lokálne fonty |

## Spustenie lokálne

Stránky sa musia otvárať cez webový server (nie dvojklikom na súbor):

```bash
cd projekt5
python -m http.server 8000
# otvoriť http://localhost:8000
```

Objednávanie je **iba telefonické** – web nemá formulár, databázu ani administráciu.

## Nasadenie

Web beží na Netlify: https://zubar-stanislavova.netlify.app/ (priečinok sa nasadí príkazom `npx netlify-cli deploy --prod --dir <priečinok> --site zubar-stanislavova`).
`_headers` nastavuje bezpečnostné hlavičky a v režime návrhu aj `X-Robots-Tag: noindex` – pri spustení ostrého webu ho odstráňte.

### Alternatíva: GitHub Pages

1. Vytvorte repozitár (napr. `projekt5`) a nahrajte doň obsah priečinka.
2. GitHub → **Settings → Pages → Build and deployment → Source: Deploy from a branch**, vetva `main`, priečinok `/ (root)`.
3. Web bude na `https://<používateľ>.github.io/projekt5/`.
4. Ak je iná adresa (vlastná doména alebo iný názov repozitára), upravte:
   - `web` v `data.js`,
   - `canonical` / `og:url` / `og:image` a JSON-LD `url` v `index.html`, adresy v `robots.txt` a `sitemap.xml`,
   - cesty `/projekt5/…` v `404.html` (GitHub Pages zobrazuje 404 z ľubovoľnej adresy, preto absolútne cesty).

## Úprava obsahu (data.js)

Všetko podstatné je v `data.js` s komentármi – texty, hodiny (`hours`), sviatky (`holidays`), dovolenky (`closedDays`),
služby (`services`), cenník (`priceList`), FAQ (`faq`), Google odkazy a hodnotenie (`google`), MHD (`transit`).

**Cache:** po každej zmene zvýšte číslo `?v=1` → `?v=2` vo všetkých HTML súboroch (napr. hromadne nahradiť `?v=1` za `?v=2`),
inak môžu návštevníci vidieť starú verziu súborov.

## Prepnutie z návrhu do ostrého režimu

```bash
node nastroje/ostry-rezim.mjs          # draft:false + odstráni noindex z verejných stránok
node nastroje/ostry-rezim.mjs --navrh  # späť do návrhu
```
Ručne: v `data.js` nastaviť `draft: false` a zmazať riadok `<meta name="robots" content="noindex, nofollow">`
z `index.html`, `ochrana-osobnych-udajov.html`, `cookies.html`, `404.html`. Potom zvýšiť `?v=`.

Pred spustením: doplniť všetky `[DOPLNÍ AMBULANCIA]` (zoznam nižšie), nechať právnikovi skontrolovať právne texty
a odstrániť z FAQ/služieb označenia `[overiť]`.

## Odporúčané HTTP hlavičky pre ostrý hosting

GitHub Pages vlastné hlavičky nastaviť nevie (CSP je preto v `<meta>`). Pri inom hostingu (Netlify, Cloudflare Pages, vlastný server):

```
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src https://www.google.com https://maps.google.com; base-uri 'self'; form-action 'self'; object-src 'none'; frame-ancestors 'none'
X-Frame-Options: DENY
```
(`frame-ancestors` funguje iba ako HTTP hlavička, nie v meta tagu.)

## Zoznam všetkého, čo doplní ambulancia

**data.js**
- `email` – e-mail pre pacientov
- `hours[5]` – piatok: 8:00–13:00 alebo 8:00–14:30? (zdroje sa líšia)
- `insurers` – má ambulancia zmluvu aj s Union?
- služba „Estetické výplne predných zubov“ – poskytuje ju? materiály
- služba „RTG snímka“ – vlastný intraorálny RTG alebo odporúčanie? typ prístroja
- `priceList` – všetky ceny „od [DOPLNÍ AMBULANCIA] €“, potvrdiť, čo hradí poisťovňa (základná výplň, extrakcia, akútne ošetrenie), air-flow
- `google.rating`, `google.reviewCount`, odkazy `reviewsUrl`, `writeReviewUrl` (presný odkaz na Google profil)
- `transit` – čas chôdze od zastávok, overiť trasu z Hlavnej stanice
- `parking` – aktuálne podmienky parkoviska
- `address.lat/lng` – presná poloha
- `faq` – prijímate nových pacientov? čo priniesť? akútne prípady v ten istý deň? dentálna hygiena (kto, dĺžka, cena)? prevencia – potvrdiť
- `holidays` – overiť 1. 9. a 17. 11. 2027 (zmeny zákona 241/1993 Z. z.), každý rok doplniť

**index.html**
- „O ambulancii“ – text o lekárke, ďalšia výhoda (sestra / hygienička)
- fotka ambulancie (miesto je pripravené)
- „Moderné vybavenie“ v pásoch faktov
- citáty 3 recenzií so súhlasom autorov + mená
- bezbariérový prístup do ambulancie
- pätička: číslo povolenia BSK
- poznámka pri cenníku – úplný cenník

**Právne texty** (všetky musí skontrolovať právnik)
- `ochrana-osobnych-udajov.html` – e-mail, zodpovedná osoba (DPO), hosting, dátum účinnosti
- `cookies.html` – dátum účinnosti

## Licencie
- fonty Fraunces a Inter – SIL OFL 1.1 (`assets/fonts/LICENSE.txt`)
- ilustrácie, ikony, chrup – vlastná tvorba (SVG)
