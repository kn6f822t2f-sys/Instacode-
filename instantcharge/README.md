# instantcharge (Demo)

Eigenständige Website im Ordner `instantcharge/`, unabhängig vom instacode-Shop. Reines HTML, CSS und JavaScript, kein Build, kein Server nötig.

**Ansehen:** `npx serve instantcharge` oder `python3 -m http.server --directory instantcharge 8080`, dann `http://localhost:8080` öffnen.

## Was die Demo kann
- **Kaufen und verkaufen:** 6 Coins, 10 Zahlungsarten, Kurs und Gebühren vor dem Bestätigen, Wallet mit Verlauf, Ein- und Auszahlen.
- **KI-Bot mit getrennter Bot-Wallet:** Ein Modell (logistische Regression, lernt laufend aus Momentum, RSI und gleitenden Durchschnitten) schätzt je Coin, ob der Kurs eher steigt. Der Bot handelt nur das Geld der Bot-Wallet, mit Positionsgröße, Stop-Loss, Gewinnziel, Mindesthaltedauer und Notbremse je Risikoprofil.
- Stand wird im Browser gespeichert (`localStorage`). „Demo zurücksetzen“ steht im Fuß der Seite.

## Kurse
- **Echte Kurse** in Euro aus den öffentlichen Marktdaten von Binance (`data-api.binance.vision`, kein Schlüssel nötig), alle 3 Sekunden neu. Beim Laden holt die Seite rund 16 Stunden Minutenkurse und lernt das Modell damit an.
- Der Bot prüft Stop-Loss, Gewinnziel und Notbremse bei jedem neuen Kurs und entscheidet einmal pro Minute über Kauf und Verkauf. Kommen 20 Sekunden lang keine Kurse, wartet er.
- Sind die Kurse nicht erreichbar, schaltet die Seite auf einen simulierten Markt um und sagt das im gelben Balken. Mit `?sim` in der Adresse lässt sich das erzwingen.

## Was die Demo nicht ist
- **Kein echtes Geld.** Zahlungen und Orders werden nur gebucht, nicht ausgeführt. Gebühren sind Beispielwerte.
- Der Bot läuft im Browser, also nur solange die Seite offen ist.
- **Der Bot ist kein Gewinnversprechen.** Im Rücktest über die letzten 12 Stunden echter Kurse (fallender Markt, 14.12.2026) lag er je nach Risikoprofil 1,7 bis 5,5 % im Minus.

## Für den echten Betrieb fehlt
1. **Erlaubnis:** Kauf, Verkauf und Verwahrung von Krypto sowie ein Bot, der fremdes Geld handelt (Portfolioverwaltung), brauchen in der EU eine MiCA-Zulassung als Krypto-Dienstleister (in Deutschland über die BaFin) – oder einen lizenzierten Partner, über den alles läuft. Dazu Geldwäscheprüfung (KYC) der Kunden.
2. **Zahlungen:** Anbieter, der Krypto-Käufe erlaubt (On-Ramp-Dienste wie MoonPay, Ramp, Transak oder Banxa). Stripe und PayPal erlauben das nur mit gesonderter Freigabe.
3. **Handel und Verwahrung:** Börsenanbindung (z. B. Kraken, Coinbase, Bitvavo) für Orders, getrennte Kundenkonten, Server statt Browser für Bot und Buchungen.
4. **Bot:** Test auf echten historischen Kursen, bevor echtes Geld drankommt. Keine Gewinnversprechen in der Werbung.
