# REVIER – Gangwar-Shooter im Browser

Eigenständiges Browserspiel: Landingpage, Konto, Lobby mit Party und Sprachchat, Freunde, Arsenal, Rangliste und ein schneller Ego-Shooter mit Revierkampf. Liegt als eigenes Projekt in diesem Ordner und berührt den Shop im Rest des Repos nicht.

## Starten

```bash
cd gangwar
npm install
npm start          # http://localhost:4000
```

Node 20 oder neuer. Umgebungsvariablen: `PORT` (Standard 4000), `DATA_DIR` (Ordner für `db.json`, Standard `./data`), `TRUST_PROXY=1` (nur setzen, wenn der Server hinter einem Reverse-Proxy läuft, damit die Anmelde-Limits die echte IP sehen).

## Seiten

| Seite | Inhalt |
| --- | --- |
| `/` | Landingpage. Ohne Anmeldung ist alles sichtbar, die Lobby liegt gesperrt und halbtransparent dahinter, mit animierter Leiste zur Kontoerstellung. |
| `/registrieren`, `/login` | Konto anlegen und anmelden |
| `/lobby` | Modus wählen, Party (Code, Einladungen, Bereit-Status, Kick), Sprachchat, Chat, Beitritt per Spiel-ID, private Matches |
| `/freunde` | Suche nach Name oder Spieler-ID (`RV-123456`), Anfragen, Online-Status, Einladen |
| `/arsenal` | Waffen und Charaktere in 3D ansehen, freischalten, Ausrüstung wählen |
| `/konto` | Name, Gang, E-Mail, Passwort, Einstellungen, Konto löschen |
| `/rangliste`, `/profil?id=RV-…` | Bestenliste und Spielerprofile |
| `/play?room=…` | Das Match |

## Spiel

- Modi: Gangwar (3 Reviere, 5 gegen 5), Team-Deathmatch, Jeder gegen jeden. Freie Plätze füllen Bots.
- 7 Waffen, 8 Charaktere, 4 Gangs, XP, Level und Geld für Freischaltungen.
- Steuerung: WASD laufen, Shift sprinten, C ducken und rutschen, Leertaste springen, Maus zielen und schießen, Rechtsklick Visier, R nachladen, 1/2 oder Mausrad Waffe wechseln, Tab Punktestand, Enter Chat, Esc Menü.

## Aufbau

- `server.js` – Express (REST), WebSocket (Lobby, Party, Chat, Sprach-Signalisierung, Matches)
- `lib/sim.js` – Match-Simulation auf dem Server (20 Hz): Bots, Reviere, Schaden, Wertung, Belohnungen
- `lib/db.js` – JSON-Datei als Datenbank, Passwörter mit scrypt
- `public/shared/data.js` – Waffen, Charaktere, Modi und Karte, von Server und Client genutzt
- `public/js/game/` – Client des Shooters (Three.js, Pointer Lock, WebAudio)

## Grenzen

- Daten liegen in einer JSON-Datei. Für viele Spieler oder mehrere Serverinstanzen braucht es eine richtige Datenbank.
- Keine E-Mail-Bestätigung und kein „Passwort vergessen“.
- Sprachchat läuft direkt zwischen den Browsern (WebRTC, nur STUN). Er braucht HTTPS oder `localhost` und kommt nicht durch jedes Firmennetz; dafür wäre ein TURN-Server nötig.
- Treffer meldet der Client, der Server prüft Reichweite, Feuerrate und Team. Gegen Cheater reicht das nicht.
- Grafik und Sound werden im Code erzeugt, es gibt keine fotorealistischen Modelle.
- Gespielt wird mit Maus und Tastatur; auf dem Handy funktionieren die Seiten, das Match nicht.
