# Durak in Erfurt

Privates Online-Kartenspiel (Durak, Weiterschiebe-Variante) für Freunde, im Stil einer urigen Erfurter Kneipe.

- **Einrichtung und Bedienung:** siehe [ANLEITUNG.md](ANLEITUNG.md)
- **Technik:** statische Seite (GitHub Pages) + Firebase Realtime Database (Europa), anonyme Anmeldung.
  Kein Build-Schritt nötig.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `index.html`, `css/style.css` | Seite und Kneipen-Optik |
| `js/game.js` | Spielregeln (ohne Firebase, testbar) |
| `js/host.js` | Schiedsrichter im Browser des Gastgebers |
| `js/net.js` | Firebase: Anmeldung, Zimmer, Plätze, Anwesenheit |
| `js/main.js`, `js/cards.js` | Oberfläche, Bedienung, Kartenflüge |
| `js/config.js` | Versionsnummer und Firebase-Daten |
| `firebase/database.rules.json` | Sicherheitsregeln (in der Firebase-Konsole einfügen) |
| `dev/` | Tests (Regel-Simulation, Browser-Test mit Emulator) |

## Tests (für Entwickler)

```bash
cd dev && npm install
node sim.test.mjs                 # 3000 Zufallsspiele gegen die Regeln
node build-rules.mjs              # erzeugt firebase/database.rules.json
npx firebase emulators:start --only auth,database --project demo-durak   # im Hauptordner
node serve.mjs ..  &  node e2e.mjs 3   # Browser-Test mit 3 Spielern + Zuschauer
```
