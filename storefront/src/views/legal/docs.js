// Rechtstexte des Inhabers, wörtlich aus dem bisherigen Shop übernommen (Wortlaut, Nummern, Reihenfolge, Links,
// Bedingungen). Nur das Markup ist neu. Was von Einstellungen abhängt, rechnet mit denselben Bedingungen aus der
// Konfiguration des Shop-Servers (getConfig). Inhaltliche Änderungen nur vom Inhaber, dann auch LEGAL_STAND anpassen.
// AGB, Widerruf und Datenschutz bleiben in jeder Sprache deutsch (wie bisher); die Preisseite läuft durch t().

import { html, raw } from "../../html.js";

export const LEGAL_STAND = "Dezember 2026";
const IMP = "/impressum";

// Beträge immer deutsch formatiert, wie im bisherigen Shop (auch auf übersetzten Seiten).
const EURF = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
export const money = eur => EURF.format(eur);
const SUP = cfg => cfg.support || "info@instantcodes.de";
const FEEC = cfg => +cfg.fee || 0;
const feeTiers = cfg => { const T = cfg.feeT; return FEEC(cfg) && T && T.t && T.t.length ? T : null; };
const feeTxt = cfg => FEEC(cfg) ? (feeTiers(cfg) ? "ab " : "") + money(FEEC(cfg) / 100) : "";
// Die Staffel als Satzteil für Preisseite und AGB. tr übersetzt die Bausteine (nur auf der Preisseite).
const feeRule = (cfg, tr = (s, ...a) => s.replace(/\{(\d+)\}/g, (m, i) => a[i])) => {
  const T = feeTiers(cfg);
  if (!T) return "";
  return T.t.map((x, i) => i ? tr("bis {0} {1}", money(x[0] / 100), money(x[1] / 100)) : tr("bis {0} Warenwert {1}", money(x[0] / 100), money(x[1] / 100))).join(", ")
    + (T.pct ? ", " + tr("darüber {0} % des Warenwerts", String(T.pct).replace(".", ",")) : "");
};

// Bewertungen und Social Proof sind beim Inhaber abgeschaltet (29.11.2026), wie im bisherigen Shop (SOCIAL=false).
const SOCIAL = false;
const PHN = cfg => cfg.phone || cfg.voice ? 1 : 0;

// Datenschutz: nur eingerichtete Anmeldungen nennen
const XA_DS = {
  apple: "Apple (Apple Distribution International Ltd., Irland)", google: "Google (Google Ireland Ltd., Irland)", paypal: "PayPal (PayPal (Europe) S.à r.l. et Cie, S.C.A., Luxemburg)",
  microsoft: "Microsoft (Microsoft Ireland Operations Ltd., Irland)", discord: "Discord (Discord Netherlands B.V., Niederlande)", twitch: "Twitch (Twitch Interactive, Inc., USA)",
  steam: "Steam (Valve Corporation, USA)", amazon: "Amazon (Amazon Europe Core S.à r.l., Luxemburg)",
};
function xaPrivacy(cfg) {
  const a = cfg.auth || {}, l = Object.keys(XA_DS).filter(p => a[p]).map(p => XA_DS[p]), h = [];
  if (l.length) h.push(html`<li><b>Anmeldung über einen Anbieter:</b> ${l.join("; ")}. Nur wenn du eine dieser Anmeldungen wählst, erhalten wir vom Anbieter eine Konto-Kennung und – je nach Anbieter – deinen Namen und deine E-Mail-Adresse. Passwörter bekommen wir nie. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO. Für Anbieter in den USA gelten das EU-U.S. Data Privacy Framework bzw. EU-Standardvertragsklauseln.</li>`);
  if (a.sms) h.push(html`<li><b>Anmeldung per SMS-Code:</b> Twilio (Twilio Ireland Ltd., Irland; Verarbeitung auch durch Twilio Inc., USA) erhält deine Handynummer, um dir den Code zu schicken. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO; Übermittlung in die USA auf Grundlage von EU-Standardvertragsklauseln.</li>`);
  return h;
}

