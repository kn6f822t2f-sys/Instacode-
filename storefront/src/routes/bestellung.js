// Bestellseite /bestellung/<nummer> und ihr Nachsehen (/_/bestellung/<nummer>/stand).
// Beide tragen Codes und den Schlüssel der Bestellung: Die Ansichten setzen selbst „nie speichern“ und „kein Referrer“.
import { order, orderPoll } from "../views/order.js";

export function register(pages, send) {
  pages.get("/bestellung/:id", send(order));
  pages.get("/_/bestellung/:id/stand", send(orderPoll));
}
