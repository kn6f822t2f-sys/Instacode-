// Sätze, die die Skripte im Browser anzeigen (public/js). Die Seite liefert ihre Übersetzung mit, damit t("…") im
// Browser dieselbe Sprache spricht wie die Seite. Jede Datei in src/texts/ liefert eine Liste (export default [...]).
import { readdirSync } from "node:fs";

const lists = await Promise.all(readdirSync(new URL("./texts/", import.meta.url)).filter(f => f.endsWith(".js")).sort().map(f => import(`./texts/${f}`)));

export const CLIENT_TEXTS = [...new Set(lists.flatMap(m => m.default))];