// Datenschutz: nur eingetragene Werkzeuge, mit Anbieter, Zweck, Grundlage und Speicherdauer
function trkPrivacy(cfg) {
  const t = cfg.track;
  if (!t) return "";
  const li = [];
  const usa = "Eine Übermittlung in die USA ist möglich; Grundlage ist der Angemessenheitsbeschluss zum EU-U.S. Data Privacy Framework, im Übrigen EU-Standardvertragsklauseln.";
  if (t.ga4) li.push(html`<li><b>Google Analytics 4</b> (Statistik): Google Ireland Limited, Irland. Wertet aus, wie der Shop genutzt wird (aufgerufene Seiten, Geräteart, ungefährer Ort, Herkunft des Besuchs, Käufe als Betrag). Setzt Cookies (_ga, bis zu 2 Jahre). IP-Adressen werden von Google in der EU gekürzt. ${usa}</li>`);
  if (t.gads) li.push(html`<li><b>Google Ads</b> (Marketing): Google Ireland Limited, Irland. Misst, ob ein Kauf nach einem Klick auf unsere Google-Anzeige erfolgt ist (Conversion), und kann dir unsere Anzeigen später erneut zeigen. Setzt Cookies (_gcl_*, bis zu 90 Tage). ${usa}</li>`);
  if (t.meta) li.push(html`<li><b>Meta-Pixel</b> (Marketing): Meta Platforms Ireland Limited, Irland. Misst den Erfolg unserer Anzeigen auf Facebook und Instagram und bildet Zielgruppen. Setzt Cookies (_fbp, bis zu 90 Tage). Für die Erhebung sind wir mit Meta gemeinsam verantwortlich (Art. 26 DSGVO). ${usa}</li>`);
  if (t.tiktok) li.push(html`<li><b>TikTok-Pixel</b> (Marketing): TikTok Technology Limited, Irland. Misst den Erfolg unserer Anzeigen auf TikTok. Setzt Cookies (_ttp, bis zu 13 Monate). Eine Übermittlung in Drittländer (u.&nbsp;a. USA, Singapur) ist möglich; Grundlage sind EU-Standardvertragsklauseln.</li>`);
  return html`<p><b>Werkzeuge, die nur mit deiner Einwilligung laden:</b> Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG). Wir übermitteln dabei keine Namen, E-Mail-Adressen oder Bestellnummern. Beim Kauf senden wir nur Betrag und Währung, an Google zusätzlich einen aus der Bestellnummer errechneten Prüfwert, damit ein Kauf nur einmal gezählt wird.</p>${li.length ? html`<ul>${li}</ul>` : ""}`;
}

// Datenschutz: eigener Abschnitt, sobald Nummer oder Sprach-Knopf eingerichtet sind (PHN verschiebt die Nummern der folgenden Abschnitte)
const voicePrivacy = cfg => PHN(cfg) ? html`<h2>5. KI-Telefonassistent${cfg.voice ? " und Sprachanruf im Browser" : ""}</h2>
<p>${cfg.phone ? html`Unter unserer Rufnummer ${cfg.phone.show}` : "Über unsere Rufnummer"}${cfg.voice ? " und über den Knopf „Mit KI sprechen“ auf dieser Website" : ""} nimmt ein KI-Assistent Anrufe entgegen. Ihn betreibt die IONOS SE, Elgendorfer Str. 57, 56410 Montabaur, in unserem Auftrag (Auftragsverarbeitung nach Art. 28 DSGVO). Zu Beginn jedes Gesprächs sagt der Assistent, dass du mit einer KI sprichst.</p>
<ul>
<li><b>Welche Daten:</b> der Inhalt des Gesprächs (Sprache und der daraus erstellte Text), Verbindungsdaten wie Rufnummer, Datum, Uhrzeit und Dauer sowie die Angaben, die du freiwillig machst, etwa Name, E-Mail-Adresse oder Bestellnummer.${cfg.voice ? " Beim Sprachanruf im Browser außerdem technische Daten wie deine IP-Adresse." : ""}</li>
<li><b>Zweck und Rechtsgrundlage:</b> Entgegennahme, Weitergabe und Beantwortung deines Anliegens, also Vertragsanbahnung und -durchführung (Art. 6 Abs. 1 lit. b DSGVO), sowie unser berechtigtes Interesse an einer jederzeit erreichbaren und effizienten Kommunikation (Art. 6 Abs. 1 lit. f DSGVO).${cfg.voice ? " Das Skript von IONOS für den Sprachanruf im Browser laden wir erst, wenn du ausdrücklich zustimmst (§ 25 Abs. 1 TDDDG, Art. 6 Abs. 1 lit. a DSGVO); vorher werden keine Daten an IONOS übertragen. Dabei kann IONOS eigene Cookies oder lokalen Speicher verwenden." : ""}</li>
<li><b>Aufzeichnung und Zusammenfassung:</b> Das Gespräch wird zur Bearbeitung in Text umgewandelt, wir erhalten eine Zusammenfassung per E-Mail. Du kannst das Gespräch jederzeit beenden und uns stattdessen schreiben. Eine automatisierte Entscheidung im Sinne von Art. 22 DSGVO findet nicht statt.</li>
<li><b>Dienstleister und Übermittlung in Drittländer:</b> IONOS setzt für Hosting, Spracherkennung und Sprachverarbeitung weitere Dienstleister ein; dabei kann eine Übermittlung in die USA stattfinden. Grundlage ist der Angemessenheitsbeschluss zum EU-U.S. Data Privacy Framework, soweit der Empfänger danach zertifiziert ist, im Übrigen EU-Standardvertragsklauseln. IONOS kann pseudonymisierte Daten zur Verbesserung der Sprachverarbeitung nutzen.</li>
<li><b>Speicherdauer:</b> Wir speichern die Daten nur so lange, wie es für die Bearbeitung deines Anliegens nötig ist, danach werden sie gelöscht oder anonymisiert, soweit keine gesetzliche Aufbewahrungspflicht besteht.</li>
</ul>` : "";
// VOM INHABER ZU PRÜFEN (Hinweis aus dem bisherigen Shop): Auftragsverarbeitungsvertrag (AVV) mit IONOS im IONOS-Konto
// abschließen und die Liste der Unterauftragsverarbeiter im IONOS-Hilfe-Center gegen diesen Abschnitt prüfen.

