# Meedoen

Fijn dat je wilt helpen. Dit project is van en voor de sociale advocatuur; je hoeft geen programmeur te zijn om bij te dragen.

## Zonder code

- **Test een hulpmiddel** op je eigen praktijk en meld wat niet klopte: welk veld, welke melding, welke keuze ontbrak.
- **Deel een diagnose** uit de invulhulp (knop *Diagnose kopiëren*) als een keuzelijst er bij jou anders uitziet.
- **Stel een preset voor** voor een zaakcode of rechtsgebied dat nog ontbreekt.
- **Beschrijf een tijdvreter** waar nog geen hulpmiddel voor is.

Open hiervoor een issue. Gebruik alleen verzonnen gegevens; zie [SECURITY.md](SECURITY.md).

## Met code

1. Maak een fork en een eigen branch.
2. Houd wijzigingen klein en leesbaar. Commentaar en meldingen zijn in het Nederlands.
3. Houd je aan de eisen in [SECURITY.md](SECURITY.md).
4. Draai de tests:

   ```
   cd mijnrvr-invulhulp/test
   npm install
   npm test
   ```

5. Voeg een test toe voor wat je verandert en open een pull request met een korte uitleg.

## Standaardwaarden blijven leeg

Het gepubliceerde script vult standaard alleen in wat uit de zaakcode en de JSON volgt. Wat een advocaat "altijd" kiest verschilt per praktijk en hoort in zijn eigen instellingen, niet in de gedeelde versie. Voorstellen om een antwoord voor iedereen vooraf in te vullen nemen we daarom niet over.
