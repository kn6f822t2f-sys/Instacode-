// Sätze, die die Skripte im Browser anzeigen (public/js). Die Seite liefert ihre Übersetzung mit, damit t("…") im
// Browser dieselbe Sprache spricht wie die Seite. Jede Datei in src/texts/ liefert eine Liste (export default [...]).
import { readdirSync } from "node:fs";

const load = f => import(`./texts/${f}`).catch(e => { console.error(`Texte aus texts/${f} nicht geladen:`, e.message); return null; });
const lists = await Promise.all(readdirSync(new URL("./texts/", import.meta.url)).filter(f => f.endsWith(".js")).sort().map(load));

export const CLIENT_TEXTS = [...new Set(lists.flatMap(m => (m && Array.isArray(m.default) ? m.default : [])))];
