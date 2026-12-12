# VAULT-OS 95 veröffentlichen (Alpha)

Diese Anleitung erklärt Schritt für Schritt, wie die Vorschau als einfache Webseite online
geht. Sie richtet sich an Laien. Es gibt keinen Server und keine Datenbank, nur einen Ordner
mit Dateien. Ob, wann und wo veröffentlicht wird, entscheidet der Projektinhaber.

Stand: 12.12.2026 (Opus 5.5).

## 1. Den Ordner `out/` bauen

Du brauchst Node.js 22 und ein Terminal.

1. Öffne ein Terminal im Ordner `vault-os/web`.
2. Gib `npm ci` ein. Das lädt die festen Paketversionen aus `package-lock.json`.
3. Gib `npm run build` ein.
4. Danach liegt die fertige Seite im Ordner `vault-os/web/out/`. Er ist etwa 4 MB groß.

Zwei Einstellungen können vor dem Bauen nötig sein. Du setzt sie direkt vor den Befehl.

- **`VAULT_BASE_PATH`** brauchst du nur, wenn die Seite nicht an der obersten Stelle einer
  Adresse liegt, sondern in einem Unterordner. Das ist bei GitHub Pages in einem
  Projekt-Repository so, zum Beispiel `https://<name>.github.io/vault-os-demo/`. Dann
  baust du so:

  ```bash
  VAULT_BASE_PATH=/vault-os-demo npm run build
  ```

  Bei Netlify und Cloudflare liegt die Seite oben, dort bleibt `VAULT_BASE_PATH` leer.
- **`NEXT_PUBLIC_SITE_URL`** ist die volle Adresse der Seite, zum Beispiel
  `https://<name>.github.io` oder `https://<projekt>.netlify.app`. Link-Vorschauen in
  Messengern und sozialen Netzwerken brauchen eine vollständige Adresse für das
  Vorschaubild (`og-image.png`). Ohne diese Einstellung bleiben die Pfade relativ. Die
  Seite funktioniert dann trotzdem, nur die Vorschau zeigt eventuell kein Bild.

  ```bash
  NEXT_PUBLIC_SITE_URL=https://<name>.github.io VAULT_BASE_PATH=/vault-os-demo npm run build
  ```

  Die Adresse kennst du oft erst nach dem ersten Hochladen. Dann baust du einfach noch
  einmal mit der Adresse und lädst den Ordner erneut hoch.

So prüfst du den gebauten Ordner auf dem eigenen Rechner:

- `npm run start` zeigt `out/` unter `http://localhost:3000`.
- `npm run check:export` geht die Seite automatisch durch. Mit Unterordner heißt der Befehl
  `npm run check:export -- --base-path /vault-os-demo`.

## 2. Hochladen

**Stand der Oberflächen:** Die Schritte unten folgen den Anleitungen der Anbieter vom
Dezember 2026. Die Seiten selbst habe ich nicht angeklickt, Stand der Oberflächen nicht
geprüft. Heißt ein Knopf anders, such nach dem Wort in Klammern.

### Netlify Drop

1. Öffne `https://app.netlify.com/drop`.
2. Ziehe den Ordner `out` auf die Fläche zum Ablegen („Drop“).
3. Netlify zeigt danach eine Adresse, die auf `netlify.app` endet.
4. Ohne Anmeldung ist die Seite zuerst mit einem vorläufigen Passwort geschützt. Wer sich
   anmeldet oder ein Konto anlegt, übernimmt das Projekt („claim“), dann fällt das Passwort
   weg.
5. Für eine neue Fassung öffnest du das Projekt und ziehst den neuen Ordner `out` in den
   Bereich unter „Production deploys“.

