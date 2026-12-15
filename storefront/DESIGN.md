# Gestaltung der Website

**Das Bild:** der Kiosk um die Ecke, nur online. Karten hängen an der Lochwand am Haken. Bezahlt wird am Kassenbon.
Der Code steht in der Punktschrift der Kassendrucker. Alles Weitere ist ruhig: Kugelschreiberblau auf Papierweiß.

## Farben (`public/css/01-base.css`)

| Name       | Wert      | Wofür |
|------------|-----------|-------|
| `--paper`  | `#FFFFFF` | Seitengrund, Flächen |
| `--board`  | `#E7E9F5` | Lochwand (mit Punktraster `--hole`), Bon, gedrückte Flächen |
| `--ink`    | `#1B1E7A` | Schrift, Linien, Rahmen, Schatten. Es gibt kein Schwarz. |
| `--ink-2`  | `#4A4E9E` | leisere Schrift (Hinweise, Beschreibungen) |
| `--line`   | `#D3D6EC` | feine Trennlinien in Listen |
| `--marker` | `#E6FF3F` | Textmarker: der wichtigste Knopf, gewählter Betrag, Zähler, Hervorhebung |
| `--stamp`  | `#D12B2B` | Fehler, ausverkauft |
| `--ok`     | `#0D7650` | erledigt, geliefert |

Markenfarben kommen nur über die Karten ins Bild. Keine Verläufe, keine weichen grauen Schatten, kein Glas.

## Schrift

- **Sofia Sans** (`--f-text`): Fließtext 16/1.5, Bedienelemente 600–700.
- **Sofia Sans Extra Condensed 800** (`--f-cond`): Überschriften, Preise, Schilder. Zeilenhöhe .9–1, gemischte Schreibweise.
- **Handjet** (`--f-dot`): nur für das, was ein Kassendrucker druckt – Summen, Codes, Bestellnummern, Zähler, der Schriftzug.
- Keine Großbuchstaben-Etiketten, keine Zwischenüberschriften über Überschriften, kein Mittelpunkt-Trenner in Texten.
- Den Gedankenstrich vermeiden (wirkt in dieser Schrift sehr breit): lieber zwei Sätze.

## Bausteine (vorhandene Klassen – wiederverwenden, nicht nachbauen)

- `.btn` Taste mit festem Schatten (`box-shadow:0 4px 0 var(--ink)`), sinkt beim Drücken ein. `.btn-go` = Textmarker,
  genau **ein** `.btn-go` je Ansicht (die Hauptaktion). `.btn-wide` volle Breite.
- `.chip` Auswahl-Schildchen, gewählt per `aria-current` (blau gefüllt). `.chips`, `.chips-scroll`.
- `.card`, `.hang`, `hangCard()`, `cardFace()` (`src/views/card.js`): Karte mit Eurolochung und Haken. Regalreihe: `rackRow()`;
  Raster: `.shelf`. Lochwand: `.board`.
- `.amt` Preisschild zur Auswahl (Radio), `.stepper` Anzahl.
- `.bon` Kassenbon mit gezackten Kanten: `.bon-row`, `.bon-sum`, `.bon-foot`. Beträge im Bon stehen in `--f-dot`.
- `.sec`, `.sec-title`, `.lhead`, `.lhead-title` Abschnitte und Seitenköpfe; `.crumbs` Brotkrumen.
- `.note` wichtiger Hinweis (Textmarker-Fläche), `.facts` Liste mit Symbol, `.aisle` Listenzeile mit Zahl.
- `.toast` kurze Meldung (`toast()` aus `public/js/cart.js`).
- Symbole: `icon("name")` aus `src/views/icons.js` (neue Symbole dort ergänzen, gleicher Strich).
- Seitenrahmen für schmale Seiten: `.page` (560 px), `.page-wide`, `.page-title`, `.page-lead`, `.stack`, `.stack-l`.
- Formulare (`public/css/03-forms.css`): `.form`, `.field`, `.label`, `.input` (auch `select`, `textarea`), `.input-code`
  (Bestätigungscode in Punktschrift), `.hint`, `.err` (Fehlertext unter dem Feld, per `aria-describedby` verbunden),
  `.check` (Kästchen oder Auswahlpunkt mit Text).
- Knöpfe zusätzlich: `.btn-s` klein, `.btn-quiet` leise (nur unterstrichen), `.btn-bad` für Löschen/Kündigen,
  `.is-busy` Ladezeichen im Knopf.
- `.tabs` + `.tab` Reiter (gewählt per `aria-current`), `.rows` + `.rowlink` Zeilenliste, `.pill` (`-ok`, `-bad`, `-wait`)
  Zustand als Stempel, `.msg` (`-ok`, `-bad`) Meldung, `.code` + `.code-val` Code wie vom Kassendrucker,
  `.sheet` (auf `<dialog>`) Blatt von unten, `.prose` lange Texte, `.faq` aufklappbare Fragen.
- Helfer im Browser: `public/js/shop.js` (`boot`, `money`, `feeCents`, `t`, `api`), `public/js/cart.js` (`cart`, `toast`),
  `public/js/ui.js` (`busy`, `fieldError`, `openSheet`, `copyText`, `onSubmit`).

Formen: Rahmen 2 px `--ink`. Radien 9–15 px. Tiefe entsteht nur durch den festen Schatten nach unten.
Flächen, die man antippen kann, sind mindestens 44 px hoch.

## Bewegung

Sparsam: Die Karten pendeln einmal beim Laden aus (`settle`). Tasten sinken ein. Seitenwechsel blendet über
(View Transitions). Mehr nicht. `prefers-reduced-motion` schaltet alles ab.

## Sprache

Deutsch, Du-Form, kurze Sätze, klare Verben. Ein Knopf sagt, was passiert („In den Warenkorb“, „Jetzt bezahlen“).
Eine Aktion heißt überall gleich. Fehler sagen, was los ist und was zu tun ist. Keine erfundenen Zahlen,
Bewertungen, Countdowns oder „nur noch X Stück“. Lieferzeit immer aus den Shop-Einstellungen (`config.deliv`),
nie „sofort“ versprechen. Jeder sichtbare Text läuft durch `t("…")` (Platzhalter `{0}`); Texte in Skripten zusätzlich
in `src/texts/<bereich>.js` eintragen.

## Technik

- Handy zuerst (390 px breit), ab 800/900 px breiter. Logische Eigenschaften (`inline-start` …) für Arabisch.
- Seiten sind fertiges HTML vom Server; Skripte ergänzen nur. Wo es geht, funktioniert die Seite auch ohne Skript.
- Eine neue Seite = Ansicht in `src/views/`, Anmeldung in `src/routes/<bereich>.js`, Gestaltung in
  `public/css/NN-<bereich>.css`, Skript in `public/js/`.
- Werte in HTML immer über `html\`…\`` einsetzen (maskiert automatisch). Im Browser `textContent` statt `innerHTML`
  für alles, was vom Server oder Nutzer kommt.
