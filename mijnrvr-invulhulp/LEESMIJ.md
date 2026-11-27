# MijnRvR invulhulp

Een userscript voor Tampermonkey dat de tabbladen **Zaak**, **Bijzonderheden** en **Bijlage(n)** van een aanvraag toevoeging invult (formuliertype Civiel / Bestuur), op basis van een preset per zaakcode en een korte JSON.

**Status: proefversie 0.1.** Getest tegen een nagebouwde kopie van het formulier, nog niet op de echte pagina van MijnRvR. Gebruik hem de eerste keren alleen op een aanvraag die je daarna volledig naloopt.

Niet verbonden aan of goedgekeurd door de Raad voor Rechtsbijstand. Je blijft zelf verantwoordelijk voor de aanvraag.

## Wat het wel en niet doet

- Vult alleen Zaak, Bijzonderheden en Bijlage(n). Cliënt(e), Leefsituatie en Adres blijven onaangeroerd.
- Klikt nooit op *Opslaan als concept* of *Versturen*.
- Zet de verklaring ("Gaat u als gemachtigde akkoord…") niet. Die klik je zelf, na controle.
- Overschrijft geen veld dat al een andere waarde heeft.
- Maakt zelf geen netwerkverbindingen, laadt geen externe code en bewaart niets. De pagina zelf stuurt elke wijziging naar de Raad, net als bij handmatig invullen.
- Stopt zonder iets in te vullen bij ongeldige JSON, een onbekend veld of een ander formuliertype.
- Vult standaard alleen in wat uit de zaakcode en je JSON volgt. Vaste antwoorden stel je zelf in.

## Installeren

1. Ga na of je kantoor en IT-beheer een browserextensie voor userscripts toestaan.
2. Lees `mijnrvr-invulhulp.user.js` door.
3. Installeer Tampermonkey. Chrome kan vragen om bij de extensie "Gebruikersscripts toestaan" aan te zetten.
4. Tampermonkey → *Nieuw script maken* → alles weghalen → de inhoud van `mijnrvr-invulhulp.user.js` plakken → opslaan.
5. Zet bij dit script het controleren op updates uit.

Installeer niet via een link naar deze repository: Tampermonkey gebruikt dat adres dan voor updates.

## Instellen voor je eigen praktijk

Bovenin het script staat het blok `BASIS`. Alles staat op `null` (niet invullen). Zet daar alleen in wat bij jou echt altijd geldt. Een voorbeeld:

```js
const BASIS = {
  // ...
  korting: true,
  korting_toelichting: 'altijd korting',
  gelijktijdig: false,
  failliet: false,
  schuldsanering: false,
  loonbeslag: false,
  bijzondere_regeling: false,
  gedetineerd: false,
  asielzoeker: false,
  bijlagen: 'high_trust',   // alleen voor deelnemers High Trust
  // ...
};
```

In `KORTING_REDEN` leg je per fase vast welke reden voor de korting wordt gekozen. Standaard kiest het script alleen bij beroep, hoger beroep en cassatie de keuze met "beroep of cassatie". Voor bezwaar en advies kies je zelf, of je stelt het in:

```js
bezwaar: { zoek: ['andere reden'], toelichting: true },
```

Elke vraag op het formulier is een verklaring van de advocaat over deze cliënt en deze zaak. Stel een vast antwoord alleen in als het voor al je aanvragen klopt.

## Gebruiken

1. Open een nieuwe aanvraag en vul de cliënttabbladen in zoals je gewend bent.
2. Controleer bovenaan op wiens naam de aanvraag staat.
3. Klik rechtsonder op **Invulhulp**.
4. Plak de JSON, of kies alleen een preset en fase in de keuzelijsten.
5. Klik **Invullen** en wacht tot de teller klaar is. Het script wacht na elk veld op MijnRvR; reken op ongeveer een halve minuut.
6. Loop de gemarkeerde velden na: groen is ingevuld, oranje moet je zelf doen of nakijken, rood is fout.
7. Zet de verklaring en klik zelf op Versturen.

### Voorbeeld-JSON

```json
{
  "preset": "D010",
  "fase": "bezwaar",
  "datum_beschikking": "2026-11-03",
  "kenmerk_beschikking": "VOORBEELD-123",
  "wederpartij": "UWV",
  "omschrijving": "bzw weigering ww",
  "stand": "bzw uwv"
}
```

