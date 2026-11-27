// Test van de invulhulp tegen een schone kopie van de formulierstructuur.
// De "server" hieronder is een nabootsing: hij doet wat RichFaces doet (veld opnieuw
// opbouwen, afhankelijke lijsten vullen) maar maakt geen enkele netwerkverbinding.
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const SCRIPT = fs.readFileSync(path.join(__dirname, '..', 'mijnrvr-invulhulp.user.js'), 'utf8');
const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixture.html'), 'utf8');

const BELANG = { // nagebootste inhoud van de tweede keuzelijst
  'Sociale verz.': [['D010', 'Werkloosheidswet'], ['D020', 'Arbeidsongeschiktheid (w.o. WIA / WAO)'], ['D071', 'Algemene kinderbijslagwet'], ['D070', 'Sociale verzekeringen - overige zaken']],
  'Sociale voorz.': [['C010', 'Wet werk en bijstand (Participatiewet)'], ['C012', 'Verhaal bijstand'], ['C030', 'Sociale voorzieningen - overige zaken']],
  'Bestuursrecht': [['B010', 'Bestuursrecht'], ['B060', 'Klachten overheidshandelen']],
  'Wonen': [['W010', 'Overige geschillen woonrecht']]
};

function maakPagina(opties) {
  opties = Object.assign({ codeInTekst: true, verkeerdeCode: false, stil: false, formuliertype: 'CIV', datumFout: false, kaal: false }, opties);
  const dom = new JSDOM(FIXTURE, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://www.mijnrvr.nl/aanvraagToevoegen.seam?conversationId=1' });
  const w = dom.window, d = w.document;
  const log = { submits: [], verstuurd: 0, xhr: 0 };
  const $ = (id) => d.getElementById('tabbeddata:' + id);

  // formuliertype instellen
  $('aanvraagFormuliertype').value = opties.formuliertype;
  ['opslaan', 'versturen'].forEach((k) => $(k).addEventListener('click', (e) => { log.verstuurd++; e.preventDefault(); }));
  d.getElementById('tabbeddata').addEventListener('submit', (e) => { log.verstuurd++; e.preventDefault(); });

  class NepXHR extends w.EventTarget {
    send() { log.xhr++; if (opties.stil) return; setTimeout(() => { if (this.klaar) this.klaar(); this.dispatchEvent(new w.Event('loadend')); }, 40 + Math.floor(Math.random() * 80)); }
  }
  w.XMLHttpRequest = NepXHR;

  const vervang = (el) => { // zoals reRender: het element wordt door een nieuw exemplaar vervangen
    const kopie = el.cloneNode(true);
    if (el.tagName === 'SELECT') kopie.value = el.value;
    if (el.type === 'radio') kopie.checked = el.checked;
    if (el.tagName === 'TEXTAREA' || el.type === 'text') kopie.value = el.value;
    el.replaceWith(kopie);
    return kopie;
  };
  const handler = ' onchange="A4J.AJAX.Submit(\'tabbeddata\',event,{control:this})"';

  w.A4J = { AJAX: { Submit(form, event, o) {
    const el = o.control, id = el.id.replace('tabbeddata:', ''), naam = (el.name || '').replace('tabbeddata:', '');
    log.submits.push({ id, naam, type: event.type, waarde: el.type === 'radio' ? (el.checked ? el.value : null) : el.value });
    const x = new w.XMLHttpRequest();
    x.klaar = () => {
      if (naam === 'zaakGebied') {
        const b = $('zaakBelang');
        const rijen = BELANG[el.value] || [];
        b.innerHTML = '<option value="">Selecteer rechtsbelang</option>' + rijen.map(([c, t]) => `<option value="${opties.codeInTekst ? c + ' - ' + t : t}">${opties.codeInTekst ? c + ' - ' + t : t}</option>`).join('');
        b.disabled = false; $('zaakCategorie').value = '';
        vervang(b);
      } else if (naam === 'zaakBelang') {
        let code = '';
        Object.values(BELANG).forEach((r) => r.forEach(([c, t]) => { if (el.value === t || el.value === c + ' - ' + t) code = c; }));
        $('zaakCategorie').value = opties.verkeerdeCode ? 'D071' : code;
        $('pnlClassificatieTegenpartij').innerHTML = `<select id="tabbeddata:zaakClassTegenPartij" name="tabbeddata:zaakClassTegenPartij"${handler}><option value="">Maak een keuze</option><option value="OVH">Overheidsinstantie</option><option value="BDR">Bedrijf</option><option value="PRT">Particulier</option></select>`;
        vervang(el);
      } else if (naam === 'zaakVerwijzing') {
        $('korting').innerHTML = el.value === 'true' && el.checked
          ? `<select id="tabbeddata:zaakKortingReden" name="tabbeddata:zaakKortingReden"${handler}><option value="">Maak een keuze</option><option value="JL">Verwijzing door het Juridisch Loket</option><option value="HB">(Hoger) beroep of cassatie in een civiel- of bestuursrechtelijke zaak</option><option value="AR">Andere reden</option></select>` : '';
      } else if (naam === 'zaakKortingReden') {
        const k = $('korting');
        const oud = d.getElementById('tabbeddata:zaakKortingToelichting'); if (oud) oud.remove();
        if (el.value === 'AR') k.insertAdjacentHTML('beforeend', `<textarea id="tabbeddata:zaakKortingToelichting" name="tabbeddata:zaakKortingToelichting"${handler}></textarea>`);
        vervang(el);
      } else if (naam === 'zaakDatumBeschikkingInputDate') {
        const goed = /^\d{2}-\d{2}-\d{4}$/.test(el.value) && !opties.datumFout;
        d.getElementById('zaakDatumBeschikkingInputDateError').textContent = goed ? '' : 'Datum beschikking is ongeldig.';
      } else if (el.type !== 'radio') {
        vervang(el);
      }
    };
    x.send();
  } } };

  w.__RVR_INVULHULP_TEST__ = {};
  w.eval(SCRIPT);
  const api = w.__RVR_INVULHULP_TEST__;
  api.TIJD.min = 60; api.TIJD.rust = 180; api.TIJD.max = opties.stil ? 700 : 4000;
  // Het gepubliceerde script heeft lege standaardwaarden. De tests gebruiken een ingevuld voorbeeld.
  if (!opties.kaal) {
    Object.assign(api.BASIS, { korting: true, korting_toelichting: 'altijd korting', gelijktijdig: false, failliet: false,
      schuldsanering: false, loonbeslag: false, bijzondere_regeling: false, gedetineerd: false, asielzoeker: false, bijlagen: 'high_trust' });
    Object.assign(api.KORTING_REDEN, { advies: { zoek: ['andere reden'], toelichting: true }, bezwaar: { zoek: ['andere reden'], toelichting: true } });
  }
  return { w, d, $, log, api };
}

const radio = (p, naam) => { const r = [...p.d.getElementsByName('tabbeddata:' + naam)].find((x) => x.checked); return r ? r.value : null; };
let geslaagd = 0, mislukt = 0;
function check(naam, voorwaarde, extra) { if (voorwaarde) geslaagd++; else { mislukt++; console.log('  MISLUKT: ' + naam + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const status = (u, s) => (u.resultaten.find((r) => r.sleutel === s) || {}).status;

const VOL = { preset: 'D010', fase: 'bezwaar', datum_beschikking: '2026-11-03', kenmerk_beschikking: 'VOORBEELD-123', wederpartij: 'UWV',
  classificatie_wederpartij: 'overheid', ingeschreven: true, zelfstandig_beroep: false, rol: 'eisend', financieel_belang: 'onbekend',
  omschrijving: 'bzw weigering ww', stand: 'bzw uwv', soort_rechtsbijstand: 'procedure', instantie: 'UWV', cassatie: false,
  eerder_toevoeging: false, helpdesk_toezegging: false };

(async () => {
  console.log('1. Volledige invoer, keuzelijst met zaakcode in de tekst');
  {
    const p = maakPagina();
    const g = p.api.leesInvoer(JSON.stringify(VOL));
    check('invoer geldig', g.ok, g.fouten);
    const u = await p.api.vulIn(g);
    check('niet afgebroken', !u.afgebroken, u.afgebroken);
    check('alles ok', u.resultaten.every((r) => r.status === 'ok'), u.resultaten.filter((r) => r.status !== 'ok'));
    check('rechtsgebied', p.$('zaakGebied').value === 'Sociale verz.');
    check('rechtsbelang', p.$('zaakBelang').value === 'D010 - Werkloosheidswet', p.$('zaakBelang').value);
    check('zaakcode getoond', p.$('zaakCategorie').value === 'D010');
    check('wederpartij', p.$('zaakNaamTegenPartij').value === 'UWV');
    check('classificatie', p.$('zaakClassTegenPartij').value === 'OVH');
    check('datum omgezet', p.$('zaakDatumBeschikkingInputDate').value === '03-11-2026', p.$('zaakDatumBeschikkingInputDate').value);
    check('datum via blur verstuurd', p.log.submits.some((s) => s.naam === 'zaakDatumBeschikkingInputDate' && s.type === 'blur'));
    check('kenmerk', p.$('zaakNummerBeschikking').value === 'VOORBEELD-123');
    check('rol', radio(p, 'zaakRol') === 'EISEND');
    check('financieel belang', radio(p, 'zaakFinancieelBelang') === 'NVT');
    check('omschrijving', p.$('zaakOmschrijving').value === 'bzw weigering ww');
    check('stand', p.$('zaakStandVanZakenGeschilTxt').value === 'bzw uwv');
    check('soort', radio(p, 'zaakSoortRechtsbijstand') === 'PROCEDURE');
    check('korting ja', radio(p, 'zaakVerwijzing') === 'true');
    check('korting reden', p.$('zaakKortingReden').value === 'AR');
    check('korting toelichting', p.$('zaakKortingToelichting').value === 'altijd korting');
    ['zaakGelijktijdig', 'zaakFailliet', 'zaakSchuldsanering', 'zaakLoonbeslag', 'zaakRegeling', 'gedetineerd', 'zaakAsielzoeker'].forEach((n) => check(n + ' nee', radio(p, n) === 'false'));
    check('bijlagen high trust', radio(p, 'aantalBijlagen') === 'NHT');
    check('verklaring NIET gezet', radio(p, 'bovenstaandeVerklaring') === null);
    check('niet verstuurd of opgeslagen', p.log.verstuurd === 0);
    const taboe = /^(aanvrager|alleenstaand|kinderen|adres|post|gba|rechtsbijstandverlener|aanvraagFormuliertype|bovenstaandeVerklaring|toelichtingBijlage)/;
    check('tabbladen Client/Leefsituatie/Adres onaangeroerd', !p.log.submits.some((s) => taboe.test(s.naam)), p.log.submits.filter((s) => taboe.test(s.naam)));
    const namen = p.log.submits.map((s) => s.naam);
    check('elk veld precies een keer verstuurd', new Set(namen).size === namen.length, namen);
    check('XHR-teller hersteld', p.w.XMLHttpRequest.prototype.send.toString().indexOf('onderweg') < 0);
    check('knop staat op de pagina', !!p.d.getElementById('rvr-invulhulp'));
  }

  console.log('2. Keuzelijst zonder zaakcode in de tekst (koppeling via titel + controle zaakcode)');
  for (const code of ['C010', 'C030', 'D010', 'D020', 'D070', 'B010', 'W010']) {
    const p = maakPagina({ codeInTekst: false });
    const u = await p.api.vulIn(p.api.leesInvoer(JSON.stringify({ preset: code, fase: 'bezwaar' })));
    check(code + ' rechtsbelang ok en code klopt', status(u, 'rechtsbelang') === 'ok' && p.$('zaakCategorie').value === code, [status(u, 'rechtsbelang'), p.$('zaakCategorie').value, u.resultaten.find((r) => r.sleutel === 'rechtsbelang')]);
  }

  console.log('3. Formulier toont een andere zaakcode dan verwacht');
  {
    const p = maakPagina({ verkeerdeCode: true });
    const u = await p.api.vulIn(p.api.leesInvoer('{"preset":"D010","fase":"bezwaar"}'));
    const r = u.resultaten.find((x) => x.sleutel === 'rechtsbelang');
    check('gemeld als fout', r.status === 'fout' && /D071/.test(r.bericht), r);
  }

  console.log('4. Veld had al een andere waarde');
  {
    const p = maakPagina();
    p.$('zaakNummerBeschikking').value = 'AL-INGEVULD';
    p.d.getElementById('tabbeddata:zaakRol:1').checked = true;
    const u = await p.api.vulIn(p.api.leesInvoer(JSON.stringify(VOL)));
    check('kenmerk niet overschreven', p.$('zaakNummerBeschikking').value === 'AL-INGEVULD' && status(u, 'kenmerk_beschikking') === 'zelf');
    check('rol niet overschreven', radio(p, 'zaakRol') === 'VERWEREND' && status(u, 'rol') === 'zelf');
  }

  console.log('5. Ongeldige invoer: er mag niets gebeuren');
  {
    const p = maakPagina();
    const lang = 'x'.repeat(751);
    const gevallen = {
      'geen JSON': 'dit is geen json',
      'onbekend veld': '{"preset":"D010","bsn":"123"}',
      'onbekende preset': '{"preset":"X999"}',
      'geen preset': '{"omschrijving":"test"}',
      'te lange tekst': JSON.stringify({ preset: 'D010', omschrijving: lang }),
      'ongeldige datum': '{"preset":"D010","datum_beschikking":"2026-02-30"}',
      'datum in toekomst': '{"preset":"D010","datum_beschikking":"2099-01-01"}',
      'verkeerd type': '{"preset":"D010","korting":"misschien"}',
      'verkeerde keuze': '{"preset":"D010","rol":"gedaagde"}',
      'verkeerde fase': '{"preset":"D010","fase":"zienswijze"}',
      'lijst ipv object': '[1,2]',
      'prototype-truc': '{"preset":"__proto__"}'
    };
    for (const [naam, tekst] of Object.entries(gevallen)) check(naam + ' geweigerd', p.api.leesInvoer(tekst).ok === false, p.api.leesInvoer(tekst));
    check('geen enkel veld verstuurd', p.log.submits.length === 0);
    const g = p.api.leesInvoer('```json\n{"preset":"D010","datum_beschikking":"3-11-2026","korting":"nee"}\n```');
    check('codeblok van een AI-assistent wordt gelezen', g.ok && g.waarden.datum_beschikking === '03-11-2026' && g.waarden.korting === false, g);
    check('preset uit keuzelijst als JSON leeg is', p.api.leesInvoer('', 'B010', 'beroep').ok);
    check('verklaring nooit in waarden', !('akkoord_verklaring' in p.api.leesInvoer('{"preset":"D010","akkoord_verklaring":true}').waarden));
  }

  console.log('6. Ander formuliertype');
  {
    const p = maakPagina({ formuliertype: 'VRR' });
    const u = await p.api.vulIn(p.api.leesInvoer(JSON.stringify(VOL)));
    check('afgebroken zonder iets in te vullen', !!u.afgebroken && p.log.submits.length === 0, u.afgebroken);
  }

  console.log('7. Fase beroep: andere kortingsreden, geen toelichting');
  {
    const p = maakPagina();
    const u = await p.api.vulIn(p.api.leesInvoer('{"preset":"D020","fase":"beroep"}'));
    check('reden beroep of cassatie', p.$('zaakKortingReden').value === 'HB', p.$('zaakKortingReden').value);
    check('geen toelichtingsveld ingevuld', !p.d.getElementById('tabbeddata:zaakKortingToelichting') && !u.resultaten.some((r) => r.sleutel === 'korting_toelichting'));
    const p2 = maakPagina();
    const u2 = await p2.api.vulIn(p2.api.leesInvoer('{"preset":"D020"}'));
    check('zonder fase: reden zelf kiezen', status(u2, 'korting_reden') === 'zelf' && p2.$('zaakKortingReden').value === '');
  }

  console.log('8. Pagina reageert niet');
  {
    const p = maakPagina({ stil: true });
    const u = await p.api.vulIn(p.api.leesInvoer(JSON.stringify(VOL)));
    check('netjes gestopt na het eerste veld', !!u.afgebroken && p.log.submits.length === 1, [u.afgebroken, p.log.submits.length]);
    check('niet verstuurd', p.log.verstuurd === 0);
  }

  console.log('9. Diagnose bevat geen ingevulde waarden');
  {
    const p = maakPagina();
    await p.api.vulIn(p.api.leesInvoer(JSON.stringify(Object.assign({}, VOL, { kenmerk_beschikking: 'GEHEIM-KENMERK', omschrijving: 'GEHEIME OMSCHRIJVING' }))));
    p.$('aanvragerAchternaam').value = 'GEHEIMENAAM'; p.$('aanvragerBsn').value = '999999999';
    const t = p.api.diagnose();
    check('geen waarden in diagnose', !/GEHEIM|999999999|altijd korting|bzw uwv/.test(t));
    const j = JSON.parse(t);
    check('wel keuzeteksten en veldnamen', j.zaakBelang[0].opties.length === 5 && j.panelen.korting.length === 2 && j.alle_veld_ids.length > 70, [j.zaakBelang, j.panelen.korting]);
  }

  console.log('10. Foutmelding van de pagina bij de datum');
  {
    const p = maakPagina({ datumFout: true });
    const u = await p.api.vulIn(p.api.leesInvoer(JSON.stringify(VOL)));
    const r = u.resultaten.find((x) => x.sleutel === 'datum_beschikking');
    check('melding doorgegeven', r.status === 'fout' && /ongeldig/.test(r.bericht), r);
  }

  console.log('11. Tweede keer invullen verandert niets');
  {
    const p = maakPagina();
    await p.api.vulIn(p.api.leesInvoer(JSON.stringify(VOL)));
    const n = p.log.submits.length;
    const u = await p.api.vulIn(p.api.leesInvoer(JSON.stringify(VOL)));
    check('geen nieuwe verzoeken', p.log.submits.length === n, p.log.submits.slice(n));
    check('alles ok', u.resultaten.every((r) => r.status === 'ok'), u.resultaten.filter((r) => r.status !== 'ok'));
  }

  console.log('12. Bediening via het paneel');
  {
    const p = maakPagina();
    const wortel = p.d.getElementById('rvr-invulhulp');
    const knoppen = [...wortel.querySelectorAll('button')];
    const ta = wortel.querySelector('textarea');
    ta.value = '{"preset":"D010","omschrijving":"<img src=x onerror=window.GEKRAAKT=1>"}';
    knoppen.find((b) => b.textContent === 'Invullen').click();
    await new Promise((r) => setTimeout(r, 9000));
    check('paneel meldt resultaat', /ingevuld/.test(wortel.textContent), wortel.textContent.slice(-300));
    check('tekst wordt als tekst behandeld', p.w.GEKRAAKT === undefined && p.$('zaakOmschrijving').value.startsWith('<img'));
    check('naam advocaat ter controle getoond', /Aanvraag op naam van: Testadvocaat/.test(wortel.textContent));
    check('niet verstuurd', p.log.verstuurd === 0);
  }

  console.log('13. Gepubliceerde standaardinstellingen: alleen de zaakcode en wat in de JSON staat');
  {
    const p = maakPagina({ kaal: true });
    check('alle standaardwaarden leeg', Object.entries(p.api.BASIS).every(([k, v]) => v === null || k === 'akkoord_verklaring'), p.api.BASIS);
    const u = await p.api.vulIn(p.api.leesInvoer('{"preset":"D010","fase":"bezwaar","omschrijving":"test"}'));
    const namen = p.log.submits.map((s) => s.naam).sort();
    check('alleen rechtsgebied, rechtsbelang en omschrijving verstuurd', JSON.stringify(namen) === JSON.stringify(['zaakBelang', 'zaakGebied', 'zaakOmschrijving']), namen);
    check('korting niet aangeraakt', radio(p, 'zaakVerwijzing') === null && radio(p, 'aantalBijlagen') === null);
    const p2 = maakPagina({ kaal: true });
    const u2 = await p2.api.vulIn(p2.api.leesInvoer('{"preset":"D010","fase":"bezwaar","korting":true}'));
    check('korting ja zonder ingestelde reden: zelf kiezen', radio(p2, 'zaakVerwijzing') === 'true' && status(u2, 'korting_reden') === 'zelf' && p2.$('zaakKortingReden').value === '');
  }

  console.log(`\n${geslaagd} controles geslaagd, ${mislukt} mislukt`);
  process.exit(mislukt ? 1 : 0);
})();
