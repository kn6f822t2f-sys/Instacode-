# instantcharge

Krypto kaufen und verkaufen (Abwicklung über DFX AG), Kurse von Kraken, Kundenkonten, Verwaltungsbereich und ein KI-Handelsbot für das eigene Bot-Budget des Betreibers.

- Start: `npm start` (Node 22, keine Fremdpakete, SQLite über `node:sqlite`)
- Tests: `npm test`

## Railway-Variablen
| Variable | Zweck |
|---|---|
| `DATA_DIR` | Ordner im Volume für die Datenbank, z. B. `/data` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Zugang zu `/fuehrung` (Passwort mind. 12 Zeichen) |
| `PUBLIC_ORIGIN` | z. B. `https://www.instantcharge.de` |
| `KRAKEN_API_KEY`, `KRAKEN_API_SECRET` | nur für den Live-Handel des Bots (Rechte: Abfragen, Orders erstellen; kein Auszahlen) |
| `ALLOW_INDEXING` | `1` = Suchmaschinen erlauben (erst nach Livegang) |

## Seiten
Start, Kurse, Coin-Seiten, Kaufen, Verkaufen, Konto, Hilfe, Gebühren, Sicherheit, Unternehmen, Kontakt, Impressum, Datenschutz, AGB, Risikohinweise, Cookies. Verwaltung unter `/fuehrung`.

## KI-Bot
Logistische Regression auf 15-Minuten-Kerzen von Kraken, stündlich neu trainiert. Handelt nur das eingestellte Bot-Budget, mit Stop-Loss, Gewinnziel, Haltedauer, Tagesverlust-Grenze und Notbremse. Standard ist die Simulation; live nur mit Kraken-Schlüsseln und Bestätigung. Kein Kundengeld (dafür wäre eine BaFin-/MiCA-Zulassung nötig).
