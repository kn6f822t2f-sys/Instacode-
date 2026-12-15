# instantcodes – die Website

Eigenständiger Dienst für alles, was Besucher sehen. Er rendert die Seiten fertig auf dem Server (rund 20–40 KB je
Seite) und reicht alles andere unverändert an den Shop-Server weiter: API, Kasse, Konto, Admin, Webhooks, Bilder.
Produkte, Preise, Bestellungen und Zahlungen bleiben beim Shop-Server – diese Website liest nur.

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

## Aufbau

- `server.js` – Adressen, Auslieferung, Durchreichen an den Shop-Server
- `src/shop.js` – liest Katalog, Einstellungen und Bestand vom Shop-Server (mit Zwischenspeicher)
- `src/catalog.js` – Produktmodell: eine Karte je Marke, Varianten, Preise (Cent-genau wie der Shop-Server), Suche
- `src/i18n.js`, `i18n/*.json` – Sprachen; der deutsche Text ist der Schlüssel
- `src/views/*` – die Seiten als HTML
- `public/css/*` – Gestaltung (wird zu einer Datei zusammengesetzt), `public/js/*` – Skripte im Browser
- `public/fonts/*` – Sofia Sans, Sofia Sans Extra Condensed, Handjet (SIL Open Font License)

Eine Adresse, die hier keine Ansicht hat, beantwortet der Shop-Server wie bisher.

## Gestaltung

Das Bild ist der Kiosk um die Ecke: Karten hängen an der Lochwand am Haken, bezahlt wird am Kassenbon.
Kugelschreiberblau auf Papierweiß, Textmarker-Gelb für das Wichtige, Punktschrift der Kassendrucker für Summen und Codes.
Farben und Schriften stehen in `public/css/01-base.css`.
