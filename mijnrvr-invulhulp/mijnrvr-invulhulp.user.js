// ==UserScript==
// @name         MijnRvR invulhulp (Civiel / Bestuur)
// @namespace    https://github.com/VanOostveen/prodeo
// @version      0.1.0
// @description  Vult de tabbladen Zaak, Bijzonderheden en Bijlage(n) van een aanvraag toevoeging in op basis van een preset en een korte JSON. Slaat niets op en verstuurt nooit zelf.
// @match        https://www.mijnrvr.nl/aanvraagToevoegen.seam*
// @grant        none
// @run-at       document-idle
// @noframes
// ==/UserScript==

/*
 * WAT DIT SCRIPT WEL EN NIET DOET
 * - Het vult alleen velden op de tabbladen Zaak, Bijzonderheden en Verklaring / Bijlage(n).
 * - De tabbladen Client(e), Leefsituatie en Adres raakt het niet aan (die vul je zelf in of importeer je
 *   uit je kantoorsoftware).
 * - Het klikt nooit op "Opslaan als concept" of "Versturen".
 * - Het maakt zelf geen netwerkverbindingen, laadt geen externe code en bewaart niets.
 *   (De pagina zelf stuurt elke wijziging naar de RvR, net als bij handmatig invullen.)
 * - De verklaring ("Gaat u als gemachtigde akkoord ...") blijft standaard een handmatige klik.
 *
 * Er staat bewust geen update-adres in de kop. Installeer het script door de tekst te kopieren en te
 * plakken; dan werkt het zichzelf niet bij. Installeer je het via een link, zet dan in Tampermonkey het
 * controleren op updates voor dit script uit. Zie LEESMIJ.md.
 *
 * Niet verbonden aan of goedgekeurd door de Raad voor Rechtsbijstand. Gebruik op eigen verantwoordelijkheid:
 * de advocaat blijft verantwoordelijk voor de juistheid van de aanvraag.
 */