// ---- Preise und Gebühren: übersetzbar (t), wie im bisherigen Shop ----
function preise(cfg, t) {
  const f = FEEC(cfg), fee = f ? money(f / 100) : "", rule = feeRule(cfg, t);
  return html`
<h2>1. ${t("Guthaben und Gutscheine")}</h2>
<p>${t("Guthaben und Gutscheine mit Euro-Wert kosten genau ihren Wert: Eine Steam-Karte über 20 € kostet 20 €. Karten in Schweizer Franken rechnen wir zu einem festen Kurs in Euro um; den Euro-Preis siehst du beim Produkt.")}</p>
<h2>2. ${t("Spiele-Keys")}</h2>
<p>${t("Spiele-Keys kosten höchstens so viel wie im offiziellen Store des Herstellers (PlayStation Store, Steam, Nintendo eShop, Xbox Store). Bei einzelnen Spielen sind wir günstiger, passend zum aktuellen Marktpreis. Den genauen Preis siehst du beim Produkt.")}</p>
<h2>3. ${t("Servicegebühr")}</h2>
<p>${f ? (rule ? t("Pro Bestellung berechnen wir eine Servicegebühr, egal wie viele Produkte du bestellst. Ihre Höhe richtet sich nach dem Warenwert der Bestellung: {0}. Sie deckt Bereitstellung, Kundenservice und Zahlungsabwicklung. Den genauen Betrag siehst du im Warenkorb, vor dem Bezahlen und auf der Rechnung als eigene Zeile.", rule) : t("Pro Bestellung berechnen wir eine Servicegebühr von {0}, egal wie viele Produkte du bestellst. Sie deckt Bereitstellung, Kundenservice und Zahlungsabwicklung. Sie steht bei jedem Preis, im Warenkorb und auf der Rechnung als eigene Zeile.", fee)) : t("Wir berechnen keine Servicegebühr.")}</p>
<h2>4. ${t("Zahlungsarten")}</h2>
<p>${t("Alle Zahlungsarten kosten dasselbe: Es gibt keinen Aufschlag für Karte, Apple Pay, Google Pay, PayPal, Klarna oder andere Zahlungsarten.")}</p>
<h2>5. ${t("Rabatte")}</h2>
<p>${t("Neukundinnen und Neukunden bekommen mit dem Code START5 einmalig 5 % auf den ersten Kauf. Zeitlich begrenzte Aktionen kennzeichnen wir beim Produkt, mit dem niedrigsten Preis der letzten 30 Tage als Vergleich.")}</p>
<h2>6. ${t("Rechnung")}</h2>
<p>${t("Zu jeder Bestellung bekommst du eine Rechnung per E-Mail. Du findest sie auch auf deiner Bestellseite.")}</p>`;
}

