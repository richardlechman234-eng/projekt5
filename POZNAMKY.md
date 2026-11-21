# Poznámky – odkiaľ sú údaje a čo sa nepodarilo overiť

Overované 21. 11. 2026.

## Zdroje
| Skratka | Zdroj |
|---|---|
| e-VÚC | register BSK: https://www.e-vuc.sk/buxus/generate_page.php?page_id=61046 (údaj „platnosť od: 15.06.2014“) |
| zdravoteka | https://zdravoteka.sk/lekari/mudr-daniela-stanislavova/ |
| azet | https://www.azet.sk/firma/473099/mudr-daniela-stanislavova/ |
| navstevalekara | https://www.navstevalekara.sk/lekari/…/mudr-daniela-stanislavova-d634.html |
| topdoktor | https://www.topdoktor.sk/doktor/…/3823-mudr-daniela-stanislavova |
| zzz | https://www.zzz.sk/zariadenie/5287-stomatochirurgicka-sukromna-ambulancia-mudr-daniela-stanislavova (sama uvádza „údaje môžu byť neaktuálne“) |
| imhd | stránky zastávok na imhd.sk |
| tvojlekar.sk | profil sa nepodarilo nájsť |

## Údaje
| Údaj | Na webe | Zdroj | Poznámka |
|---|---|---|---|
| Meno | MUDr. Daniela Stanislavová | všetky | – |
| Adresa | Líščie údolie 57, 841 04 Bratislava, Poliklinika Karlova Ves | e-VÚC, topdoktor (PSČ 841 04) | e-VÚC uvádza „98/57“; zdravoteka/azet/zzz PSČ 842 31 (staršie PSČ) |
| Pavilón, poschodie | pavilón dospelí, 4. poschodie | azet, navstevalekara, zzz | – |
| Dvere | **403** | azet, navstevalekara | **zzz uvádza 402** – overiť |
| Telefón | 02/602 643 54, 0904 515 183 | všetky | zhodné |
| IČO | 31759904 | e-VÚC, azet | – |
| E-mail | nezverejnený na webe | zzz uvádza súkromný gmail | nepoužité – doplní ambulancia |
| Po, Ut, Št | 8:00–14:30 | všetky | – |
| St | 13:00–18:00 | všetky | – |
| **Pi** | **8:00–13:00** | zdravoteka, azet, navstevalekara, zzz | **e-VÚC a topdoktor: 8:00–14:30** – e-VÚC je register, ale záznam má platnosť od 2014; väčšina novších katalógov uvádza 13:00. Overiť. |
| Chirurgický deň | utorok a štvrtok | e-VÚC, zdravoteka, zzz | použité aj v rezerváciách (stomatochirurgia len Ut/Št) |
| Poisťovne | VšZP, Dôvera | e-VÚC, zdravoteka, zzz | **Union nikde potvrdená** |
| Služby | stomatológia, preventívne prehliadky, dentálna hygiena, stomatochirurgia | e-VÚC, azet („Preventívne prehliadky, dentálna hygiena“), zdravoteka/zzz („Stomatochirurgická súkromná ambulancia“) | estetické výplne, RTG, air-flow, endodoncia – **nepotvrdené**, označené [overiť] |
| Parkovanie | parkovisko pod terasou, 30 min zdarma, potom 1,50 €/h, bezbariérový vstup výťahom z parkoviska | navstevalekara | označené [overiť] |
| Bezbariérovosť ambulancie | nezistená | – | [DOPLNÍ AMBULANCIA] |
| Google hodnotenie | nezistené | – | zástupný text; zzz má vlastné hodnotenie 5/10 – nepoužité (iný zdroj) |
| Nových pacientov | nezistené | topdoktor: „Online objednanie nie je dostupné“ | [DOPLNÍ AMBULANCIA] |

## MHD
| Údaj | Stav |
|---|---|
| Segnerova (Poliklinika Karlova Ves): 4 (Dúbravka / Zlaté piesky; Stn. Nové Mesto), 9 (Karlova Ves / Ružinov), N34 (Dúbravka / Hlavná stanica) | **overené** na imhd.sk (stránka zastávky) |
| Jurigovo nám. (Poliklinika Karlova Ves): 139, smer Cintorín Slávičie | **overené** na imhd.sk (stránka zastávky ukazuje len tento smer) |
| Z Hlavnej stanice: el. 1 → Vysoká → el. 9 → Segnerova | **neoverené** v plánovači (plánovač sa nedá automaticky vyplniť). Podľa dostupných zdrojov linka 1 stojí na zastávke Vysoká; čas „približne 20–25 min“ je odhad – overiť na imhd.sk |
| Čas chôdze od zastávok | neoverený |
| Koncové zastávky liniek | stránky liniek na imhd.sk sa nepodarilo načítať; uvedené smery sú z tabule zastávky |

## Ostatné
- **Zubná pohotovosť**: odkaz na oficiálny prehľad BSK (bratislavskykraj.sk/zdravie/ambulantna-pohotovostna-sluzba/) namiesto konkrétnej
  ambulancie – adresy a hodiny pohotovostí sa často menia (napr. Petržalka, Panónska cesta – nové hodiny od 27. 5. 2026; Ružinov, Krížna 44; Drieňová – DENTA Group).
- **Sviatky**: 8. 5. a 15. 9. sú od 2027 opäť dni pracovného pokoja (MPSVR SR). Stav 1. 9. a 17. 11. 2027 sa nepodarilo overiť – nie sú v zozname.
- **Poloha (lat/lng)** v schema.org je približná.
- **Hradenie prevencie**: všeobecné pravidlo (dospelí 1× ročne, deti 2× ročne) – v texte označené na potvrdenie.
- **Supabase**: sídlo spoločnosti v GDPR texte treba vziať z aktuálnej zmluvy DPA.

## Testovanie (21. 11. 2026)
- Chrome (Playwright), desktop 1366×860 a mobil 390×844: chrup (myš, dotyk, klávesnica), kalendár (víkendy, minulé dni,
  chirurgické dni, obsadené sloty), demo odoslanie, .ics, zrušenie (token, kód+telefón, limit pokusov), admin demo, cookie lišta,
  mapa až po kliknutí/súhlase (0 externých požiadaviek pred tým), odkazy, konzola bez chýb.
- `supabase/schema.sql` otestovaný v PGlite (PostgreSQL vo WASM): RLS, slot_taken, neplatné časy, too_many, rate limit,
  zrušenie a uvoľnenie slotu, too_late, anonymizácia, opakované spustenie skriptu.
- Ostrý režim (booking.js + zrusit.js) otestovaný proti mock REST API nad tou istou databázou.
- Admin v ostrom režime (prihlásenie cez Supabase Auth) **nie je otestovaný proti skutočnému Supabase** – otestovať po založení projektu.
- Lighthouse (s gzip ako na GitHub Pages), ostrý režim: index mobil 95/100/100/100, desktop 100/100/100/100.
  V režime návrhu je SEO 60 kvôli zámernému `noindex`.