(function () {
  'use strict';

  /* =====================================================================
   * 1. INSTELLINGEN - dit blok pas je zelf aan voor je eigen praktijk
   * ===================================================================== */

  // De verklaring is de bevestiging dat alle gegevens juist zijn. Standaard zet het script
  // die NIET; je klikt hem zelf aan nadat je het formulier hebt gecontroleerd.
  const VERKLARING_AUTOMATISCH = false;

  // false = een veld dat al een (andere) waarde heeft wordt overgeslagen en gemeld.
  const OVERSCHRIJVEN = false;

  // Waarden die voor elke aanvraag gelden. null = het script vult dit veld niet in.
  // Alles staat standaard op null: vul hier alleen in wat in jouw praktijk echt altijd geldt.
  // Elke waarde kan per zaak in de JSON worden overschreven. Een ingevuld voorbeeld staat in LEESMIJ.md.
  const BASIS = {
    // --- tabblad Zaak ---
    ingeschreven: null,              // true/false  "Staat u ... ingeschreven bij de Raad?"
    wederpartij: null,               // tekst       "Naam wederpartij"
    classificatie_wederpartij: null, // (deel van) de tekst van de keuze
    zelfstandig_beroep: null,        // true/false
    rol: null,                       // 'eisend' | 'verwerend'
    financieel_belang: null,         // 'nee' | 'ja' | 'onbekend'
    soort_rechtsbijstand: null,      // 'onbekend' | 'advies' | 'procedure'
    instantie: null,                 // tekst "Procedure instantie"
    cassatie: null,                  // true/false
    eerder_toevoeging: null,         // true/false
    helpdesk_toezegging: null,       // true/false
    // --- tabblad Bijzonderheden ---
    korting: null,                   // true/false  "aanleiding om een korting op de eigen bijdrage toe te passen?"
    korting_toelichting: null,       // tekst, gebruikt als de gekozen reden om een toelichting vraagt
    gelijktijdig: null,
    failliet: null,
    schuldsanering: null,
    loonbeslag: null,
    bijzondere_regeling: null,
    gedetineerd: null,
    asielzoeker: null,
    // --- tabblad Verklaring / Bijlage(n) ---
    bijlagen: null,                  // 'nee' | 'ja' | 'high_trust' (de laatste alleen voor deelnemers High Trust)
    akkoord_verklaring: true         // alleen toegepast als VERKLARING_AUTOMATISCH = true
  };

  // Een preset per zaakcode. "rechtsgebied" is de exacte tekst uit de keuzelijst.
  // "rechtsbelang" zijn zoektermen voor de tweede keuzelijst; de eerste die precies
  // een keuze oplevert wint. Na het kiezen controleert het script of het formulier
  // dezelfde zaakcode toont.
  // LET OP: de koppeling code -> rechtsgebied is afgeleid van de officiele zaakcodelijst
  // en nog niet op de echte pagina getest.
  const PRESETS = {
    C010: { titel: 'C010 - Wet werk en bijstand (Participatiewet)', rechtsgebied: 'Sociale voorz.', rechtsbelang: ['C010', 'Wet werk en bijstand', 'Participatiewet'] },
    C030: { titel: 'C030 - Sociale voorzieningen, overige zaken', rechtsgebied: 'Sociale voorz.', rechtsbelang: ['C030', 'overige zaken'] },
    D010: { titel: 'D010 - Werkloosheidswet', rechtsgebied: 'Sociale verz.', rechtsbelang: ['D010', 'Werkloosheidswet'] },
    D020: { titel: 'D020 - Arbeidsongeschiktheid (WIA / WAO)', rechtsgebied: 'Sociale verz.', rechtsbelang: ['D020', 'Arbeidsongeschiktheid'] },
    D070: { titel: 'D070 - Sociale verzekeringen, overige zaken', rechtsgebied: 'Sociale verz.', rechtsbelang: ['D070', 'overige zaken'] },
    B010: { titel: 'B010 - Bestuursrecht', rechtsgebied: 'Bestuursrecht', rechtsbelang: ['B010', 'Bestuursrecht'] },
    W010: { titel: 'W010 - Overige geschillen woonrecht', rechtsgebied: 'Wonen', rechtsbelang: ['W010', 'Overige geschillen'] }
  };

  // Reden voor de korting op de eigen bijdrage, per fase. "zoek" is (een deel van) de tekst van de
  // keuze op het formulier; "toelichting: true" vult daarna korting_toelichting in.
  // null = het script kiest geen reden; dat doe je dan zelf.
  const KORTING_REDEN = {
    advies: null,
    bezwaar: null,
    beroep: { zoek: ['beroep of cassatie'], toelichting: false },
    hoger_beroep: { zoek: ['beroep of cassatie'], toelichting: false },
    cassatie: { zoek: ['beroep of cassatie'], toelichting: false }
  };

  /* =====================================================================
   * 2. VASTE GEGEVENS VAN HET FORMULIER (uit de opgeslagen pagina's)
   * ===================================================================== */

  const P = 'tabbeddata:';
  const FORMULIERTYPE = 'CIV';
  const TIJD = { min: 250, rust: 350, max: 8000 };

  const JANEE = ['ingeschreven', 'zelfstandig_beroep', 'cassatie', 'eerder_toevoeging', 'helpdesk_toezegging',
    'korting', 'gelijktijdig', 'failliet', 'schuldsanering', 'loonbeslag', 'bijzondere_regeling',
    'gedetineerd', 'asielzoeker', 'akkoord_verklaring'];
  const KEUZES = {
    rol: { eisend: 'EISEND', verwerend: 'VERWEREND' },
    financieel_belang: { nee: 'NEE', ja: 'JA', onbekend: 'NVT' },
    soort_rechtsbijstand: { onbekend: 'ONBEKEND', advies: 'ADVIES', procedure: 'PROCEDURE' },
    bijlagen: { nee: 'NEE', ja: 'JA', high_trust: 'NHT' }
  };
  const TEKST = { // sleutel -> maximale lengte
    wederpartij: 200, classificatie_wederpartij: 100, kenmerk_beschikking: 100,
    omschrijving: 750, stand: 750, instantie: 500, korting_toelichting: 255
  };
  const RADIO_VELD = {
    ingeschreven: 'zaakIngeschrevenRechtsgebied', zelfstandig_beroep: 'zaakZelfstandigBeroepofBedrijf',
    cassatie: 'zaakCassatie', eerder_toevoeging: 'zaakRechtsbelangToevoeging', helpdesk_toezegging: 'contactHelpdesk',
    korting: 'zaakVerwijzing', gelijktijdig: 'zaakGelijktijdig', failliet: 'zaakFailliet',
    schuldsanering: 'zaakSchuldsanering', loonbeslag: 'zaakLoonbeslag', bijzondere_regeling: 'zaakRegeling',
    gedetineerd: 'gedetineerd', asielzoeker: 'zaakAsielzoeker', akkoord_verklaring: 'bovenstaandeVerklaring',
    rol: 'zaakRol', financieel_belang: 'zaakFinancieelBelang', soort_rechtsbijstand: 'zaakSoortRechtsbijstand',
    bijlagen: 'aantalBijlagen'
  };
  const LABEL = {
    rechtsgebied: 'Rechtsgebied', rechtsbelang: 'Rechtsbelang / zaakcode', ingeschreven: 'Ingeschreven voor rechtsgebied',
    wederpartij: 'Naam wederpartij', classificatie_wederpartij: 'Classificatie wederpartij',
    zelfstandig_beroep: 'Zelfstandig beroep of bedrijf', datum_beschikking: 'Datum beschikking',
    kenmerk_beschikking: 'Kenmerk beschikking', rol: 'Eisend / verwerend', financieel_belang: 'Financieel belang',
    omschrijving: 'Omschrijving rechtsprobleem', stand: 'Stand van zaken', soort_rechtsbijstand: 'Soort rechtsbijstand',
    instantie: 'Procedure instantie', cassatie: 'Cassatiezaak', eerder_toevoeging: 'Eerder toevoeging verleend',
    helpdesk_toezegging: 'Toezegging helpdesk', korting: 'Korting eigen bijdrage', korting_reden: 'Reden korting',
    korting_toelichting: 'Toelichting korting', gelijktijdig: 'Gelijktijdige aanvragen', failliet: 'Faillissement',
    schuldsanering: 'Schuldsanering', loonbeslag: 'Subsidieregeling bij beslag', bijzondere_regeling: 'Bijzondere regeling',
    gedetineerd: 'Vrijheid ontnomen', asielzoeker: 'Asielzoeker', akkoord_verklaring: 'Akkoord verklaring', bijlagen: 'Bijlage(n)'
  };
  const FASES = Object.keys(KORTING_REDEN);
  const TOEGESTAAN = ['preset', 'fase', 'datum_beschikking'].concat(Object.keys(BASIS), Object.keys(TEKST))
    .filter(function (k, i, a) { return a.indexOf(k) === i; });
  const DIAGNOSE_PANELEN = ['korting', 'pnlClassificatieTegenpartij', 'zaakFinancieelBelangJa', 'zaakCassatieTrue',
    'zaakRechtsbelangToevoegingTrue', 'tegenstrijdigBelang', 'procedureInstantie'];

  /* =====================================================================
   * 3. INVOER LEZEN EN CONTROLEREN (er wordt niets ingevuld bij een fout)
   * ===================================================================== */

  function leesDatum(s) {
    let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s), d, mn, j;
    if (m) { j = +m[1]; mn = +m[2]; d = +m[3]; }
    else if ((m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(s))) { d = +m[1]; mn = +m[2]; j = +m[3]; }
    else return null;
    const dt = new Date(j, mn - 1, d);
    if (dt.getFullYear() !== j || dt.getMonth() !== mn - 1 || dt.getDate() !== d) return null;
    return { tekst: String(d).padStart(2, '0') + '-' + String(mn).padStart(2, '0') + '-' + j, datum: dt };
  }

  // Geeft { ok, waarden, fouten, waarschuwingen }.
  function leesInvoer(ruw, presetKeuze, faseKeuze) {
    const fouten = [], waarschuwingen = [];
    let obj = {};
    let tekst = String(ruw || '').trim();
    const hek = /^```[a-zA-Z]*\s*([\s\S]*?)\s*```$/.exec(tekst); // AI-assistenten zetten er vaak een codeblok omheen
    if (hek) tekst = hek[1].trim();
    if (tekst) {
      try { obj = JSON.parse(tekst); } catch (e) { return { ok: false, fouten: ['De tekst is geen geldige JSON.'], waarschuwingen: [] }; }
      if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, fouten: ['De JSON moet een object zijn: { ... }.'], waarschuwingen: [] };
    }
    Object.keys(obj).forEach(function (k) { if (TOEGESTAAN.indexOf(k) < 0) fouten.push('Onbekend veld: "' + k + '".'); });

    const presetNaam = obj.preset !== undefined ? obj.preset : presetKeuze;
    if (typeof presetNaam !== 'string' || !Object.prototype.hasOwnProperty.call(PRESETS, presetNaam)) {
      fouten.push('Kies een preset. Bekend: ' + Object.keys(PRESETS).join(', ') + '.');
    }
    const fase = obj.fase !== undefined ? obj.fase : (faseKeuze || undefined);
    if (fase !== undefined && FASES.indexOf(fase) < 0) fouten.push('"fase" moet een van deze zijn: ' + FASES.join(', ') + '.');

    const w = {};
    Object.keys(BASIS).forEach(function (k) { if (BASIS[k] !== null) w[k] = BASIS[k]; });
    Object.keys(obj).forEach(function (k) { if (k !== 'preset' && k !== 'fase' && obj[k] !== null) w[k] = obj[k]; });

    JANEE.forEach(function (k) {
      if (w[k] === undefined) return;
      if (w[k] === 'ja') w[k] = true; else if (w[k] === 'nee') w[k] = false;
      if (typeof w[k] !== 'boolean') fouten.push('"' + k + '" moet true/false of "ja"/"nee" zijn.');
    });
    Object.keys(KEUZES).forEach(function (k) {
      if (w[k] === undefined) return;
      if (typeof w[k] !== 'string' || !Object.prototype.hasOwnProperty.call(KEUZES[k], w[k])) {
        fouten.push('"' + k + '" moet een van deze zijn: ' + Object.keys(KEUZES[k]).join(', ') + '.');
      }
    });
    Object.keys(TEKST).forEach(function (k) {
      if (w[k] === undefined) return;
      if (typeof w[k] !== 'string') { fouten.push('"' + k + '" moet tekst zijn.'); return; }
      w[k] = w[k].trim();
      if (!w[k]) { delete w[k]; return; }
      if (w[k].length > TEKST[k]) fouten.push('"' + k + '" is te lang (' + w[k].length + ' tekens, maximaal ' + TEKST[k] + ').');
      if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(w[k])) fouten.push('"' + k + '" bevat ongeldige tekens.');
    });
    if (w.datum_beschikking !== undefined) {
      const d = typeof w.datum_beschikking === 'string' ? leesDatum(w.datum_beschikking.trim()) : null;
      if (!d) fouten.push('"datum_beschikking" is geen geldige datum (gebruik JJJJ-MM-DD of DD-MM-JJJJ).');
      else {
        w.datum_beschikking = d.tekst;
        const nu = new Date();
        if (d.datum > nu) fouten.push('"datum_beschikking" ligt in de toekomst.');
        else if (nu - d.datum > 2 * 365 * 864e5) waarschuwingen.push('De datum van de beschikking is meer dan twee jaar oud. Klopt dat?');
      }
    }
    if (!VERKLARING_AUTOMATISCH) delete w.akkoord_verklaring;
    if (fouten.length) return { ok: false, fouten: fouten, waarschuwingen: waarschuwingen };
    return { ok: true, waarden: w, preset: presetNaam, fase: fase, fouten: [], waarschuwingen: waarschuwingen };
  }

  /* =====================================================================
   * 4. VELDEN INVULLEN
   * ===================================================================== */

  const el = function (id) { return document.getElementById(P + id); };
  const plat = function (s) { return String(s || '').replace(/\s+/g, ' ').trim().toLowerCase(); };
  const uit = function (status, bericht) { return { status: status, bericht: bericht || '' }; };

  function vuur(e, soort) {
    if (soort === 'blur') e.dispatchEvent(new FocusEvent('blur', { bubbles: false }));
    else e.dispatchEvent(new Event(soort, { bubbles: true, cancelable: true }));
  }

  // Wacht tot de pagina klaar is met het verwerken van een wijziging.
  let onderweg = 0, laatsteAntwoord = 0;
  function wacht() {
    return new Promise(function (klaar) {
      const start = Date.now(); let laatste = start;
      const form = document.getElementById('tabbeddata') || document.body;
      const mo = new MutationObserver(function () { laatste = Date.now(); });
      mo.observe(form, { childList: true, subtree: true, attributes: true, characterData: true });
      const iv = setInterval(function () {
        const nu = Date.now();
        const rustig = onderweg === 0 && nu - laatste >= TIJD.rust && nu - laatsteAntwoord >= TIJD.rust && nu - start >= TIJD.min;
        if (rustig || nu - start >= TIJD.max) { clearInterval(iv); mo.disconnect(); klaar(rustig); }
      }, 50);
    });
  }
  // Telt de verzoeken die de pagina zelf verstuurt; verandert er niets aan.
  function volgVerzoeken() {
    const X = window.XMLHttpRequest;
    if (!X || !X.prototype || typeof X.prototype.send !== 'function') return function () {};
    const origineel = X.prototype.send;
    X.prototype.send = function () {
      onderweg++;
      this.addEventListener('loadend', function () { onderweg = Math.max(0, onderweg - 1); laatsteAntwoord = Date.now(); }, { once: true });
      return origineel.apply(this, arguments);
    };
    return function () { X.prototype.send = origineel; onderweg = 0; };
  }

  class NietKlaar extends Error {}
  async function rust() { if (!(await wacht())) throw new NietKlaar(); }

  function foutmelding(id) {
    const s = document.getElementById(id + 'Error');
    const t = s ? s.textContent.replace(/\s+/g, ' ').trim() : '';
    return t;
  }

  async function zetTekst(id, waarde, gebeurtenissen) {
    let e = el(id);
    if (!e) return uit('zelf', 'Veld niet gevonden op de pagina.');
    if (e.disabled) return uit('zelf', 'Veld is (nog) niet invulbaar.');
    if (e.value === waarde) return uit('ok', 'Stond al goed.');
    if (e.value && !OVERSCHRIJVEN) return uit('zelf', 'Had al een andere waarde; niet overschreven.');
    e.value = waarde;
    (gebeurtenissen || ['input', 'change']).forEach(function (g) { vuur(e, g); });
    await rust();
    e = el(id);
    if (!e || e.value !== waarde) return uit('fout', 'De pagina heeft de waarde niet overgenomen.');
    const f = foutmelding(id);
    return f ? uit('fout', 'Melding van MijnRvR: ' + f) : uit('ok');
  }

  async function zetRadio(naam, waarde) {
    const groep = function () { return Array.prototype.slice.call(document.getElementsByName(P + naam)).filter(function (r) { return r.type === 'radio'; }); };
    let g = groep();
    if (!g.length) return uit('zelf', 'Keuze niet gevonden op de pagina.');
    const doel = g.filter(function (r) { return r.value === waarde; })[0];
    if (!doel) return uit('zelf', 'Deze keuzemogelijkheid bestaat niet op de pagina.');
    if (doel.disabled) return uit('zelf', 'Keuze is (nog) niet beschikbaar.');
    if (doel.checked) return uit('ok', 'Stond al goed.');
    if (g.some(function (r) { return r.checked; }) && !OVERSCHRIJVEN) return uit('zelf', 'Er was al iets anders gekozen; niet overschreven.');
    doel.click();
    await rust();
    g = groep();
    const nu = g.filter(function (r) { return r.checked; })[0];
    if (!nu || nu.value !== waarde) return uit('fout', 'De pagina heeft de keuze niet overgenomen.');
    const f = foutmelding(naam);
    return f ? uit('fout', 'Melding van MijnRvR: ' + f) : uit('ok');
  }

  async function zetLijstOpWaarde(id, waarde) {
    let e = el(id);
    if (!e) return uit('zelf', 'Keuzelijst niet gevonden.');
    if (e.disabled) return uit('zelf', 'Keuzelijst is (nog) niet beschikbaar.');
    if (e.value === waarde) return uit('ok', 'Stond al goed.');
    if (e.value && !OVERSCHRIJVEN) return uit('zelf', 'Er was al iets anders gekozen; niet overschreven.');
    const opt = Array.prototype.filter.call(e.options, function (o) { return o.value === waarde; })[0];
    if (!opt) return uit('zelf', 'De keuze "' + waarde + '" staat niet in de lijst.');
    e.value = waarde;
    vuur(e, 'change');
    await rust();
    e = el(id);
    if (!e || e.value !== waarde) return uit('fout', 'De pagina heeft de keuze niet overgenomen.');
    return uit('ok');
  }

  // Alle keuzes (lijstopties en keuzerondjes) binnen een element, met hun zichtbare tekst.
  function keuzesIn(bak) {
    const lijst = [];
    if (!bak) return lijst;
    const selects = bak.tagName === 'SELECT' ? [bak] : Array.prototype.slice.call(bak.querySelectorAll('select'));
    selects.forEach(function (s) {
      Array.prototype.forEach.call(s.options, function (o) {
        if (o.value !== '') lijst.push({ soort: 'optie', select: s, optie: o, tekst: o.textContent.replace(/\s+/g, ' ').trim() });
      });
    });
    if (bak.tagName !== 'SELECT') {
      Array.prototype.forEach.call(bak.querySelectorAll('input[type="radio"]'), function (r) {
        const lab = r.id ? bak.querySelector('label[for="' + r.id.replace(/"/g, '\\"') + '"]') : null;
        const t = lab ? lab.textContent : (r.parentElement ? r.parentElement.textContent : '');
        lijst.push({ soort: 'radio', radio: r, tekst: t.replace(/\s+/g, ' ').trim() });
      });
    }
    return lijst;
  }

  // Kiest binnen een element de ene keuze waarvan de tekst een zoekterm bevat.
  async function kiesOpTekst(vindBak, zoektermen) {
    const bak = vindBak();
    const alle = keuzesIn(bak);
    if (!alle.length) return uit('zelf', 'Hier verscheen geen keuzelijst; kies zelf.');
    let gekozen = null;
    for (let i = 0; i < zoektermen.length && !gekozen; i++) {
      const z = plat(zoektermen[i]);
      const raak = alle.filter(function (k) { return plat(k.tekst).indexOf(z) >= 0; });
      if (raak.length === 1) gekozen = raak[0];
    }
    if (!gekozen) {
      return uit('zelf', 'Geen eenduidige keuze gevonden. Mogelijkheden: ' +
        alle.slice(0, 15).map(function (k) { return k.tekst; }).join(' | ') + (alle.length > 15 ? ' | ...' : ''));
    }
    const tekst = gekozen.tekst;
    if (gekozen.soort === 'optie') {
      const s = gekozen.select;
      if (s.disabled) return uit('zelf', 'Keuzelijst is (nog) niet beschikbaar.');
      if (s.value === gekozen.optie.value) return uit('ok', 'Stond al goed: ' + tekst);
      if (s.value && !OVERSCHRIJVEN) return uit('zelf', 'Er was al iets anders gekozen; niet overschreven.');
      s.value = gekozen.optie.value;
      vuur(s, 'change');
    } else {
      if (gekozen.radio.checked) return uit('ok', 'Stond al goed: ' + tekst);
      gekozen.radio.click();
    }
    await rust();
    const na = keuzesIn(vindBak()).filter(function (k) { return k.tekst === tekst; })[0];
    const staat = na && (na.soort === 'optie' ? na.select.value === na.optie.value : na.radio.checked);
    return staat ? uit('ok', 'Gekozen: ' + tekst) : uit('fout', 'De pagina heeft de keuze "' + tekst + '" niet overgenomen.');
  }

  async function zetTekstIn(vindBak, waarde) {
    const vind = function () {
      const bak = vindBak();
      return bak ? Array.prototype.filter.call(bak.querySelectorAll('input[type="text"], textarea'), function (v) { return !v.disabled; }) : [];
    };
    let velden = vind();
    if (velden.length !== 1) return uit('zelf', velden.length ? 'Meer dan een tekstveld gevonden; vul zelf in.' : 'Geen tekstveld gevonden; vul zelf in.');
    const v = velden[0];
    if (v.value === waarde) return uit('ok', 'Stond al goed.');
    if (v.value && !OVERSCHRIJVEN) return uit('zelf', 'Had al een andere waarde; niet overschreven.');
    v.value = waarde;
    vuur(v, 'input'); vuur(v, 'change');
    await rust();
    velden = vind();
    return velden.length === 1 && velden[0].value === waarde ? uit('ok') : uit('fout', 'De pagina heeft de tekst niet overgenomen.');
  }

  /* =====================================================================
   * 5. DE VOLGORDE VAN INVULLEN
   * ===================================================================== */

  function maakStappen(invoer) {
    const w = invoer.waarden, preset = PRESETS[invoer.preset], code = invoer.preset, stappen = [];
    const stap = function (sleutel, doe, markeer) { stappen.push({ sleutel: sleutel, doe: doe, markeer: markeer }); };
    const janee = function (k) {
      if (w[k] !== undefined) stap(k, function () { return zetRadio(RADIO_VELD[k], String(w[k])); }, { naam: RADIO_VELD[k] });
    };
    const keuze = function (k) {
      if (w[k] !== undefined) stap(k, function () { return zetRadio(RADIO_VELD[k], KEUZES[k][w[k]]); }, { naam: RADIO_VELD[k] });
    };
    const tekst = function (k, id, g) {
      if (w[k] !== undefined) stap(k, function () { return zetTekst(id, w[k], g); }, { id: id });
    };

    // Tabblad Zaak
    stap('rechtsgebied', function () { return zetLijstOpWaarde('zaakGebied', preset.rechtsgebied); }, { id: 'zaakGebied' });
    stap('rechtsbelang', async function () {
      const r = await kiesOpTekst(function () { return el('zaakBelang'); }, preset.rechtsbelang);
      if (r.status !== 'ok') return r;
      const c = el('zaakCategorie'), getoond = c ? c.value.trim().toUpperCase() : '';
      if (getoond && getoond !== code) return uit('fout', 'Het formulier toont zaakcode ' + getoond + ', verwacht was ' + code + '. Corrigeer het rechtsbelang.');
      return uit(getoond ? 'ok' : 'check', r.bericht + (getoond ? ' (zaakcode ' + getoond + ')' : ' - controleer zelf de zaakcode'));
    }, { id: 'zaakBelang' });
    janee('ingeschreven');
    tekst('wederpartij', 'zaakNaamTegenPartij');
    if (w.classificatie_wederpartij !== undefined) {
      stap('classificatie_wederpartij', function () {
        return kiesOpTekst(function () { return el('pnlClassificatieTegenpartij'); }, [w.classificatie_wederpartij]);
      }, { id: 'pnlClassificatieTegenpartij' });
    }
    janee('zelfstandig_beroep');
    tekst('datum_beschikking', 'zaakDatumBeschikkingInputDate', ['input', 'change', 'blur']);
    tekst('kenmerk_beschikking', 'zaakNummerBeschikking');
    keuze('rol');
    keuze('financieel_belang');
    tekst('omschrijving', 'zaakOmschrijving');
    tekst('stand', 'zaakStandVanZakenGeschilTxt');
    keuze('soort_rechtsbijstand');
    tekst('instantie', 'zaakProcedureInstantie');
    janee('cassatie');
    janee('eerder_toevoeging');
    janee('helpdesk_toezegging');

    // Tabblad Bijzonderheden
    janee('korting');
    if (w.korting === true) {
      const reden = invoer.fase ? KORTING_REDEN[invoer.fase] : null;
      const bak = function () { return el('korting'); };
      if (!reden) {
        stap('korting_reden', async function () { return uit('zelf', 'Geen reden ingesteld voor deze fase; kies zelf de reden voor de korting.'); }, { id: 'korting' });
      } else {
        stap('korting_reden', function () { return kiesOpTekst(bak, reden.zoek); }, { id: 'korting' });
        if (reden.toelichting && w.korting_toelichting !== undefined) {
          stap('korting_toelichting', function () { return zetTekstIn(bak, w.korting_toelichting); }, { id: 'korting' });
        } else if (reden.toelichting) {
          stap('korting_toelichting', async function () { return uit('zelf', 'Vul zelf de toelichting bij de reden voor de korting in.'); }, { id: 'korting' });
        }
      }
    }
    ['gelijktijdig', 'failliet', 'schuldsanering', 'loonbeslag', 'bijzondere_regeling', 'gedetineerd', 'asielzoeker'].forEach(janee);

    // Tabblad Verklaring / Bijlage(n)
    janee('akkoord_verklaring');
    keuze('bijlagen');
    return stappen;
  }

  let bezig = false;
  async function vulIn(invoer, voortgang) {
    const res = [];
    if (bezig) return { afgebroken: 'Het invullen loopt al.', resultaten: res };
    if (!document.getElementById('tabbeddata')) return { afgebroken: 'Het aanvraagformulier staat niet op deze pagina.', resultaten: res };
    const type = el('aanvraagFormuliertype');
    if (!type || type.value !== FORMULIERTYPE) {
      return { afgebroken: 'Deze invulhulp werkt alleen voor formuliertype Civiel / Bestuur. Er is niets ingevuld.', resultaten: res };
    }
    bezig = true;
    const stappen = maakStappen(invoer);
    const herstel = volgVerzoeken();
    let afgebroken = null;
    try {
      for (let i = 0; i < stappen.length; i++) {
        if (voortgang) voortgang(i + 1, stappen.length, LABEL[stappen[i].sleutel]);
        let r;
        try { r = await stappen[i].doe(); }
        catch (e) {
          if (e instanceof NietKlaar) { afgebroken = 'MijnRvR reageerde niet op tijd bij "' + LABEL[stappen[i].sleutel] + '". Gestopt; de rest is niet ingevuld.'; r = uit('fout', 'Geen reactie van de pagina.'); }
          else { r = uit('fout', 'Onverwachte fout in het script.'); }
        }
        res.push({ sleutel: stappen[i].sleutel, label: LABEL[stappen[i].sleutel], status: r.status, bericht: r.bericht, markeer: stappen[i].markeer });
        if (afgebroken) break;
      }
    } finally { herstel(); bezig = false; }
    kleur(res);
    return { afgebroken: afgebroken, resultaten: res };
  }

  /* =====================================================================
   * 6. DIAGNOSE - alleen structuur en keuzeteksten, nooit ingevulde waarden
   * ===================================================================== */

  function diagnose() {
    const beschrijf = function (bak) {
      if (!bak) return null;
      const out = [];
      const bron = /^(SELECT|INPUT|TEXTAREA)$/.test(bak.tagName) ? [bak] : bak.querySelectorAll('select, input, textarea');
      Array.prototype.forEach.call(bron, function (c) {
        if (c.type === 'hidden') return;
        const item = { tag: c.tagName.toLowerCase(), type: c.type || '', id: c.id || '', name: c.name || '', uitgeschakeld: !!c.disabled };
        if (c.tagName === 'SELECT') item.opties = Array.prototype.map.call(c.options, function (o) { return o.textContent.replace(/\s+/g, ' ').trim(); });
        if (c.type === 'radio' || c.type === 'checkbox') {
          const lab = c.id ? document.querySelector('label[for="' + c.id.replace(/"/g, '\\"') + '"]') : null;
          item.keuzewaarde = c.value; item.label = lab ? lab.textContent.replace(/\s+/g, ' ').trim() : '';
        }
        out.push(item);
      });
      return out;
    };
    const form = document.getElementById('tabbeddata');
    const type = el('aanvraagFormuliertype'), gebied = el('zaakGebied');
    const d = {
      script: '0.1.0',
      formuliertype: type ? type.value : null,
      rechtsgebied_gekozen: gebied ? gebied.value : null,
      zaakBelang: beschrijf(el('zaakBelang')),
      panelen: {},
      alle_veld_ids: form ? Array.prototype.map.call(form.querySelectorAll('select, input:not([type="hidden"]), textarea'), function (c) { return c.id || c.name; }) : []
    };
    DIAGNOSE_PANELEN.forEach(function (p) { d.panelen[p] = beschrijf(el(p)); });
    return JSON.stringify(d, null, 2);
  }

  /* =====================================================================
   * 7. SCHERM
   * ===================================================================== */

  const KLEUR = { ok: '#2e7d32', check: '#ef6c00', zelf: '#ef6c00', fout: '#c62828' };
  const WOORD = { ok: 'Ingevuld', check: 'Controleer', zelf: 'Zelf invullen', fout: 'Fout' };

  function kleur(resultaten) {
    resultaten.forEach(function (r) {
      const m = r.markeer; if (!m) return;
      let doelen = [];
      if (m.id) { const e = el(m.id); if (e) doelen = [e]; }
      if (m.naam) {
        const rs = document.getElementsByName(P + m.naam);
        if (rs.length) doelen = [rs[0].closest('table') || rs[0].parentElement || rs[0]];
      }
      doelen.forEach(function (e) { e.style.outline = '2px solid ' + KLEUR[r.status]; e.style.outlineOffset = '2px'; });
    });
  }

  function maak(tag, stijl, tekst) {
    const e = document.createElement(tag);
    if (stijl) e.style.cssText = stijl;
    if (tekst !== undefined) e.textContent = tekst;
    return e;
  }

  function bouwScherm() {
    if (document.getElementById('rvr-invulhulp')) return;
    const knopStijl = 'font:13px Arial,sans-serif;padding:6px 10px;margin:4px 6px 0 0;cursor:pointer;border:1px solid #00488e;border-radius:3px;background:#fff;color:#00488e;';
    const wortel = maak('div', 'position:fixed;right:12px;bottom:12px;z-index:99999;font:13px Arial,sans-serif;color:#222;');
    wortel.id = 'rvr-invulhulp';
    const open = maak('button', knopStijl + 'background:#00488e;color:#fff;margin:0;', 'Invulhulp');
    open.type = 'button';
    const paneel = maak('div', 'display:none;width:380px;max-height:80vh;overflow:auto;background:#fff;border:1px solid #00488e;border-radius:4px;padding:10px;box-shadow:0 2px 10px rgba(0,0,0,.3);');

    paneel.appendChild(maak('div', 'font-weight:bold;margin-bottom:6px;', 'Invulhulp toevoeging (Civiel / Bestuur)'));
    const rij = maak('div', 'margin-bottom:6px;');
    const preset = maak('select', 'font:13px Arial,sans-serif;max-width:230px;margin-right:6px;');
    preset.appendChild(new Option('Preset uit JSON', ''));
    Object.keys(PRESETS).forEach(function (k) { preset.appendChild(new Option(PRESETS[k].titel, k)); });
    const fase = maak('select', 'font:13px Arial,sans-serif;');
    fase.appendChild(new Option('Fase uit JSON', ''));
    FASES.forEach(function (f) { fase.appendChild(new Option(f.replace('_', ' '), f)); });
    rij.appendChild(preset); rij.appendChild(fase);
    paneel.appendChild(rij);

    const invoer = maak('textarea', 'width:100%;height:120px;box-sizing:border-box;font:12px Consolas,monospace;');
    invoer.placeholder = '{\n  "preset": "D010",\n  "fase": "bezwaar",\n  "datum_beschikking": "2026-11-03",\n  "kenmerk_beschikking": "VOORBEELD-123",\n  "omschrijving": "bzw weigering ww",\n  "stand": "bzw uwv"\n}';
    invoer.spellcheck = false;
    paneel.appendChild(invoer);

    const start = maak('button', knopStijl + 'background:#00488e;color:#fff;', 'Invullen'); start.type = 'button';
    const diag = maak('button', knopStijl, 'Diagnose kopieren'); diag.type = 'button';
    const dicht = maak('button', knopStijl, 'Sluiten'); dicht.type = 'button';
    paneel.appendChild(start); paneel.appendChild(diag); paneel.appendChild(dicht);

    const status = maak('div', 'margin-top:8px;');
    paneel.appendChild(status);
    paneel.appendChild(maak('div', 'margin-top:8px;color:#555;font-size:11px;', 'De invulhulp verstuurt niets. Controleer elk gemarkeerd veld en klik zelf op Versturen.'));

    const meld = function (regels) {
      while (status.firstChild) status.removeChild(status.firstChild);
      regels.forEach(function (r) {
        const d = maak('div', 'margin:2px 0;' + (r.kleur ? 'color:' + r.kleur + ';' : '') + (r.vet ? 'font-weight:bold;' : ''), r.tekst);
        status.appendChild(d);
      });
    };

    open.addEventListener('click', function () { paneel.style.display = 'block'; open.style.display = 'none'; });
    dicht.addEventListener('click', function () { paneel.style.display = 'none'; open.style.display = ''; });

    start.addEventListener('click', async function () {
      const gelezen = leesInvoer(invoer.value, preset.value || undefined, fase.value || undefined);
      if (!gelezen.ok) {
        meld([{ tekst: 'Niets ingevuld:', vet: true, kleur: KLEUR.fout }].concat(gelezen.fouten.map(function (f) { return { tekst: f, kleur: KLEUR.fout }; })));
        return;
      }
      start.disabled = true;
      const uitkomst = await vulIn(gelezen, function (i, n, wat) { meld([{ tekst: 'Bezig: ' + i + ' van ' + n + ' - ' + wat }]); });
      start.disabled = false;
      const regels = [];
      if (uitkomst.afgebroken) regels.push({ tekst: uitkomst.afgebroken, vet: true, kleur: KLEUR.fout });
      const adv = el('rechtsbijstandverlener');
      if (adv && adv.selectedIndex >= 0) regels.push({ tekst: 'Aanvraag op naam van: ' + adv.options[adv.selectedIndex].textContent.trim() + ' - controleer.', vet: true });
      gelezen.waarschuwingen.forEach(function (x) { regels.push({ tekst: x, kleur: KLEUR.check }); });
      const tel = { ok: 0, check: 0, zelf: 0, fout: 0 };
      uitkomst.resultaten.forEach(function (r) { tel[r.status]++; });
      regels.push({ tekst: tel.ok + ' ingevuld, ' + (tel.zelf + tel.check) + ' zelf nakijken of invullen, ' + tel.fout + ' fout.', vet: true });
      uitkomst.resultaten.forEach(function (r) {
        if (r.status !== 'ok') regels.push({ tekst: WOORD[r.status] + ' - ' + r.label + (r.bericht ? ': ' + r.bericht : ''), kleur: KLEUR[r.status] });
      });
      if (!VERKLARING_AUTOMATISCH) regels.push({ tekst: 'De verklaring op het laatste tabblad zet u zelf.' });
      meld(regels);
    });

    diag.addEventListener('click', async function () {
      const tekst = diagnose();
      let gelukt = false;
      try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(tekst); gelukt = true; } } catch (e) { gelukt = false; }
      if (gelukt) meld([{ tekst: 'Diagnose staat op het klembord (alleen veldnamen en keuzeteksten, geen ingevulde waarden).' }]);
      else { invoer.value = tekst; invoer.select(); meld([{ tekst: 'Kopieer de tekst hierboven (alleen veldnamen en keuzeteksten, geen ingevulde waarden).' }]); }
    });

    wortel.appendChild(open); wortel.appendChild(paneel);
    document.body.appendChild(wortel);
  }

  // Alleen voor de geautomatiseerde test; op de echte pagina bestaat dit object niet.
  if (typeof window.__RVR_INVULHULP_TEST__ === 'object' && window.__RVR_INVULHULP_TEST__) {
    Object.assign(window.__RVR_INVULHULP_TEST__, { leesInvoer: leesInvoer, vulIn: vulIn, diagnose: diagnose, TIJD: TIJD, PRESETS: PRESETS, BASIS: BASIS, KORTING_REDEN: KORTING_REDEN });
  }

  if (document.getElementById('tabbeddata')) bouwScherm();
})();