// ---- AGB ----
const agb = cfg => html`
<h2>1. Geltungsbereich und Anbieter</h2>
<p>Diese AGB gelten für alle Bestellungen über den Onlineshop instantcodes${cfg.site ? ` (${cfg.site})` : ""}. Anbieter und Vertragspartner ist der im <a href="${IMP}">Impressum</a> genannte Betreiber. Abweichende Bedingungen des Kunden gelten nicht.</p>
<h2>2. Angebot</h2>
<p>Wir verkaufen digitale Produkte: Guthaben- und Geschenkkarten-Codes, Spiele-Keys sowie Handy-Guthaben (Aufladungen). Die Codes stammen von autorisierten Distributoren. Die Einlösung erfolgt ausschließlich beim jeweiligen Herausgeber (z.&nbsp;B. Apple, Google, Sony, Valve, Netzbetreiber) nach dessen Bedingungen. Regionale Beschränkungen sind in der Produktbeschreibung angegeben.</p>
<h2>3. Vertragsschluss</h2>
<p>Die Darstellung im Shop ist kein bindendes Angebot. Mit Klick auf den Bezahl-Button gibst du ein verbindliches Angebot ab. Der Vertrag kommt zustande, wenn wir die Bestellung per E-Mail bestätigen oder den Code ausliefern. Vertragssprache ist Deutsch.</p>
<h2>4. Preise und Zahlung</h2>
<p>Alle Preise sind Endpreise in Euro inklusive der gesetzlichen Mehrwertsteuer. ${feeTxt(cfg) ? (feeRule(cfg) ? `Pro Bestellung fällt zusätzlich eine Servicegebühr an, deren Höhe sich nach dem Warenwert der Bestellung richtet (${feeRule(cfg)}). Sie wird im Warenkorb und vor Abschluss der Bestellung ausgewiesen und ist im Gesamtpreis enthalten. ` : `Pro Bestellung fällt zusätzlich eine Servicegebühr von ${feeTxt(cfg)} an, die im Warenkorb und vor Abschluss der Bestellung ausgewiesen und im Gesamtpreis enthalten ist. `) : "Eine Servicegebühr fällt nicht an. "}Versandkosten fallen nicht an. Die Zahlung erfolgt über unseren Zahlungsdienstleister Stripe mit den im Bestellvorgang angezeigten Zahlungsarten (z.&nbsp;B. Kreditkarte, Apple Pay, Google Pay). Der Betrag wird bei der Bestellung belastet.</p>
<h2>5. Lieferung</h2>
<p>Codes werden nach Zahlungseingang per E-Mail und in deinem Kundenkonto bereitgestellt, in der Regel innerhalb weniger Minuten. Aufladungen werden direkt auf die angegebene Rufnummer gebucht. Zum Schutz vor Betrug können einzelne Bestellungen manuell geprüft werden. Das kann bis zu 24 Stunden dauern. Ist eine Lieferung nicht möglich, erstatten wir den vollen Betrag.</p>
<h2>6. Abos (Pro, Premium, Max)</h2>
<p><b>6.1 Leistung.</b> Mit einem Abo bekommst du jeden Abo-Monat ein Paket mit digitalen Codes (Guthaben- und Abo-Codes für die auf der <a href="/abo">Abo-Seite</a> genannten Dienste). Welche Codes mit welchem Nennwert enthalten sind, steht auf der Abo-Seite und in der Bestätigung nach dem Abschluss. Codes, die länger als einen Monat gelten, liefern wir in passenden Abständen, zum Beispiel alle drei Monate. Ist ein Code dauerhaft nicht lieferbar, dürfen wir ihn durch einen gleichwertigen Code ersetzen; der Nennwert des Monatspakets sinkt dadurch nicht. Über Änderungen am Paket informieren wir dich vorab per E-Mail.</p>
<p><b>6.2 Preise und Abbuchung.</b> Pro kostet 30&nbsp;€ pro Monat, Premium 50&nbsp;€ für drei Monate und Max 80&nbsp;€ für sechs Monate. Das sind Endpreise; eine Servicegebühr fällt bei Abos nicht an. Der Preis wird zu Beginn jeder Laufzeit im Voraus über Stripe von der beim Abschluss gewählten Zahlungsart abgebucht. Die erste Laufzeit beginnt mit der Zahlung.</p>
<p><b>6.3 Laufzeit und Verlängerung.</b> Die erste Laufzeit beträgt bei Pro einen Monat, bei Premium drei Monate und bei Max sechs Monate. Kündigst du nicht, verlängert sich das Abo automatisch um die gleiche Laufzeit. Der Preis der neuen Laufzeit wird zu deren Beginn abgebucht.</p>
<p><b>6.4 Kündigung.</b> Pro kannst du jederzeit zum Ende des bezahlten Monats kündigen. Premium und Max kannst du frühestens zum Ende der ersten Laufzeit kündigen. Nach einer Verlängerung kannst du jederzeit mit einer Frist von einem Monat kündigen; spätestens endet das Abo dann mit Ablauf der bezahlten Laufzeit. Du kannst auch einen späteren Termin wählen. Das Recht zur außerordentlichen Kündigung aus wichtigem Grund bleibt unberührt. Kündigen kannst du ohne Anmeldung über <a href="/kuendigen">Verträge hier kündigen</a>, in deinem Kundenkonto unter Abos oder per E-Mail an <a href="mailto:${SUP(cfg)}">${SUP(cfg)}</a>. Du bekommst sofort eine Bestätigung mit Eingangszeitpunkt und Vertragsende.</p>
<p><b>6.5 Anteilige Erstattung.</b> Endet ein Abo vor dem Ende der bezahlten Laufzeit, zum Beispiel nach einer Verlängerung oder aus wichtigem Grund, erstatten wir für jeden Abo-Monat, der erst nach dem Vertragsende beginnen würde und deshalb nicht mehr geliefert wird, den entsprechenden Anteil des Preises über deine ursprüngliche Zahlungsart. Bereits begonnene und gelieferte Monate werden nicht erstattet.</p>
<p><b>6.6 Lieferung.</b> Ein Abo-Monat beginnt jeweils am Kalendertag des Abschlusses. Zu Beginn jedes Abo-Monats stellen wir das Paket zusammen und prüfen es zum Schutz vor Missbrauch vor dem Versand. Das dauert in der Regel wenige Stunden, an Wochenenden und Feiertagen auch länger. Die Codes bekommst du per E-Mail; sie stehen außerdem in deiner Abo-Übersicht. Solange eine fällige Zahlung offen ist, pausieren die Lieferungen.</p>
<p><b>6.7 Persönliche Nutzung.</b> Die Codes sind für deinen persönlichen Gebrauch bestimmt; ein gewerblicher Weiterverkauf ist nicht erlaubt. Bei konkreten Anhaltspunkten für Missbrauch, etwa Weiterverkauf oder Zahlungsbetrug, dürfen wir einzelne Lieferungen zurückhalten und das Abo aus wichtigem Grund kündigen. Bezahlte, nicht gelieferte Monate erstatten wir dann.</p>
<p><b>6.8 Einlösung.</b> Du löst die Codes in deinem eigenen Konto beim jeweiligen Dienst nach dessen Bedingungen ein. Wie lange ein Code dein Abo beim Dienst abdeckt, hängt von deinem dortigen Tarif ab; Restguthaben bleibt beim Dienst. Amazon-Guthaben gilt für Einkäufe auf Amazon.de, nicht für die Prime-Mitgliedschaft.</p>
<p><b>6.9 Zahlungsprobleme.</b> Schlägt eine Abbuchung fehl, versucht unser Zahlungsdienstleister sie in den folgenden Tagen erneut, und du bekommst eine E-Mail mit einem Link zum Bezahlen. Bleibt die Zahlung aus, endet das Abo.</p>
<p><b>6.10 Widerruf.</b> Es gilt Abschnitt 8 und die <a href="/widerruf">Widerrufsbelehrung</a>. Beim Abo erlischt das Widerrufsrecht mit der ersten Lieferung von Codes, wenn du beim Abschluss ausdrücklich zugestimmt hast, dass wir vor Ablauf der Widerrufsfrist liefern, und bestätigt hast, dass du damit dein Widerrufsrecht verlierst. Bis zur ersten Lieferung kannst du widerrufen und bekommst den vollen Betrag zurück.</p>
<h2>7. Pflichten des Kunden</h2>
<p>Du bist für die Richtigkeit der E-Mail-Adresse und Rufnummer verantwortlich. Für Aufladungen auf eine falsch angegebene Nummer können wir keinen Ersatz leisten, wenn die Buchung bereits erfolgt ist. Codes sind wie Bargeld zu behandeln und nicht an Dritte weiterzugeben, die du nicht kennst.</p>
<h2>8. Widerrufsrecht</h2>
<p>Verbrauchern steht ein Widerrufsrecht nach Maßgabe der <a href="/widerruf">Widerrufsbelehrung</a> zu. Bei digitalen Inhalten erlischt es, wenn du der sofortigen Ausführung ausdrücklich zugestimmt und deine Kenntnis vom Verlust des Widerrufsrechts bestätigt hast.</p>
<h2>9. Gewährleistung</h2>
<p>Es gilt das gesetzliche Mängelhaftungsrecht. Ist ein gelieferter Code nicht einlösbar, melde dich bitte unter <a href="mailto:${SUP(cfg)}">${SUP(cfg)}</a> mit Bestellnummer und, wenn möglich, einem Screenshot der Fehlermeldung. Wir prüfen den Fall beim Distributor und liefern Ersatz oder erstatten den Kaufpreis.</p>
<h2>10. Haftung</h2>
<p>Wir haften unbeschränkt bei Vorsatz, grober Fahrlässigkeit und bei Verletzung von Leben, Körper oder Gesundheit. Bei leicht fahrlässiger Verletzung wesentlicher Vertragspflichten ist die Haftung auf den vorhersehbaren, vertragstypischen Schaden begrenzt. Im Übrigen ist die Haftung ausgeschlossen.</p>
<h2>11. Streitbeilegung</h2>
<p>Wir sind nicht verpflichtet und nicht bereit, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.</p>
<h2>12. Schlussbestimmungen</h2>
<p>Es gilt deutsches Recht unter Ausschluss des UN-Kaufrechts. Bei Verbrauchern gilt diese Rechtswahl nur, soweit dadurch nicht der Schutz zwingender Bestimmungen des Staates entzogen wird, in dem der Verbraucher seinen gewöhnlichen Aufenthalt hat.</p>`;

