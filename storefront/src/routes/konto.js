// Anmelden, Konto und Merkliste. Alle Seiten mit persönlichen Daten setzen selbst „nie speichern“ (ctx.noStore).
// Reiter des Kontos, die es hier nicht gibt (/konto/nummern, /konto/email), beantwortet weiter der Shop-Server.
import { login, password } from "../views/login.js";
import { account, passkeysPart } from "../views/account.js";
import { wishlist, wishCards } from "../views/wishlist.js";

export function register(pages, send) {
  pages.get("/login", send(login));
  pages.get("/verifizieren", send(login));
  pages.get("/passwort", send(password));
  pages.get("/konto", send(account));
  pages.get("/konto/:tab", send(account));
  pages.get("/merkliste", send(wishlist));
  // Bruchstücke für die Skripte
  pages.get("/_/konto/merkliste", send(wishCards));
  pages.get("/_/konto/passkeys", send(passkeysPart));
}
