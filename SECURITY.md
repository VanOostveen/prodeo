# Veiligheid en vertrouwelijkheid

Deze hulpmiddelen draaien in de browser van een advocaat die is ingelogd bij MijnRvR. Daar staan gegevens die onder de geheimhoudingsplicht vallen. Daarom gelden hier strengere regels dan in een gemiddeld open-sourceproject.

## Nooit cliëntgegevens in deze repository

Zet in issues, pull requests, commits, schermafbeeldingen en voorbeeldbestanden **nooit**:

- namen, adressen, geboortedata, BSN's of vreemdelingennummers;
- kenmerken van besluiten of toevoegingen;
- opgeslagen pagina's van MijnRvR (die bevatten je naam, je registratienummer en sessiegegevens);
- inloggegevens of sessiecodes.

Gebruik voor voorbeelden altijd verzonnen gegevens. De knop **Diagnose kopiëren** in de invulhulp levert alleen veldnamen en keuzeteksten op en is bedoeld om veilig te kunnen delen. Lees de tekst toch even na voordat je hem plakt.

Staat er per ongeluk iets vertrouwelijks online? Verwijder het direct en meld het aan de beheerder. Ga ervan uit dat het gezien kan zijn.

## Waar een hulpmiddel aan moet voldoen

- Geen netwerkverbindingen vanuit het hulpmiddel zelf (geen `fetch`, geen eigen `XMLHttpRequest`, geen `GM_xmlhttpRequest`, geen `@connect`).
- Geen externe code (geen `@require`, geen CDN's) en geen update-adres.
- Geen opslag van gegevens (geen `localStorage`, cookies of `GM_setValue`).
- Tekst uit invoer wordt als tekst behandeld (geen `innerHTML`, geen `eval`).
- Nooit zelf opslaan, versturen of een verklaring aanvinken.
- Alleen actief op het exacte adres waarvoor het is gemaakt.

Een wijziging die hiervan afwijkt wordt niet opgenomen.

## Installeer bewust

- Installeer een script door de tekst te kopiëren en te plakken, niet via een link. Tampermonkey gebruikt bij installatie via een link dat adres voor updates; dan kan een latere wijziging in deze repository ongemerkt bij jou gaan draaien.
- Zet het controleren op updates voor het script uit.
- Lees de code voordat je hem installeert, en opnieuw voordat je een nieuwere versie overneemt.

## Een kwetsbaarheid melden

Meld een beveiligingsprobleem niet in een openbaar issue. Gebruik op GitHub het tabblad **Security → Report a vulnerability**, of neem rechtstreeks contact op met de beheerder van deze repository.