// ---- Widerrufsbelehrung ----
const widerruf = cfg => html`
<h2>Widerrufsrecht</h2>
<p>Du hast das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsschlusses.</p>
<p>Um dein Widerrufsrecht auszuüben, musst du uns (Kontaktdaten siehe <a href="${IMP}">Impressum</a>, E-Mail: <a href="mailto:${SUP(cfg)}">${SUP(cfg)}</a>) mittels einer eindeutigen Erklärung (z.&nbsp;B. per E-Mail) über deinen Entschluss, diesen Vertrag zu widerrufen, informieren. Du kannst dafür das unten stehende Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist. Zur Wahrung der Frist reicht es aus, dass du die Mitteilung vor Ablauf der Widerrufsfrist absendest.</p>
<h2>Folgen des Widerrufs</h2>
<p>Wenn du diesen Vertrag widerrufst, haben wir dir alle Zahlungen, die wir von dir erhalten haben, unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über deinen Widerruf bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das du bei der ursprünglichen Transaktion eingesetzt hast, es sei denn, mit dir wurde ausdrücklich etwas anderes vereinbart. In keinem Fall werden dir wegen dieser Rückzahlung Entgelte berechnet.</p>
<h2>Vorzeitiges Erlöschen des Widerrufsrechts</h2>
<p>Das Widerrufsrecht erlischt bei Verträgen über die Bereitstellung von nicht auf einem körperlichen Datenträger befindlichen digitalen Inhalten (z.&nbsp;B. Codes und Keys), wenn wir mit der Ausführung des Vertrags begonnen haben, nachdem du ausdrücklich zugestimmt hast, dass wir vor Ablauf der Widerrufsfrist mit der Ausführung beginnen, du deine Kenntnis davon bestätigt hast, dass du durch deine Zustimmung mit Beginn der Ausführung dein Widerrufsrecht verlierst, und wir dir eine Bestätigung des Vertrags zur Verfügung gestellt haben (§ 356 Abs. 5 BGB). Bei Dienstleistungen wie Handy-Aufladungen erlischt das Widerrufsrecht, wenn die Leistung vollständig erbracht wurde und du vorher ausdrücklich zugestimmt hast (§ 356 Abs. 4 BGB).</p>
<p>Bei Abos beginnt die Ausführung mit der ersten Lieferung von Codes. Hast du beim Abschluss zugestimmt, dass wir vor Ablauf der Widerrufsfrist liefern, und bestätigt, dass du dadurch dein Widerrufsrecht verlierst, erlischt es mit dieser ersten Lieferung. Bis dahin kannst du widerrufen; wir erstatten dann den vollen Betrag. Kündigen kannst du das Abo unabhängig davon jederzeit nach den AGB über <a href="/kuendigen">Verträge hier kündigen</a>.</p>
<h2>Muster-Widerrufsformular</h2>
<p class="lgl-muted">(Wenn du den Vertrag widerrufen willst, fülle bitte dieses Formular aus und sende es zurück.)</p>
<p class="lgl-form">An: Betreiber laut Impressum, E-Mail: ${SUP(cfg)}<br>Hiermit widerrufe(n) ich/wir den von mir/uns abgeschlossenen Vertrag über den Kauf der folgenden Waren / die Erbringung der folgenden Dienstleistung:<br>Bestellnummer: ____________<br>Bestellt am: ____________<br>Name des/der Verbraucher(s): ____________<br>Anschrift des/der Verbraucher(s): ____________<br>Unterschrift (nur bei Mitteilung auf Papier)<br>Datum</p>`;