Alleen `preset` is verplicht. Elk veld uit `BASIS` kan hier per zaak worden meegegeven of overschreven.

| Veld | Waarden |
|---|---|
| `preset` | C010, C030, D010, D020, D070, B010, W010 |
| `fase` | advies, bezwaar, beroep, hoger_beroep, cassatie |
| `datum_beschikking` | JJJJ-MM-DD of DD-MM-JJJJ |
| `kenmerk_beschikking`, `wederpartij`, `instantie` | tekst |
| `omschrijving`, `stand` | tekst, maximaal 750 tekens |
| `rol` | eisend, verwerend |
| `financieel_belang` | nee, ja, onbekend |
| `soort_rechtsbijstand` | onbekend, advies, procedure |
| `bijlagen` | nee, ja, high_trust |
| ja/nee-velden | true / false |

## De JSON laten maken door een AI-assistent

Je kunt een AI-assistent het besluit laten lezen en de JSON laten maken. Doe dat alleen in een omgeving waarmee je kantoor een verwerkersovereenkomst heeft en die je invoer niet voor training gebruikt, bijvoorbeeld een zakelijke assistent waarop je met je kantooraccount bent ingelogd. Een privéaccount bij een AI-dienst is daarvoor niet geschikt.

```
Je helpt een advocaat een aanvraag toevoeging voor te bereiden. Lees het bijgevoegde besluit en geef uitsluitend een JSON-object terug, zonder uitleg of opmaak.

Velden:
- "preset": een van C010 (Participatiewet / bijstand), C030 (overige sociale voorzieningen), D010 (WW), D020 (arbeidsongeschiktheid, WIA / WAO), D070 (overige sociale verzekeringen), B010 (overig bestuursrecht), W010 (woonrecht). Laat weg bij twijfel.
- "fase": de fase waarvoor nu rechtsbijstand nodig is. Primair besluit: "bezwaar". Beslissing op bezwaar: "beroep". Uitspraak rechtbank: "hoger_beroep".
- "datum_beschikking": de datum van het besluit, als JJJJ-MM-DD.
- "kenmerk_beschikking": het kenmerk precies zoals het op het besluit staat.
- "wederpartij": het bestuursorgaan dat het besluit nam, kort (bijvoorbeeld "UWV").
- "omschrijving": maximaal 100 tekens, telegramstijl (bijvoorbeeld "bzw weigering ww").
- "stand": maximaal 100 tekens (bijvoorbeeld "bzw uwv").

Regels:
- Neem geen naam, adres, BSN of geboortedatum van de cliënt op.
- Staat iets niet in het besluit, laat het veld dan weg. Raad niet.
```

Leg datum en kenmerk altijd zelf naast het besluit. Een leesfout van de assistent doet daar het meeste kwaad.

## Bekende beperkingen

- **Velden die pas na een keuze verschijnen** (de lijst *rechtsbelang*, *classificatie wederpartij*, de *reden voor korting*) zijn nog niet op de echte pagina bekeken. Het script zoekt ze op tekst en meldt het als het geen eenduidige keuze vindt.
- **Koppeling zaakcode → rechtsgebied** is een aanname: C-codes onder *Sociale voorz.*, D-codes onder *Sociale verz.*, B010 onder *Bestuursrecht*, W010 onder *Wonen*. Het script controleert na het kiezen of het formulier dezelfde zaakcode toont en meldt een afwijking als fout.
- **Alleen formuliertype Civiel / Bestuur.** Andere formuliertypen, zoals Vreemdelingenrecht, weigert het script.
- **Alleen deze zeven zaakcodes.** Andere presets zijn welkom; zie [BIJDRAGEN.md](../BIJDRAGEN.md).

## Helpen testen

Vul een proefaanvraag met de hand in tot de verborgen velden zichtbaar zijn, klik in de invulhulp op **Diagnose kopiëren** en deel de tekst in een issue. Die bevat alleen veldnamen en keuzeteksten, geen ingevulde gegevens. Lees hem toch even na voordat je hem plakt.

## Tests draaien

```
cd test
npm install
npm test
```

De tests draaien het script tegen `fixture.html`, een schone kopie van de formulierstructuur zonder scripts van de echte pagina, met een nagebootste server. Er wordt geen verbinding met MijnRvR gemaakt. Met `maak-testpagina.py` maak je de testpagina opnieuw uit een zelf opgeslagen, leeg formulier; namen in dat bestand worden daarbij vervangen.
