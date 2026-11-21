# Zubná ambulancia MUDr. Daniela Stanislavová – návrh webu

> **NÁVRH webstránky** pripravený na ponuku ambulancii. Nejde o oficiálny web ambulancie.
> Kým je v režime návrhu, má hore pruh „Návrh webstránky…“ a všetky stránky majú `noindex, nofollow`.

Čisté HTML + CSS + JavaScript, bez buildu. Funguje na GitHub Pages.

## Obsah

| Súbor | Čo robí |
|---|---|
| `data.js` | **všetky údaje webu**: kontakty, hodiny, služby, cenník, poisťovne, FAQ, MHD, sviatky, nastavenia rezervácií, Supabase, prepínač návrh/ostrý |
| `common.js` | spoločné funkcie (dátumy v Europe/Bratislava, termíny, volanie Supabase, demo úložisko, .ics, dialóg, pruh návrhu) |
| `site.js` | hlavná stránka: stav „Teraz ordinuje“, hodiny, služby, cenník, FAQ, MHD, mapa po súhlase, menu, animácie |
| `chrup.js` | interaktívny SVG chrup (myš, dotyk, klávesnica) |
| `booking.js` | rezervačný formulár, kalendár, časové sloty, odoslanie, potvrdenie, .ics |
| `consent.js` | cookie lišta a nastavenia (nevyhnutné / mapy), udalosť `zub:consent` |
| `zrusit.html` + `zrusit.js` | zrušenie termínu pacientom (odkaz s tokenom alebo kód + telefón) |
| `admin.html` + `admin.js` + `admin.css` | administrácia rezervácií (Supabase Auth) |
| `ochrana-osobnych-udajov.html`, `cookies.html`, `podmienky-objednavania.html`, `404.html` | podstránky |
| `supabase/schema.sql` | databáza: tabuľka, obmedzenia, RLS, RPC funkcie, anonymizácia |
| `nastroje/ostry-rezim.mjs` | prepnutie návrh ↔ ostrý režim |
| `vendor/supabase.js` | knižnica supabase-js (MIT), iba pre admin v ostrom režime |
| `assets/` | favicon, ikony, OG obrázok, lokálne fonty |

## Spustenie lokálne

Stránky sa musia otvárať cez webový server (nie dvojklikom na súbor):

```bash
cd projekt5
python -m http.server 8000
# otvoriť http://localhost:8000
```

Bez nastaveného Supabase beží **DEMO režim**: formulár nič neodosiela, žiadosti sa uložia iba do prehliadača,
fungujú zrušenie aj administrácia (`/admin.html`) s ukážkovými, zjavne vymyslenými dátami.

## Nasadenie na GitHub Pages

1. Vytvorte repozitár (napr. `projekt5`) a nahrajte doň obsah priečinka.
2. GitHub → **Settings → Pages → Build and deployment → Source: Deploy from a branch**, vetva `main`, priečinok `/ (root)`.
3. Web bude na `https://<používateľ>.github.io/projekt5/`.
4. Ak je iná adresa (vlastná doména alebo iný názov repozitára), upravte:
   - `web` v `data.js`,
   - `canonical` / `og:url` / `og:image` a JSON-LD `url` v `index.html`,
   - cesty `/projekt5/…` v `404.html` (GitHub Pages zobrazuje 404 z ľubovoľnej adresy, preto absolútne cesty).

## Úprava obsahu (data.js)

Všetko podstatné je v `data.js` s komentármi – texty, hodiny (`hours`), sviatky (`holidays`), dovolenky (`closedDays`),
služby (`services`), cenník (`priceList`), FAQ (`faq`), Google odkazy a hodnotenie (`google`), MHD (`transit`).

**Cache:** po každej zmene zvýšte číslo `?v=1` → `?v=2` vo všetkých HTML súboroch (napr. hromadne nahradiť `?v=1` za `?v=2`),
inak môžu návštevníci vidieť starú verziu súborov.

**Pozor – hodnoty, ktoré sú aj v databáze** (`supabase/schema.sql`, funkcie `zub_setting` a `zub_in_hours`):
ordinačné hodiny, dĺžka slotu, počet dní dopredu, lehota zrušenia, doba uchovania. Pri zmene upravte obe miesta
a SQL spustite znova. Dĺžka slotu musí deliť 60 (15, 20, 30, 60).

## Nastavenie Supabase krok za krokom

