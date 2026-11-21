/* =====================================================================
   ÚDAJE WEBU NA JEDNOM MIESTE
   ---------------------------------------------------------------------
   Tu sa upravuje všetko, čo sa na webe mení: kontakty, ordinačné hodiny,
   služby, cenník, poisťovne, otázky (FAQ), rezervácie a Supabase.
   Stránky si tieto údaje načítajú samy – v HTML ich netreba prepisovať.

   Pravidlá úprav (aj pre laika):
   - Text píšte medzi apostrofy: 'takto'. Apostrof v texte napíšte ako \'.
   - Za každou položkou zoznamu je čiarka.
   - Po úprave zvýšte číslo ?v=… v HTML súboroch (README → „Cache“),
     aby návštevníci nevideli starú verziu.
   - Všetko, čo je označené [DOPLNÍ AMBULANCIA], treba pred spustením
     nahradiť skutočným údajom.
   ===================================================================== */

// Značka pre CSS: stránka beží s JavaScriptom (animácie pri scrollovaní a pod.).
document.documentElement.classList.add('js');

window.ZUB = {

  /* -------------------------------------------------------------------
     REŽIM WEBU
     true  = NÁVRH: hore pruh „Návrh webstránky…“, ukážkové označenia.
     false = OSTRÝ WEB: pruh zmizne. (Značku noindex v HTML odstráňte podľa
             README → „Prepnutie do ostrého režimu“.)
     ------------------------------------------------------------------- */
  draft: true,

  /* ------------------------------ ZÁKLAD ------------------------------ */
  name: 'MUDr. Daniela Stanislavová',
  shortName: 'Zubná ambulancia MUDr. Stanislavová',
  tagline: 'Ambulancia zubného lekárstva',
  slogan: 'Zdravý úsmev bez stresu.',
  ico: '31759904',
  email: '',                         // [DOPLNÍ AMBULANCIA] – e-mail pre pacientov (prázdne = nezobrazí sa)
  web: 'https://richardlechman234-eng.github.io/projekt5/',   // adresa webu (pre odkazy v .ics a zrušenie)

  phone: '+421904515183',            // hlavné číslo (mobil) – použije sa v tlačidlách „Zavolať“
  phoneDisplay: '0904 515 183',
  landline: '+421260264354',         // pevná linka
  landlineDisplay: '02/602 643 54',

  address: {
    building: 'Poliklinika Karlova Ves',
    street: 'Líščie údolie 57',
    zip: '841 04',
    city: 'Bratislava',
    district: 'Karlova Ves',
    pavilion: 'pavilón pre dospelých',
    floor: '4. poschodie',
    door: '403',
    lat: 48.1574,                    // približná poloha polikliniky (pre schema.org) [overiť]
    lng: 17.0590
  },

  /* ------------------------ ORDINAČNÉ HODINY -------------------------
     Čas Europe/Bratislava. 1 = pondelok … 7 = nedeľa. null = neordinuje.
     note = krátka poznámka k dňu (zobrazí sa v tabuľke hodín).          */
  hours: {
    1: { from: '08:00', to: '14:30' },
    2: { from: '08:00', to: '14:30', note: 'chirurgický deň' },
    3: { from: '13:00', to: '18:00' },
    4: { from: '08:00', to: '14:30', note: 'chirurgický deň' },
    5: { from: '08:00', to: '13:00' },   // zdroje sa líšia (13:00 / 14:30) – POZNAMKY.md [overiť]
    6: null,
    7: null
  },

  /* ---------------------------- POISŤOVNE ----------------------------
     Iba názvy, bez log. Union nie je v registri BSK – POZNAMKY.md.       */
  insurers: [
    'Všeobecná zdravotná poisťovňa (VšZP)',
    'DÔVERA zdravotná poisťovňa'
  ],

  /* --------------------------- REZERVÁCIE ---------------------------- */
  booking: {
    slotMinutes: 30,          // dĺžka jedného termínu v minútach
    daysAhead: 60,            // na koľko dní dopredu sa dá objednať
    minHoursAhead: 2,         // najskorší termín = teraz + toľko hodín
    cancelHoursBefore: 24,    // zrušenie online najneskôr X hodín pred termínom (to isté je v supabase/schema.sql)
    retentionMonths: 12,      // po koľkých mesiacoch od termínu sa osobné údaje anonymizujú (aj v schema.sql)
    lastSlotBeforeClose: true // posledný termín končí presne o zatváracej hodine
  },

  /* Sviatky SR (dni pracovného pokoja) – v tieto dni sa nedá objednať.
     Formát RRRR-MM-DD. Na začiatku roka doplňte nový rok.
     1. 9. a 17. 11. 2027: stav po zmenách zákona 241/1993 Z. z. treba overiť. */
  holidays: [
    '2026-12-24', '2026-12-25', '2026-12-26',
    '2027-01-01', '2027-01-06', '2027-03-26', '2027-03-29',
    '2027-05-01', '2027-05-08', '2027-07-05', '2027-08-29',
    '2027-09-15', '2027-11-01', '2027-12-24', '2027-12-25', '2027-12-26'
  ],

  /* Dni, keď ambulancia neordinuje (dovolenka, školenie) – rovnaký formát. */
  closedDays: [
    // '2026-12-28', '2026-12-29'
  ],

  /* ----------------------------- SLUŽBY ------------------------------
     id     – technický názov (nemeniť, používa ho chrup, cenník aj rezervácia)
     icon   – názov ikony (pozri ICONS v site.js)
     days   – (nepovinné) dni, kedy sa dá službu objednať online (2 = utorok, 4 = štvrtok)
     verify – true = ambulancia musí potvrdiť, že službu poskytuje                       */
  services: [
    {
      id: 'prevencia', name: 'Preventívna prehliadka', icon: 'search',
      short: 'Pravidelná kontrola celého chrupu, ďasien a sliznice.',
      desc: 'Lekárka skontroluje všetky zuby, ďasná aj sliznicu, odhalí kaz v začiatku a poradí s domácou starostlivosťou.',
      points: ['Kontrola zubov a výplní', 'Vyšetrenie ďasien a sliznice', 'Plán ďalšieho ošetrenia', 'Rady k čisteniu zubov']
    },
    {
      id: 'vyplne', name: 'Ošetrenie kazu a výplne', icon: 'tooth',
      short: 'Odstránenie kazu a šetrná výplň stoličiek aj črenových zubov.',
      desc: 'Kaz včas odstránime a zub zrekonštruujeme výplňou. Pred ošetrením vám povieme, aké materiály prichádzajú do úvahy a koľko stoja.',
      points: ['Ošetrenie zubného kazu', 'Výplne bočných zubov', 'Výmena starých výplní', 'Lokálne znecitlivenie']
    },
    {
      id: 'esteticke', name: 'Estetické výplne predných zubov', icon: 'sparkle', verify: true,
      short: 'Výplne vo farbe zuba, aby oprava nebola vidieť.',
      desc: 'Predné zuby ošetríme výplňou vo farbe vlastného zuba. [DOPLNÍ AMBULANCIA – potvrdiť ponuku a materiály]',
      points: ['Výplne vo farbe zuba', 'Oprava odlomenej hrany', '[DOPLNÍ AMBULANCIA]']
    },
    {
      id: 'chirurgia', name: 'Stomatochirurgia a extrakcie', icon: 'scalpel', days: [2, 4],
      short: 'Trhanie zubov vrátane zubov múdrosti. Chirurgické dni: utorok a štvrtok.',
      desc: 'Extrakcie zubov a menšie chirurgické zákroky v ústnej dutine. Chirurgické ošetrenia plánujeme na utorok a štvrtok.',
      points: ['Extrakcia zuba', 'Zuby múdrosti', 'Ošetrenie po zákroku a kontrola', 'Lokálna anestézia']
    },
    {
      id: 'hygiena', name: 'Dentálna hygiena', icon: 'drop',
      short: 'Odstránenie zubného kameňa a povlaku, zdravšie ďasná.',
      desc: 'Profesionálne odstránenie zubného kameňa a povlaku, leštenie zubov a nácvik správneho čistenia. Pomáha pri krvácaní ďasien.',
      points: ['Odstránenie zubného kameňa', 'Odstránenie povlaku a leštenie', 'Inštruktáž čistenia', 'Odporúčanie pomôcok']
    },
    {
      id: 'rtg', name: 'RTG snímka', icon: 'scan', verify: true,
      short: 'Röntgenová snímka zuba pre presnú diagnostiku.',
      desc: 'Snímka ukáže kaz medzi zubami, stav koreňa aj kosti. [DOPLNÍ AMBULANCIA – intraorálny RTG priamo v ambulancii, alebo odporúčanie na pracovisko v poliklinike?]',
      points: ['Snímka jedného zuba', 'Ukáže skrytý kaz a zápal', '[DOPLNÍ AMBULANCIA – typ prístroja]']
    },
    {
      id: 'akutne', name: 'Akútna bolesť zuba', icon: 'bolt',
      short: 'Bolí vás zub? Zavolajte, pokúsime sa vás vziať čo najskôr.',
      desc: 'Pri akútnej bolesti nám radšej zavolajte – termín online je len žiadosť a pri bolesti nechcete čakať na potvrdenie.',
      points: ['Utíšenie bolesti', 'Diagnostika príčiny', 'Prvé ošetrenie', 'Plán ďalšej liečby']
    }
  ],

  /* ------------------------------ CENNÍK -----------------------------
     price: 'insurance' = „hradí poisťovňa“ (podľa podmienok poisťovne)
            alebo text, napr. 'od 35 €'
     service: id služby, ktorá sa predvyplní po kliknutí na „Objednať“      */
  priceList: [
    {
      category: 'Prevencia a vyšetrenie',
      items: [
        { name: 'Preventívna prehliadka', includes: 'Kontrola chrupu, ďasien a sliznice, 1× ročne (dospelí)', price: 'insurance', service: 'prevencia' },
        { name: 'Vstupné vyšetrenie nového pacienta', includes: 'Prvá návšteva, zápis do karty, plán liečby', price: 'od [DOPLNÍ AMBULANCIA] €', service: 'prevencia' },
        { name: 'RTG snímka zuba', includes: 'Intraorálna snímka [overiť]', price: 'od [DOPLNÍ AMBULANCIA] €', service: 'rtg' }
      ]
    },
    {
      category: 'Ošetrenie zubov',
      items: [
        { name: 'Ošetrenie kazu – základná výplň', includes: 'Výplň v rozsahu hradenom poisťovňou [overiť]', price: 'insurance', service: 'vyplne' },
        { name: 'Fotokompozitná (biela) výplň', includes: 'Výplň vo farbe zuba, nadštandardný materiál', price: 'od [DOPLNÍ AMBULANCIA] €', service: 'esteticke' },
        { name: 'Ošetrenie koreňových kanálikov', includes: 'Endodontické ošetrenie, cena podľa počtu kanálikov', price: 'od [DOPLNÍ AMBULANCIA] €', service: 'vyplne' },
        { name: 'Akútne ošetrenie bolesti', includes: 'Vyšetrenie a prvé ošetrenie', price: 'insurance', service: 'akutne' }
      ]
    },
    {
      category: 'Chirurgia',
      items: [
        { name: 'Extrakcia zuba', includes: 'Vytrhnutie zuba v lokálnej anestézii', price: 'insurance', service: 'chirurgia' },
        { name: 'Chirurgická extrakcia zuba múdrosti', includes: 'Náročnejšie vybratie zuba, kontrola po zákroku', price: 'od [DOPLNÍ AMBULANCIA] €', service: 'chirurgia' },
        { name: 'Anestézia', includes: 'Lokálne znecitlivenie', price: 'od [DOPLNÍ AMBULANCIA] €', service: 'chirurgia' }
      ]
    },
    {
      category: 'Dentálna hygiena',
      items: [
        { name: 'Dentálna hygiena', includes: 'Odstránenie kameňa a povlaku, leštenie, inštruktáž', price: 'od [DOPLNÍ AMBULANCIA] €', service: 'hygiena' },
        { name: 'Air-flow (pieskovanie)', includes: 'Odstránenie pigmentu [overiť ponuku]', price: 'od [DOPLNÍ AMBULANCIA] €', service: 'hygiena' }
      ]
    }
  ],

  /* -------------------------- GOOGLE A MAPY --------------------------
     rating / reviewCount: kým je null, zobrazí sa zástupný text.
     reviewsUrl / writeReviewUrl: odkaz na Google profil ambulancie
     (Google Maps → profil → Zdieľať; pri „Napísať recenziu“ odkaz z Google Business Profile). */
  google: {
    rating: null,          // napr. 4.8
    reviewCount: null,     // napr. 37
    reviewsUrl: 'https://www.google.com/maps/search/?api=1&query=MUDr.+Daniela+Stanislavov%C3%A1%2C+L%C3%AD%C5%A1%C4%8Die+%C3%BAdolie+57%2C+Bratislava',
    writeReviewUrl: 'https://www.google.com/maps/search/?api=1&query=MUDr.+Daniela+Stanislavov%C3%A1%2C+L%C3%AD%C5%A1%C4%8Die+%C3%BAdolie+57%2C+Bratislava',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Poliklinika+Karlova+Ves%2C+L%C3%AD%C5%A1%C4%8Die+%C3%BAdolie+57%2C+Bratislava',
    navigateUrl: 'https://www.google.com/maps/dir/?api=1&destination=Poliklinika+Karlova+Ves%2C+L%C3%AD%C5%A1%C4%8Die+%C3%BAdolie+57%2C+Bratislava',
    embedUrl: 'https://maps.google.com/maps?q=Poliklinika%20Karlova%20Ves%2C%20L%C3%AD%C5%A1%C4%8Die%20%C3%BAdolie%2057%2C%20Bratislava&z=16&output=embed'
  },

  /* ------------------------------ MHD -------------------------------- */
  transit: {
    plannerUrl: 'https://imhd.sk/ba/planovac-cesty',
    stops: [
      {
        label: 'Hlavná zastávka',
        name: 'Segnerova (Poliklinika Karlova Ves)',
        walk: 'pár krokov od polikliniky [overiť čas chôdze]',
        url: 'https://imhd.sk/ba/zastavka/Segnerova-Poliklinika-Karlova-Ves/ca71b77189848688cc',
        lines: [
          { no: '4', type: 'tram', route: 'Dúbravka ↔ Zlaté piesky / Stn. Nové Mesto' },
          { no: '9', type: 'tram', route: 'Karlova Ves ↔ Ružinov' },
          { no: 'N34', type: 'night', route: 'Dúbravka ↔ Hlavná stanica' }
        ]
      },
      {
        label: 'Druhá zastávka',
        name: 'Jurigovo nám. (Poliklinika Karlova Ves)',
        walk: 'pri poliklinike [overiť čas chôdze]',
        url: 'https://imhd.sk/ba/zastavka/Jurigovo-n%C3%A1m-Poliklinika-Karlova-Ves/ca71b771898681cc',
        lines: [
          { no: '139', type: 'bus', route: 'smer Cintorín Slávičie' }
        ]
      }
    ],
    fromStation: {
      title: 'Z Hlavnej stanice',
      steps: ['Električka 1 z Hlavnej stanice', 'Prestup na zastávke Vysoká', 'Električka 9 smer Karlova Ves', 'Výstup Segnerova (Poliklinika Karlova Ves)'],
      time: 'približne 20 – 25 minút (overte v plánovači)'
    }
  },

  /* Parkovanie – podľa navstevalekara.sk, treba overiť. */
  parking: 'Parkovisko pod terasou polikliniky: prvých 30 minút zdarma, potom 1,50 € za hodinu. Z parkoviska vedie bezbariérový vstup výťahom. [overiť aktuálne podmienky]',

  /* Zubná pohotovosť – oficiálny a aktuálny prehľad vedie Bratislavský samosprávny kraj. */
  emergency: {
    url: 'https://bratislavskykraj.sk/zdravie/ambulantna-pohotovostna-sluzba/',
    label: 'Prehľad pohotovostí na bratislavskykraj.sk'
  },

  /* ------------------------------- FAQ -------------------------------
     Odpoveď je obyčajný text. Odkazy sa doplnia automaticky podľa „link“. */
  faq: [
    {
      q: 'Prijímate nových pacientov?',
      a: '[DOPLNÍ AMBULANCIA – áno / nie / len v obmedzenom počte]. Pri objednávke stačí zaškrtnúť „Som nový pacient“ a my sa vám ozveme.'
    },
    {
      q: 'Čo si priniesť na prvú návštevu?',
      a: 'Preukaz poistenca, zoznam liekov, ktoré užívate, a ak ich máte, staršie RTG snímky alebo správy od predchádzajúceho zubára. [DOPLNÍ AMBULANCIA – doplniť, ak treba niečo ďalšie]'
    },
    {
      q: 'Čo robiť pri akútnej bolesti a mimo ordinačných hodín?',
      a: 'Počas ordinačných hodín nám zavolajte na 0904 515 183 – akútne prípady sa snažíme zaradiť v ten istý deň [DOPLNÍ AMBULANCIA – potvrdiť]. Mimo ordinačných hodín, cez víkend a sviatky ošetrí zubná pohotovosť. Aktuálny zoznam pohotovostí v Bratislave s adresami a hodinami vedie Bratislavský samosprávny kraj.',
      link: { text: 'Zubné pohotovosti v Bratislave (BSK)', href: 'https://bratislavskykraj.sk/zdravie/ambulantna-pohotovostna-sluzba/' }
    },
    {
      q: 'Ako zrušiť termín?',
      a: 'Po objednaní dostanete odkaz „Zrušiť termín“ a krátky rezervačný kód (nájdete ich aj v pozvánke do kalendára). Cez odkaz zrušíte termín online najneskôr 24 hodín vopred. Ak odkaz nemáte, na stránke zrušenia zadajte rezervačný kód a telefón. Neskôr nám prosím zavolajte na 0904 515 183.',
      link: { text: 'Zrušiť termín', href: 'zrusit.html' }
    },
    {
      q: 'Robíte dentálnu hygienu?',
      a: 'Áno, dentálna hygiena patrí medzi naše služby (podľa registra BSK). Objednať sa môžete cez formulár alebo telefonicky. [DOPLNÍ AMBULANCIA – kto ju robí, dĺžka a cena]'
    },
    {
      q: 'Hradí preventívnu prehliadku poisťovňa?',
      a: 'Preventívnu prehliadku u zubára hradí zdravotná poisťovňa dospelým spravidla raz ročne, deťom dvakrát ročne. Ambulancia má zmluvu s VšZP a Dôverou. Presné podmienky si overte u svojej poisťovne. [DOPLNÍ AMBULANCIA – potvrdiť]'
    }
  ],

  /* ----------------------------- SUPABASE ----------------------------
     Kam sa ukladajú rezervácie. Kým je url prázdne, web beží v DEMO režime
     (nič sa neodošle, všetko sa len ukáže v prehliadači).
     url a publishableKey nájdete v Supabase: Project Settings → API Keys.
     Sem patrí IBA verejný kľúč (sb_publishable_… alebo „anon public“).
     Tajný kľúč (sb_secret_… / service_role) sem NIKDY nevkladajte.       */
  supabase: {
    url: '',
    publishableKey: ''
  }
};