// ---- Datenschutzerklärung ----
const datenschutz = cfg => html`
<h2>1. Verantwortlicher</h2>
<p>Verantwortlich für die Datenverarbeitung auf dieser Website ist der im <a href="${IMP}">Impressum</a> genannte Betreiber. Fragen zum Datenschutz: <a href="mailto:${SUP(cfg)}">${SUP(cfg)}</a>.</p>
<h2>2. Welche Daten wir verarbeiten</h2>
<ul>
<li><b>Bestellungen:</b> E-Mail-Adresse, Vor- und Nachname sowie Land (für Rechnung und Bestellung), bestellte Produkte, Beträge, Zeitpunkte, bei Aufladungen die Rufnummer, bei Geschenken Name und E-Mail des Empfängers sowie die Nachricht. Rechtsgrundlage: Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO).</li>
<li><b>Kundenkonto:</b> Name, E-Mail, verschlüsseltes Passwort, gespeicherte Rufnummern. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.</li>
<li><b>Server-Logs:</b> IP-Adresse, Zeitpunkt, aufgerufene Seite, Browser. Zur Sicherheit und Fehlersuche, Speicherung höchstens 30 Tage. Rechtsgrundlage: berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO).</li>
<li><b>Betrugsprüfung:</b> Zahlungs- und Risikodaten von Stripe, um Missbrauch zu verhindern. Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO.</li>
<li><b>Produktempfehlungen:</b> Nach einem Kauf schicken wir dir in der Liefer-E-Mail und gelegentlich in eigenen E-Mails Empfehlungen zu ähnlichen Produkten aus unserem Sortiment (§ 7 Abs. 3 UWG); darauf weisen wir an der Kasse hin. Du kannst dem jederzeit über den Link in jeder E-Mail oder per Nachricht an uns widersprechen. Rechtsgrundlage: berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO).</li>
<li><b>Newsletter:</b> Nur mit deiner Einwilligung und erst nach Bestätigung über den Link in unserer E-Mail (Double-Opt-in). Wir speichern deine E-Mail-Adresse, Zeitpunkt und Quelle der Anmeldung und der Bestätigung sowie einen Hashwert der IP-Adresse als Nachweis. Abmelden kannst du dich jederzeit über den Link in jeder E-Mail, im Konto oder per Nachricht an uns. Rechtsgrundlage: Einwilligung (Art. 6 Abs. 1 lit. a DSGVO, § 7 Abs. 2 UWG); Nachweis: Art. 6 Abs. 1 lit. c DSGVO.</li>
${SOCIAL ? html`<li><b>Bewertungsanfrage:</b> Nur wenn du im Konto oder auf der Bestellseite zugestimmt hast, fragen wir dich einige Tage nach der Lieferung einmal per E-Mail nach deiner Meinung. Widerruf jederzeit über den Link in der E-Mail oder im Konto. Rechtsgrundlage: Einwilligung (Art. 6 Abs. 1 lit. a DSGVO).</li>
<li><b>Bewertungen:</b> Name, Sterne und Text, die du freiwillig nach einer Bestellung abgibst. Rechtsgrundlage: Einwilligung (Art. 6 Abs. 1 lit. a DSGVO).</li>` : html`<li><b>Frühere Bewertungen:</b> Bewertungen, die vor dem 29.11.2026 freiwillig abgegeben wurden (Name, Sterne, Text), speichern wir weiter, zeigen sie aber nicht mehr an und fragen nicht mehr nach Bewertungen. Auf Wunsch löschen wir sie – eine E-Mail an uns genügt. Rechtsgrundlage: deine damalige Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), widerrufbar jederzeit.</li>`}
<li><b>Abos:</b> Name, E-Mail-Adresse, gewählter Plan, Zahlungs- und Laufzeitdaten von Stripe, gelieferte Codes sowie Kündigungserklärungen mit Eingangszeitpunkt. Rechtsgrundlage: Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO) und gesetzliche Nachweispflichten (Art. 6 Abs. 1 lit. c DSGVO).</li>
</ul>
<h2>3. Dienstleister</h2>
<ul>
<li><b>Hosting:</b> Railway Corporation, USA. Die Server und die Datenbank stehen in der EU (Niederlande). Grundlage für etwaige Übermittlungen in die USA: EU-Standardvertragsklauseln.</li>
<li><b>Zahlung:</b> Stripe Payments Europe Ltd., Irland. Stripe verarbeitet deine Zahlungsdaten (z.&nbsp;B. Karte, Apple Pay, Google Pay) selbst; wir erhalten keine vollständigen Kartendaten. Stripe kann zur Betrugsprävention Daten an Stripe Inc., USA übermitteln (EU-U.S. Data Privacy Framework). Datenschutz: stripe.com/de/privacy.</li>
<li><b>E-Mail-Versand:</b> Resend (Plus Five Five, Inc.), USA, für Bestellbestätigungen, Codes und Konto-E-Mails. Grundlage: EU-Standardvertragsklauseln.</li>
<li><b>Bezug von Codes und Aufladungen:</b> Reloadly Inc., USA. Für Handy-Aufladungen übermitteln wir die Rufnummer und den Betrag, für Codes nur Produkt und Menge, keine Kundendaten. Grundlage: Art. 6 Abs. 1 lit. b DSGVO und EU-Standardvertragsklauseln.</li>
<li><b>Domain und E-Mail-Postfach:</b> IONOS SE, Deutschland.</li>
${xaPrivacy(cfg)}
${cfg.trustpilot && cfg.trustpilot.widget ? html`<li><b>Trustpilot:</b> Trustpilot A/S, Dänemark. Das Bewertungs-Widget lädt nur nach deiner Einwilligung im Cookie-Banner.</li>` : ""}
</ul>
<h2>4. Chat mit der KI-Beraterin (Anthropic)</h2>
<p>Im Shop kannst du dich im Chat von einer digitalen Beraterin unterstützen lassen. Ihre Antworten erzeugt ein KI-Modell der Anthropic PBC, USA. Dafür übermitteln wir Daten an Anthropic, und zwar nur, wenn du den Chat nutzt, also eine Nachricht schickst oder einen Vorschlag der Beraterin annimmst. Ohne Nutzung des Chats geht nichts an Anthropic.</p>
<ul>
<li><b>Welche Daten:</b> deine Chat-Nachrichten und die Shop-Daten, die für die Beratung nötig sind: zuletzt angesehene Produkte, der Inhalt deines Warenkorbs und die gewählten Beträge. Zahlungsdaten übermitteln wir nicht. Bitte gib im Chat keine Codes, Passwörter oder Zahlungsdaten ein.</li>
<li><b>Zweck und Rechtsgrundlage:</b> Beantwortung deiner Fragen und Hilfe bei der Auswahl, also Durchführung vorvertraglicher Maßnahmen und Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO), sowie unser berechtigtes Interesse an einer schnellen und hilfreichen Beratung (Art. 6 Abs. 1 lit. f DSGVO).</li>
<li><b>Übermittlung in die USA:</b> Anthropic verarbeitet die Daten in den USA. Grundlage ist der Angemessenheitsbeschluss der EU-Kommission zum EU-U.S. Data Privacy Framework, soweit Anthropic danach zertifiziert ist, im Übrigen EU-Standardvertragsklauseln (Art. 46 Abs. 2 lit. c DSGVO).</li>
<li><b>Speicherung bei uns:</b> Den Chatverlauf (deine Nachrichten und die Antworten) speichern wir 30 Tage, um Fragen nachvollziehen, Fehler der Beraterin erkennen und den Service verbessern zu können (berechtigtes Interesse, Art. 6 Abs. 1 lit. f DSGVO). Bist du angemeldet, ordnen wir den Verlauf deinem Kundenkonto zu, sonst nur einer zufälligen Sitzungsnummer. E-Mail-Adressen, Telefonnummern, lange Zahlen und code-artige Zeichenfolgen ersetzen wir vor dem Speichern. Danach wird der Verlauf automatisch gelöscht.</li>
<li><b>Widerspruch:</b> Du kannst den Shop vollständig ohne Chat nutzen. Einer Verarbeitung auf Grundlage berechtigter Interessen kannst du jederzeit widersprechen (siehe Abschnitt ${7 + PHN(cfg)}).</li>
</ul>
<p><b>E-Mails an unseren Kundenservice:</b> Wenn du uns per E-Mail schreibst, wertet ein KI-Modell der Anthropic PBC, USA, deine Nachricht aus und schlägt eine Antwort vor; einfache Fragen (etwa zum Lieferstand) beantwortet es direkt, alles andere bearbeitet ein Mensch. Dafür übermitteln wir deine Nachricht, deinen Namen, deine E-Mail-Adresse und die Angaben zu deinen Bestellungen bei uns (Status, Produkte, Beträge – keine Codes und keine Zahlungsdaten). Zweck und Rechtsgrundlage: Bearbeitung deiner Anfrage und Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO) sowie unser berechtigtes Interesse an schnellen Antworten (Art. 6 Abs. 1 lit. f DSGVO). Für die Übermittlung in die USA gilt das oben Gesagte. Anfragen und Antworten speichern wir bis zu 12 Monate, um den Vorgang nachvollziehen zu können. Du kannst jederzeit verlangen, dass sich ein Mensch um deine Anfrage kümmert.</p>
${voicePrivacy(cfg)}
<h2>${5 + PHN(cfg)}. Cookies und lokaler Speicher</h2>
<p><b>Notwendig:</b> Wir verwenden technisch notwendige Cookies und lokalen Speicher für Anmeldung, Warenkorb, Spracheinstellungen und die sichere Zahlung (§ 25 Abs. 2 TDDDG). Die Stripe-Zahlungsfelder setzen eigene, für die Betrugsprävention notwendige Cookies. Seitenaufrufe zählen wir ohne Cookies und ohne Kennung; Besucher lassen sich damit nicht über mehrere Tage wiedererkennen.</p>
<p><b>Statistik, nur mit deiner Einwilligung:</b> Wenn du im Cookie-Fenster „Statistik“ erlaubst (einzeln über „Auswahl anpassen“ oder mit „Alle erlauben“), speichert dein Browser eine zufällige Kennung im lokalen Speicher. Damit erkennen wir, dass mehrere Besuche vom selben Gerät stammen, und werten aus: besuchte Seiten und angesehene Produkte, von welcher Website oder Kampagne du gekommen bist, Geräteart, ob etwas in den Warenkorb gelegt und ob gekauft wurde, sowie den Kaufbetrag. Wir speichern dabei weder deinen Namen noch deine E-Mail-Adresse noch deine IP-Adresse und geben die Daten nicht an Dritte weiter; es gibt keine Werbung und keine Profile für Werbezwecke. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG). Die Daten werden nach 180 Tagen gelöscht.</p>
${trkPrivacy(cfg)}
<p><b>Widerruf:</b> Du kannst deine Einwilligung jederzeit über <button type="button" class="lgl-lnk" data-consent-open>Cookie-Einstellungen</button> im Fuß jeder Seite widerrufen. Dann löschen wir die Kennung in deinem Browser und die dazu gespeicherten Statistikdaten${cfg.track ? ", und die Cookies der genannten Werkzeuge werden entfernt" : ""}.</p>
<h2>${6 + PHN(cfg)}. Speicherdauer</h2>
<p>Bestell- und Rechnungsdaten bewahren wir wegen gesetzlicher Aufbewahrungspflichten bis zu 10 Jahre auf (§ 147 AO, § 257 HGB). Kontodaten löschen wir, wenn du dein Konto löschst, soweit keine Aufbewahrungspflicht besteht.</p>
<h2>${7 + PHN(cfg)}. Deine Rechte</h2>
<p>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 15–21 DSGVO). Eine Einwilligung kannst du jederzeit widerrufen. Schreib uns dazu an <a href="mailto:${SUP(cfg)}">${SUP(cfg)}</a>. Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren.</p>
<h2>${8 + PHN(cfg)}. Sicherheit</h2>
<p>Alle Verbindungen sind per TLS verschlüsselt. Gekaufte Codes speichern wir verschlüsselt. Passwörter werden nur als sicherer Hash gespeichert.</p>`;