1. Na [supabase.com](https://supabase.com) vytvorte projekt. **Region: Central EU (Frankfurt)** alebo iný v EÚ. Zapíšte si heslo databázy.
2. **Integrations → Cron → Enable** (zapne `pg_cron` pre automatickú anonymizáciu).
3. **SQL Editor → New query** → vložte celý `supabase/schema.sql` → **Run**. Na konci má byť hláška „Anonymizácia naplánovaná (pg_cron)“.
   Skript sa dá spustiť opakovane.
4. **Authentication → Sign In / Providers → Email**: vypnite **Allow new users to sign up** (účty vytvára iba správca).
5. **Authentication → Users → Add user → Create new user**: e-mail a silné heslo lekárky, zaškrtnúť *Auto Confirm User*.
6. V SQL Editore spustite (s jej e-mailom):
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'lekarka@example.sk'
   on conflict do nothing;
   ```
7. **Project Settings → API Keys**: skopírujte **Project URL** a **Publishable key** (`sb_publishable_…`, alebo starší „anon public“).
   Vložte ich do `data.js → supabase.url` a `publishableKey`. **Nikdy** sem nedávajte `service_role` / `sb_secret_…`.
8. V CSP (meta tag na každej stránke) je povolené `https://*.supabase.co`. Pri vlastnej doméne Supabase ju doplňte do `connect-src`.
9. **Authentication → URL Configuration → Site URL**: adresa webu (napr. `https://…github.io/projekt5/`).
10. Otestujte: objednajte termín na webe → objaví sa v `admin.html` → potvrďte → zrušte cez odkaz.

### Bezpečnostný model databázy
- Anonymný návštevník **nemá na tabuľku žiadne právo** (ani SELECT, ani priamy INSERT). Žiadosť vkladá iba RPC
  `create_reservation(...)` (security definer), ktorá kontroluje dátum, ordinačné hodiny, zarovnanie slotu, formát údajov
  a limit 3 aktívnych žiadostí na telefón. Vráti krátky kód a 48-znakový náhodný token na zrušenie.
- Dvojitej rezervácii bráni unikátny index `(date, time_slot)` pre stavy `pending` a `confirmed`.
- Obsadenosť: `get_taken_slots(date)` a `get_taken_range(from, to)` vracajú **iba časy**.
- Zrušenie: `get_reservation_by_token`, `cancel_reservation(token, dôvod)` (lehota 24 h), `find_reservation(kód, telefón)`
  s limitom 5 pokusov za hodinu na kód. Neplatný alebo starý token = všeobecná hláška.
- Admin (používateľ z tabuľky `admins`) smie čítať všetko a meniť **iba stĺpec `status`**.
- Každú noc sa záznamy starší ako 12 mesiacov od termínu anonymizujú (`anonymize_old_reservations`).

## Prepnutie z návrhu do ostrého režimu

```bash
node nastroje/ostry-rezim.mjs          # draft:false + odstráni noindex z verejných stránok
node nastroje/ostry-rezim.mjs --navrh  # späť do návrhu
```
Ručne: v `data.js` nastaviť `draft: false` a zmazať riadok `<meta name="robots" content="noindex, nofollow">`
z `index.html`, `ochrana-osobnych-udajov.html`, `cookies.html`, `podmienky-objednavania.html`, `404.html`.
`admin.html` a `zrusit.html` ostávajú **vždy** noindex. Potom zvýšiť `?v=`.

Pred spustením: doplniť všetky `[DOPLNÍ AMBULANCIA]` (zoznam nižšie), nechať právnikovi skontrolovať právne texty,
nastaviť Supabase a odstrániť z FAQ/služieb označenia `[overiť]`.

## Odporúčané HTTP hlavičky pre ostrý hosting

GitHub Pages vlastné hlavičky nastaviť nevie (CSP je preto v `<meta>`). Pri inom hostingu (Netlify, Cloudflare Pages, vlastný server):

```
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://*.supabase.co; frame-src https://www.google.com https://maps.google.com; base-uri 'self'; form-action 'self'; object-src 'none'; frame-ancestors 'none'
X-Frame-Options: DENY
```
(`frame-ancestors` funguje iba ako HTTP hlavička, nie v meta tagu.) Pre `zrusit.html` a `admin.html` navyše `Referrer-Policy: no-referrer`
a `Cache-Control: no-store`.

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
- `ochrana-osobnych-udajov.html` – e-mail, zodpovedná osoba (DPO), región Supabase, sídlo Supabase podľa DPA, hosting, dátum účinnosti
- `podmienky-objednavania.html` – lehota potvrdenia, čo pri neprídení, dátum účinnosti
- uzavrieť zmluvu o spracúvaní (DPA) so Supabase

## Licencie
- supabase-js – MIT (`vendor/supabase-LICENSE`)
- fonty Fraunces a Inter – SIL OFL 1.1 (`assets/fonts/LICENSE.txt`)
- ilustrácie, ikony, chrup – vlastná tvorba (SVG)
