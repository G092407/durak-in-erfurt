# Durak in Erfurt – Einrichtung Schritt für Schritt

Diese Anleitung brauchst du nur einmal. Danach läuft die Seite von allein.

## 1. Sicherheitsregeln in Firebase einfügen

Die Regeln sorgen dafür, dass niemand fremde Karten sehen kann und nur Leute mit dem Zugangscode hereinkommen.

1. [console.firebase.google.com](https://console.firebase.google.com) öffnen, Projekt **durak-in-erfurt** wählen.
2. Links **Build → Realtime Database**, oben der Reiter **Regeln**.
3. Alles im Textfeld löschen.
4. Den kompletten Inhalt der Datei [`firebase/database.rules.json`](firebase/database.rules.json) hineinkopieren
   (auf GitHub die Datei öffnen, oben rechts auf das Symbol „Copy raw file“ klicken).
5. **Veröffentlichen** klicken.

## 2. Website-Zugangscode festlegen

1. In der Realtime Database den Reiter **Daten** öffnen.
2. Mit der Maus über die oberste Zeile (die Datenbank-Adresse) fahren und auf **+** klicken.
3. Schlüssel: `config` eintragen, dann beim Wert nochmal auf **+** klicken.
4. Darunter Schlüssel: `accessCode`, Wert: dein geheimer Code, z. B. `Domplatz1742`
   (am einfachsten nur Buchstaben und Zahlen).
5. **Hinzufügen** klicken.

Ergebnis: `config → accessCode: "Domplatz1742"`.

**Code ändern?** Einfach den Wert hier überschreiben. Alle müssen dann beim nächsten Besuch den neuen Code eingeben.

## 3. Anonyme Anmeldung prüfen

**Build → Authentication → Sign-in method**: „Anonym“ muss auf **Aktiviert** stehen.

## 4. GitHub Pages einschalten

1. Im Repository auf GitHub: **Settings → Pages**.
2. Bei „Source“: **Deploy from a branch**, Branch **main**, Ordner **/ (root)**, **Save**.
3. Nach 1–2 Minuten steht oben die Adresse, z. B. `https://g092407.github.io/durak-in-erfurt/`.

## 5. Spielen

1. Adresse öffnen, Zugangscode eingeben, Spitznamen wählen.
2. **Neues Zimmer eröffnen**. Rechts steht der Zimmer-Code.
3. **Einladungslink kopieren** und an Freunde schicken.
4. Wenn 2 bis 6 Leute sitzen: **Spiel starten**.

## Bedienung

- **Angreifen:** Karte(n) gleichen Werts anklicken, dann auf den Tisch oder auf „Ausspielen“ klicken.
- **Verteidigen:** eigene Karte anklicken, dann die grün leuchtende Angriffskarte anklicken.
- **Weiterschieben:** Karte mit gleichem Wert anklicken, dann „Weiterschieben“.
- **Aufnehmen:** roter Knopf.
- **Bito / Fertig:** Wenn du nichts mehr nachlegen willst.
- **Aufziehen:** Wenn der Stapel leuchtet, auf den Stapel klicken (nach 30 Sekunden passiert es automatisch).

## Gut zu wissen

- Der Browser des **Gastgebers** (wer das Zimmer eröffnet) ist der Schiedsrichter: Er mischt und prüft jeden Zug.
  Technisch könnte ein sehr versierter Gastgeber deshalb alle Karten auslesen. Alle anderen sehen nur ihre eigene Hand.
- Ist jemand länger als **4 Minuten** weg, wird sein Platz frei. Passiert das mitten in der Runde,
  ist er der Durak dieser Runde (−1), die anderen bekommen keine Punkte.
  Ist der Gastgeber weg, übernimmt automatisch der nächste Spieler.
- Zimmer werden gelöscht, wenn der Letzte geht, spätestens nach 12 Stunden ohne Aktivität.

## Neue Version veröffentlichen

In `js/config.js` die Zeile `VERSION` hochzählen (z. B. `0.2.0`). Die Nummer steht unten links auf der Seite.