// ---- Impressum: Anbieter, Anschrift, E-Mail (die E-Mail-Adresse verlangt § 5 DDG für die schnelle Kontaktaufnahme) ----
export const imprint = (cfg, t) => html`<p><b>Instantcodes – Ekrem Dinler</b><br>c/o Online-Impressum 11678<br>Europaring 90<br>53757 Sankt Augustin</p><p>${t("E-Mail:")} <a href="mailto:${SUP(cfg)}">${SUP(cfg)}</a></p>`;

// Überschrift, Text (HTML) und ob der Text übersetzt wird. title = Überschrift auf der Seite wie bisher.
export const DOCS = {
  preise: { title: "Preise und Gebühren", german: false, body: preise },
  agb: { title: "Allgemeine Geschäftsbedingungen", german: true, body: agb },
  widerruf: { title: "Widerrufsbelehrung", german: true, body: widerruf },
  datenschutz: { title: "Datenschutzerklärung", german: true, body: datenschutz },
};

// Abschnitte nummerieren und als Inhaltsverzeichnis sammeln – wie im bisherigen Shop (id „agb-1“ …).
export function withToc(id, body) {
  const toc = [];
  let n = 0;
  const out = String(body).replace(/<h2>([\s\S]*?)<\/h2>/g, (m, h) => { const a = `${id}-${++n}`; toc.push([a, h.replace(/<[^>]+>/g, "")]); return `<h2 id="${a}" tabindex="-1">${h}</h2>`; });
  return { html: raw(out), toc };
}
