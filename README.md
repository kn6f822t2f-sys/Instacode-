# Gangwar – Zusatzdateien

Dieser Zweig gehört zum Spiel auf www.instantcharge.de (Railway-Dienst `vicebay`) und hat mit dem Shop in `main` nichts zu tun.

Der Spielserver lädt beim Start und danach alle drei Minuten `manifest.json` aus diesem Zweig. Jede dort genannte Datei wird geholt,
gegen ihre SHA-256-Prüfsumme geprüft und über die gebaute Fassung des Spiels gelegt (neue oder ersetzte Dateien: Code, Stile, Modelle, Bilder, Töne).
Stimmt eine Prüfsumme nicht oder ist GitHub nicht erreichbar, bleibt der bisherige Stand unverändert.

- Dateien liegen hier unter demselben Pfad wie auf der Website, z. B. `game/main.js` -> `/game/main.js`.
- `manifest.json` neu erzeugen: `python3 _werkzeug/manifest.py`
- Alles, was mit `_` beginnt, sowie `README.md` und `manifest.json` wird nicht ausgeliefert.
- Abschalten: auf Railway beim Dienst `vicebay` die Variable `SITE_OVERLAY` entfernen.