Quelle: [Netlify Drop quickstart](https://docs.netlify.com/start/quickstarts/netlify-drop-quickstart/).

### Cloudflare Pages

Du brauchst ein Cloudflare-Konto.

1. Öffne im Cloudflare-Dashboard den Bereich „Workers & Pages“.
2. Wähle „Create application“, dann „Get started“ und „Drag and drop your files“.
3. Gib einen Projektnamen ein und wähle „Deploy site“.
4. Ziehe den Ordner `out` in das Feld zum Hochladen und wähle „Save and Deploy“.
5. Für eine neue Fassung öffnest du das Projekt und wählst „Create a new deployment“.

Grenzen laut Cloudflare: höchstens 1.000 Dateien und 25 MiB pro Datei. `out/` hat etwa 120
Dateien, die größte ist kleiner als 1 MB. Cloudflare empfiehlt für neue Seiten inzwischen
„Workers Static Assets“. Der Weg oben funktioniert laut Anleitung trotzdem.

Quelle: [Cloudflare Pages, Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/).

### GitHub Pages (eigenes neues Repository)

Lade nicht dieses Repository hoch. Leg ein eigenes, neues Repository an, das nur den Inhalt
von `out/` enthält.

1. Baue mit Unterordner. Der Ordnername ist der Name des neuen Repositorys, zum Beispiel
   `VAULT_BASE_PATH=/vault-os-demo npm run build` für ein Repository `vault-os-demo`.
2. Leg auf GitHub ein neues Repository mit genau diesem Namen an.
3. Lade den **Inhalt** von `out/` hoch, nicht den Ordner selbst. `index.html` muss also
   ganz oben im Repository liegen. Die leere Datei `.nojekyll` muss mit dabei sein. Sie
   liegt schon in `out/`, ist aber versteckt, weil ihr Name mit einem Punkt beginnt. Ohne
   sie lässt GitHub den Ordner `_next` weg, und die Seite bleibt leer.
4. Öffne im neuen Repository „Settings“ und dort in der Seitenleiste „Pages“.
5. Wähle unter „Build and deployment“ bei „Source“ den Eintrag „Deploy from a branch“.
6. Wähle den Zweig (meist `main`) und den Ordner „/(root)“, dann „Save“.
7. Nach kurzer Zeit ist die Seite unter `https://<name>.github.io/<repository>/` erreichbar.

Bei GitHub Free geht GitHub Pages nur mit öffentlichen Repositorys. Private Repositorys
brauchen einen bezahlten Plan.

Quellen: [Veröffentlichungsquelle einrichten](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site),
[Was ist GitHub Pages?](https://docs.github.com/en/github/working-with-github-pages/about-github-pages),
[GitHub Pages und Jekyll](https://docs.github.com/en/pages/setting-up-a-github-pages-site-with-jekyll/about-github-pages-and-jekyll).

## 3. Prüfliste nach dem Hochladen

Öffne die neue Adresse in einem privaten Browserfenster und hake ab:

- [ ] **Boot:** Der Startbildschirm erscheint. Nach einer Taste läuft der Boot mit dem Logo
      und der Kennzeichnung „ALPHA 0.1“.
- [ ] **Anmeldung:** Das Hinweisfenster „Alpha 0.1. Alle Daten sind erfunden. Gib keine
      echten Passwörter ein.“ erscheint vor der Anmeldung. Mit beliebigen Werten kommst du
      auf den Desktop. Nach einem Neuladen erscheint der Hinweis nicht mehr.
- [ ] **Archiv:** Öffne im Startmenü „Programme“, „Ermittlung“, „ARCHIV_2026.exe“. Die PIN
      ist beliebig, nur nicht 0000. Der Aktenschrank erscheint in 3D.
- [ ] **Replay:** Öffne „REPLAY.exe“, ebenfalls unter „Ermittlung“. Die 3D-Szene lädt
      und spielt ab.
- [ ] **Theme-Wechsel:** Die drei Knöpfe rechts unten in der Taskleiste schalten zwischen
      Realistisch, Aquarell und Pixel um.
- [ ] **Link-Vorschau:** Füge die Adresse in einen Messenger oder ein soziales Netzwerk ein.
      Es erscheinen der Titel „VAULT-OS 95 (Alpha)“ und das Vorschaubild. Fehlt das Bild,
      baue mit `NEXT_PUBLIC_SITE_URL` neu.

## 4. Suchmaschinen

Die Alpha ist für Suchmaschinen gesperrt. Jede Seite trägt `<meta name="robots"
content="noindex, nofollow">`. Soll die Seite gefunden werden, ändere in
`web/src/app/layout.tsx` die Zeile `robots: { index: false, follow: false }` in
`robots: { index: true, follow: true }`. Danach baust du neu und lädst neu hoch.

## 5. Vor dem Veröffentlichen

Prüfe, ob für die Seite eine Anbieterkennzeichnung (Impressum) nötig ist. Das hängt davon
ab, ob sie geschäftlich genutzt wird.

Feedback-Adresse, Community-Link und Kontakt-Mail sind in `web/src/config/brand.ts` leer
(`FEEDBACK_URL`, `DISCORD_URL`, `CONTACT_EMAIL`). Erst wenn ein Wert eingetragen ist,
erscheint der passende Eintrag in der Oberfläche. Danach baust du neu.
