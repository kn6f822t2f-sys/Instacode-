# instantcharge (Demo)

Eigenständige Website im Ordner `instantcharge/`, unabhängig vom instacode-Shop. Reines HTML, CSS und JavaScript, kein Build, kein Server nötig.

**Ansehen:** `npx serve instantcharge` oder `python3 -m http.server --directory instantcharge 8080`, dann `http://localhost:8080` öffnen.

## Was die Demo kann
- **Kaufen und verkaufen:** 6 Coins, 10 Zahlungsarten, Kurs und Gebühren vor dem Bestätigen, Wallet mit Verlauf, Ein- und Auszahlen.
- **KI-Bot mit getrennter Bot-Wallet:** Ein Modell (logistische Regression, lernt laufend aus Momentum, RSI und gleitenden Durchschnitten) schätzt je Coin, ob der Kurs eher steigt. Der Bot handelt nur das Geld der Bot-Wallet, mit Positionsgröße, Stop-Loss, Gewinnziel, Mindesthaltedauer und Notbremse je Risikoprofil.
- Stand wird im Browser gespeichert (`localStorage`). „Demo zurücksetzen“ steht im Fuß der Seite.

## Was die Demo nicht ist
- **Kein echtes Geld, keine echten Kurse.** Der Markt ist simuliert (überwiegend Zufall mit schwachen Trends), Zahlungen werden nur gebucht, nicht ausgeführt. Gebühren sind Beispielwerte.
- Der Bot läuft im Browser, also nur solange die Seite offen ist.
- Ergebnisse des Bots sagen nichts über echte Märkte aus.

## Für den echten Betrieb fehlt
1. **Erlaubnis:** Kauf, Verkauf und Verwahrung von Krypto sowie ein Bot, der fremdes Geld handelt (Portfolioverwaltung), brauchen in der EU eine MiCA-Zulassung als Krypto-Dienstleister (in Deutschland über die BaFin) – oder einen lizenzierten Partner, über den alles läuft. Dazu Geldwäscheprüfung (KYC) der Kunden.
2. **Zahlungen:** Anbieter, der Krypto-Käufe erlaubt (On-Ramp-Dienste wie MoonPay, Ramp, Transak oder Banxa). Stripe und PayPal erlauben das nur mit gesonderter Freigabe.
3. **Handel und Verwahrung:** Börsenanbindung (z. B. Kraken, Coinbase, Bitvavo) für Kurse und Orders, getrennte Kundenkonten, Server statt Browser für Bot und Buchungen.
4. **Bot:** Test auf echten historischen Kursen, bevor echtes Geld drankommt. Keine Gewinnversprechen in der Werbung.
