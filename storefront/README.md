# instantcodes: die Website

Eigenständiger Dienst für alles, was Besucher sehen. Er rendert die Seiten fertig auf dem Server (rund 20 bis 40 KB je
Seite) und reicht alles andere unverändert an den Shop-Server weiter: API, Kasse, Konto, Admin, Webhooks, Bilder.
Produkte, Preise, Bestellungen und Zahlungen bleiben beim Shop-Server; diese Website bestellt und bezahlt über
dessen Schnittstelle und speichert selbst nichts.

## Starten

```
npm ci
npm start            # Port aus PORT, sonst 8080
```

| Variable      | Bedeutung                                                                 | Standard                      |
|---------------|---------------------------------------------------------------------------|-------------------------------|
| `SHOP_ORIGIN` | Adresse des Shop-Servers (auf Railway die interne Adresse des Dienstes)   | `https://www.instantcodes.de` |
| `PUBLIC_BASE` | Öffentliche Adresse des Shops (canonical, strukturierte Daten)            | `https://www.instantcodes.de` |
| `SHOP_HOST`   | Host-Kopfzeile beim Durchreichen                                          | Host aus `PUBLIC_BASE`        |
| `PORT`        | Port dieses Dienstes                                                      | `8080`                        |
| `SHOP_READONLY` | `1` lässt nur lesende Anfragen an den Shop-Server durch (zum Ausprobieren gegen den echten Shop) | aus |

Ausprobieren ohne Risiko gegen den echten Shop: `SHOP_READONLY=1 PORT=4100 npm start`. Bestellen, Anmelden und
alles andere, was etwas im Shop ändert, ist dann gesperrt.

## Prüfen

```
npm test             # node --test "test/*.test.js"
```

Die Prüfungen starten die Website gegen einen nachgebauten Shop-Server (`test/helfer/attrappe.js`, Daten in
`test/fixtures`). Sie brauchen kein Netz und berühren den echten Shop nie.

## Auf Railway einrichten

Ein eigener Dienst im selben Projekt wie der Shop-Server, aus diesem Repository:

1. Neuer Dienst aus GitHub, Root Directory `storefront`, Startbefehl `npm start`.
2. Variablen: `SHOP_ORIGIN=http://shop.railway.internal:8080` (interne Adresse des Shop-Dienstes),
   `PUBLIC_BASE=https://www.instantcodes.de`, `SHOP_HOST=www.instantcodes.de`.
3. Healthcheck-Pfad `/_/health`.
4. Erst mit der Railway-Adresse des neuen Dienstes testen (inklusive eines echten kleinen Kaufs), dann die Domain
   `www.instantcodes.de` vom Shop-Dienst auf diesen Dienst umziehen. Zurück geht es genauso: Domain zurückziehen.

Die Einstellungen stehen in den Dienst-Einstellungen von Railway, nicht in einer `railway.json`
(Config as Code nimmt Railway für neue Dienste nicht mehr an).

## Aufbau

- `server.js`: Adressen, Auslieferung, Durchreichen an den Shop-Server
- `src/shop.js`: liest Katalog, Einstellungen und Bestand vom Shop-Server (mit Zwischenspeicher)
- `src/catalog.js`: Produktmodell: eine Karte je Marke, Varianten, Preise (Cent-genau wie der Shop-Server), Suche
- `src/i18n.js`, `i18n/*.json`: Sprachen; der deutsche Text ist der Schlüssel
- `src/views/*`: die Seiten als HTML
- `src/routes/*.js`: meldet Adressen an (`register(pages, send)`); jede Datei hier wird beim Start geladen.
  Eine Datei, die beim Laden scheitert, wird mit einer Zeile im Protokoll übersprungen; ihre Adressen
  beantwortet dann der Shop-Server.
- `src/texts/*.js`: Sätze, die Skripte im Browser zeigen (für die Übersetzung)
- `public/css/*`: Gestaltung (wird zu einer Datei zusammengesetzt); `public/js/*`: Skripte im Browser
- `public/fonts/*`: Sofia Sans, Sofia Sans Extra Condensed, Handjet (SIL Open Font License)

Eine Adresse, die hier keine Ansicht hat, beantwortet der Shop-Server wie bisher.

## Gestaltung

Das Bild ist der Kiosk um die Ecke: Karten hängen an der Lochwand am Haken, bezahlt wird am Kassenbon.
Kugelschreiberblau auf Papierweiß, Textmarker-Gelb für das Wichtige, Punktschrift der Kassendrucker für Summen und Codes.
Farben und Schriften stehen in `public/css/01-base.css`, die Regeln für Bausteine und Texte in `DESIGN.md`.
