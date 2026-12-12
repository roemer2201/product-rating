# TODO

Feingliederiger Umsetzungsplan. Abgearbeitet wird grundsätzlich von oben nach
unten; innerhalb eines Meilensteins sind die Punkte so geschnitten, dass jeder
einzeln umsetzbar und testbar ist. Erledigtes wird hier abgehakt und in
[HISTORY.md](HISTORY.md) mit Datum dokumentiert.

Legende: **[S]** klein (< 30 min) · **[M]** mittel · **[L]** groß, ggf. weiter zerlegen

---

## M0 – Projektgerüst

- [x] **[S]** `package.json` im Wurzelverzeichnis mit npm-Workspaces `server`, `web`, `shared`
- [x] **[S]** `.editorconfig`, `.nvmrc` (Node 22), `.npmrc`
- [x] **[S]** TypeScript-Basiskonfiguration `tsconfig.base.json`, je Workspace ein erbendes `tsconfig.json`
- [x] **[S]** ESLint + Prettier einrichten, Skripte `lint`, `format`, `typecheck`
- [x] **[S]** Vitest einrichten, Skript `test`, ein Rauchtest je Workspace
- [x] **[S]** `shared/` anlegen: Paketgerüst, Export-Barrel, erste gemeinsame Typen (`Product`, `Rating`, `Photo`, `User`)
- [x] **[S]** Wurzel-Skripte `dev`, `build`, `start` verdrahten (concurrently)
- [x] **[S]** `LICENSE` wählen und ergänzen (Vorschlag: MIT oder AGPL-3.0 – Entscheidung des Projektinhabers). Entschieden am 21.11.2026: `AGPL-3.0-or-later`, Rechteinhaber roemer2201, Link „Quellcode“ in den Einstellungen
- [ ] **[S]** TypeScript auf 7.x heben, sobald `typescript-eslint` es unterstützt (aktuell Peer-Bereich `>=4.8.4 <6.1.0`, deshalb auf `~5.9.3` festgelegt)
- [ ] **[S]** Verbleibende `esbuild`-Meldung aus `npm audit` beobachten (nur Dev-Server unter Windows betroffen, transitiv über `vite`/`tsup` gepinnt)
- [x] **[S]** `jsdom` und Testing Library ergänzen, sobald es Komponenten zu testen gibt (mit M7)

## M1 – Konfiguration

- [x] **[M]** Zod-Schema für die gesamte Konfiguration (`server/src/config/schema.ts`), inklusive Standardwerten
- [x] **[M]** TOML-Datei laden (`smol-toml`) mit Suchreihenfolge `--config` → `$PRODUCT_RATING_CONFIG` → `/etc/product-rating/config.toml` → `./config/config.toml`
- [x] **[M]** Überschreibung per Umgebungsvariablen `PR_<SEKTION>__<SCHLÜSSEL>` implementieren, inklusive Typkonvertierung
- [x] **[S]** Vorrangkette Standardwerte < Datei < Env < CLI festschreiben und mit Tests belegen
- [x] **[S]** Startprüfung: Existenz und Schreibrechte von `paths.database`, `paths.uploads`, `paths.temp`; fehlende Verzeichnisse anlegen
- [x] **[S]** Startprüfung: `auth.secret_file` vorhanden, Rechte `0600`, Inhalt ausreichend lang – sonst klarer Abbruch
- [x] **[S]** `config/config.example.toml` mit allen Schlüsseln und Kommentaren schreiben
- [x] **[S]** Konfigurationstabelle in `README.md` mit dem Schema abgleichen
- [x] **[S]** Tests: fehlende Datei, ungültiger Wert, Env-Überschreibung, relative Pfade
- [x] **[S]** Wildcards in `server.base_url` beim Start ablehnen und auf `server.host` verweisen

## M2 – Datenbank und Migrationen

- [x] **[S]** Drizzle + better-sqlite3 einbinden, `drizzle.config.ts`
- [x] **[S]** DB-Verbindung kapseln: WAL-Modus, `foreign_keys = ON`, `busy_timeout`, `synchronous = NORMAL`
- [x] **[M]** Schema `users` (id, username UNIQUE, email, password_hash, role, created_at, disabled_at)
- [x] **[S]** Schema `sessions` (id, user_id, expires_at, user_agent, created_at, last_seen_at) + Index auf `user_id`
- [x] **[S]** Schema `invites` (code UNIQUE, created_by, expires_at, used_by, used_at)
- [x] **[M]** Schema `products` (id, ean UNIQUE, name, brand, category, notes, created_by, created_at, updated_at) + Index auf `name`, `brand`
- [x] **[S]** Schema `ratings` (id, product_id, user_id, stars, comment, created_at, updated_at) + `UNIQUE (product_id, user_id)` + CHECK `stars BETWEEN 0 AND 5`
- [x] **[S]** Schema `photos` (id, product_id, user_id, filename, mime, width, height, is_primary, created_at)
- [x] **[S]** Erste Migration generieren und einchecken
- [x] **[S]** Migrationsrunner beim Serverstart, plus `product-rating migrate`
- [x] **[S]** Automatischer DB-Snapshot vor jeder Migration
- [x] **[S]** Testhilfe: In-Memory- bzw. Temp-Datenbank je Testlauf, Seed-Funktion

## M3 – Authentifizierung und Nutzer

- [x] **[M]** Passwort-Hashing mit argon2id, Parameter aus der Konfiguration
- [x] **[M]** Session-Erstellung: 32-Byte-Zufalls-ID, Speicherung, Cookie `HttpOnly`/`Secure`/`SameSite=Lax`
- [x] **[S]** Auth-Hook in Fastify: Session laden, `request.user` setzen, abgelaufene Sessions verwerfen
- [x] **[S]** Rollierende Verlängerung, wenn Restlaufzeit unter `session_renew_threshold_days`
- [x] **[S]** Aufräumjob für abgelaufene Sessions (beim Start und täglich)
- [x] **[S]** `POST /api/v1/auth/login` mit Rate-Limit pro IP und Benutzername
- [x] **[S]** `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
- [x] **[S]** `GET/DELETE /api/v1/auth/sessions` – eigene Sessions anzeigen und einzeln widerrufen
- [x] **[M]** Bootstrap-Admin aus `BOOTSTRAP_ADMIN_USER` / `BOOTSTRAP_ADMIN_PASSWORD` beim ersten Start
- [x] **[M]** Einladungen: `POST /api/v1/invites` (admin), `GET /api/v1/invites`, `DELETE /api/v1/invites/:code`
- [x] **[M]** `POST /api/v1/auth/register` – nur mit gültigem, unbenutztem Einladungscode
- [x] **[S]** Nutzerverwaltung für Admins: auflisten, deaktivieren, Rolle ändern, Passwort zurücksetzen
- [x] **[S]** Passwortwechsel für den eigenen Account (mit Prüfung des alten Passworts, invalidiert andere Sessions)
- [x] **[S]** CSRF-Absicherung: Origin-/Referer-Prüfung für alle schreibenden Routen
- [x] **[S]** Tests: Login-Erfolg/-Fehlschlag, Rate-Limit, abgelaufene Session, Registrierung mit gültigem/ungültigem/verbrauchtem Code, Rollenprüfung
- [x] **[S]** Sitzungsliste lesbarer machen: User-Agent zu „iPhone · Safari“ verdichten (mit der Einstellungsseite in M8)
- [x] **[S]** Anmeldeversuche zusätzlich ins Log mit einheitlichem Ereignisnamen, sobald strukturiertes Logging steht (M13) – `event: "auth.login"` mit `outcome` und Grund

## M4 – Produkt-API

- [x] **[S]** Zod-Schemata für Produktanlage und -änderung in `shared/`
- [x] **[M]** EAN-Validierung inklusive Prüfziffer (EAN-13, EAN-8, UPC-A mit Normalisierung auf EAN-13)
- [x] **[S]** `POST /api/v1/products` – legt an, meldet bei bestehender EAN `409` mit der vorhandenen Produkt-ID
- [x] **[S]** `GET /api/v1/products/by-ean/:ean` – Nachschlagen nach dem Scan
- [x] **[S]** `GET /api/v1/products/:id` inklusive eigener Bewertung, Durchschnitt und Anzahl der Bewertungen
- [x] **[M]** `GET /api/v1/products` mit Suche (Name, Marke, EAN), Filter (Kategorie, Mindestbewertung, „nur eigene bewertete“), Sortierung und Cursor-Pagination
- [x] **[S]** `PATCH /api/v1/products/:id` – Änderungen am gemeinsamen Katalog, `updated_at` pflegen
- [x] **[S]** `DELETE /api/v1/products/:id` – nur Admin; entfernt zugehörige Bewertungen, Fotos und Dateien
- [x] **[S]** Volltextsuche prüfen: FTS5-Tabelle oder `LIKE` mit Index – Entscheidung dokumentiert (`LIKE` über `pr_lower()`, siehe README 4.1)
- [x] **[S]** Tests: EAN-Prüfziffer, Duplikatanlage, Suche, Pagination, Berechtigungen

## M5 – Bewertungen

- [x] **[S]** `PUT /api/v1/products/:id/rating` – anlegen oder aktualisieren (Upsert), 0–5 Sterne, optionaler Kommentar
- [x] **[S]** `DELETE /api/v1/products/:id/rating` – eigene Bewertung entfernen
- [x] **[S]** Aggregation: Durchschnitt und Anzahl je Produkt, effizient in der Listenabfrage (korrelierte Unterabfragen über `ratings_product_user_unique`, siehe README 4.2)
- [x] **[S]** `GET /api/v1/ratings/mine` – eigene Bewertungen, sortierbar
- [x] **[S]** Tests: Upsert-Verhalten, Grenzwerte 0 und 5, ungültige Werte, Fremdbewertung nicht änderbar

## M6 – Fotos

- [x] **[M]** Multipart-Upload mit Größenlimit und MIME-Whitelist aus der Konfiguration
- [x] **[M]** Verarbeitung mit `sharp`: HEIC/JPEG/PNG einlesen, EXIF entfernen, Ausrichtung korrigieren, Detailbild (`detail_px`) und Thumbnail (`thumbnail_px`) schreiben
- [x] **[S]** Speicherlayout unter `paths.uploads` festlegen (Unterverzeichnisse nach Produkt-ID-Präfix, generierte Dateinamen)
- [x] **[S]** `POST /api/v1/products/:id/photos`, `DELETE /api/v1/photos/:id`, `PUT /api/v1/photos/:id/primary`
- [x] **[S]** `GET /api/v1/media/:id?size=thumb|full` – authentifiziert, mit `ETag`, `Cache-Control: private`, Range-Unterstützung
- [x] **[S]** Aufräumen verwaister Dateien: Prüfbefehl `product-rating fsck --uploads`
- [x] **[S]** Atomares Schreiben über `paths.temp`, damit halbe Dateien nicht sichtbar werden
- [x] **[S]** Beim Löschen eines Produkts die Bilddateien mitentfernen – `deleteProduct()` liefert die betroffenen Fotozeilen bereits zurück, es fehlt nur das Löschen im Dateisystem
- [x] **[S]** Tests: zu große Datei, falscher MIME-Typ, EXIF wird entfernt, Thumbnail entsteht, Löschen räumt Dateien ab
- [x] **[S]** Fotoliste in die Einzelabfrage eines Produkts aufnehmen (`ProductDetail.photos`) – ohne sie kennt der Client nur `primaryPhotoId` und könnte weitere Fotos weder löschen noch zum Hauptbild machen
- [ ] **[S]** Rate-Limit auf den Upload (README 4 nennt es unter „Härtung“, umgesetzt ist bisher nur das Login-Limit); braucht einen neuen Schlüssel `uploads.rate_limit_per_minute`
- [ ] **[S]** Verwaiste Fotos beim Löschen eines Kontos: Konten werden nur deaktiviert, ein späteres echtes Löschen müsste die Dateien mitnehmen

## M7 – Frontend-Grundgerüst

- [x] **[S]** Vite-React-Projekt in `web/` mit TypeScript und Pfad-Aliassen
- [x] **[S]** Routing (React Router), Layout mit unterer Navigationsleiste
- [x] **[S]** Typisierter API-Client in `web/src/lib/api.ts`, Fehlerbehandlung zentral
- [x] **[S]** Serverstatus-Verwaltung (TanStack Query) mit sinnvollen Cache-Zeiten
- [x] **[M]** Login-Seite, Registrierung mit Einladungscode, „nicht angemeldet“-Weiterleitung
- [x] **[S]** Oberflächentexte zentral in `web/src/lib/strings.ts`
- [x] **[S]** Grundstyling festlegen (eigenes CSS mit Custom Properties, siehe README 2), dunkles und helles Thema
- [x] **[S]** Abmelden zusätzlich auf der Einstellungsseite anbieten – bis M8 liegt es nur in der Kopfzeile (seit 0.6.1 nur noch dort, siehe Backlog)
- [ ] **[S]** Fokus nach einem Seitenwechsel auf die neue Überschrift setzen, damit Screenreader den Wechsel mitbekommen (mit dem Barrierefreiheitsdurchgang)

## M8 – Frontend-Funktionen

- [x] **[L]** Scanner-Ansicht: Kamerastream, `zxing-wasm`-Decoder, Erkennungsrahmen, Rückmeldung per Vibration und Ton
- [x] **[S]** Kamera-Auswahl (Rückkamera bevorzugt), Torch-Schalter, wenn verfügbar
- [x] **[S]** Fehlerfälle sauber erklären: kein secure context, Berechtigung verweigert, keine Kamera
- [x] **[S]** Manuelle EAN-Eingabe mit Prüfziffernvalidierung als gleichwertiger Weg
- [x] **[M]** Nach dem Scan: bekanntes Produkt → Detailseite, unbekanntes → Anlegeformular mit vorbelegter EAN
- [x] **[M]** Produktformular: Name, Marke, Kategorie, Notizen; Kategorie als Vorschlagsliste aus vorhandenen Werten
- [x] **[S]** Route für die Kategorievorschläge nachziehen (`GET /api/v1/products/categories`, vorhandene Werte des Katalogs)
- [x] **[M]** Foto aufnehmen oder auswählen (`<input type="file" accept="image/*" capture="environment">`), Vorschau, clientseitige Vorverkleinerung vor dem Upload
- [x] **[S]** Upload-Fortschritt und Wiederholung bei Fehlern
- [x] **[M]** Sterne-Widget: touchfreundlich, halbe Sterne nicht nötig, 0 Sterne bewusst möglich
- [x] **[M]** Produktliste: Suchfeld, Filter, Sortierung, unendliches Nachladen, Thumbnails
- [x] **[M]** Produktdetailseite: Foto groß, eigene Bewertung, Durchschnitt, Bearbeiten, Löschen
- [x] **[S]** Ansicht „Meine Bewertungen“ auf Basis von `GET /api/v1/ratings/mine`, sortierbar nach Datum, Sternen und Name
- [x] **[S]** Leere Zustände und Ladeskelette
- [x] **[S]** Einstellungsseite: Passwort ändern, eigene Sessions, Abmelden
- [x] **[S]** Adminbereich: Nutzer, Einladungen erzeugen und teilen
- [ ] **[S]** „Alle anderen Sitzungen abmelden“ auf der Einstellungsseite anbieten – `DELETE /api/v1/auth/sessions` und der Client-Aufruf existieren seit M3, nur die Schaltfläche fehlt
- [ ] **[S]** Kamerawahl auf dem iPhone prüfen: Safari liefert für die Rückkameras mehrere Einträge mit gleichem Label, eine Unterscheidung nach Brennweite fehlt (mit dem Gerätetest in M9)
- [x] **[S]** Zweiten Weg zum Hinzufügen eines Fotos anbieten: `PhotoManager`
      (`web/src/components/PhotoManager.tsx`) hatte nur den Aufnahme-Button mit
      `capture="environment"`, der auf dem iPhone direkt die Kamera öffnet.
      Daneben steht jetzt „Bild auswählen“ ohne `capture`-Attribut, das die
      Fotomediathek des Geräts öffnet
- [x] **[M]** „Foto aufnehmen“ und „Bild auswählen“ auch auf dem Formular für ein
      neues Produkt anbieten: Wer nach einem Scan ein unbekanntes Produkt anlegt,
      hat es gerade in der Hand. Das Bild steht über „Produkt anlegen“, wird
      unmittelbar nach dem Anlegen hochgeladen und wandert ohne Verbindung mit in
      die Warteschlange. Der gemeinsame Teil liegt in
      `web/src/components/PhotoPicker.tsx`
- [x] **[M]** Barcode-Suche im Katalog: neben dem Suchfeld öffnet ein Kamera-Knopf
      den vorhandenen `BarcodeScanner` an Ort und Stelle, die erkannte EAN wird
      sofort zum Suchbegriff. `BarcodeScanner` bekam dafür `autoStart`, weil ein
      Scanner, den man mit einem Kamera-Knopf aufmacht, die Absicht schon kennt
- [x] **[M]** Ziehen zum Aktualisieren im Katalog: Am Seitenanfang weiter nach
      unten gezogen, erscheint ein kleines Aktualisieren-Symbol, das mit der
      Zugweite deutlicher wird; ab 64 px geladener Strecke lädt das Loslassen
      Liste und Kategorien neu (`web/src/components/PullToRefresh.tsx`)
- [x] **[M]** Review der Katalog-Ziehgeste: Deaktivierung und Mehrfinger-Abbruch
      vollständig zurücksetzen, horizontale und außerhalb beginnende Gesten
      freigeben, nicht abbrechbare Browser-Bewegungen ignorieren und sofort gegen
      doppelte Aktualisierungen sperren; sieben Regressionstests ergänzen (2026-10-03)
- [ ] **[S]** Die Ziehgeste auf einem echten iPhone gegenprüfen: im Safari-Tab
      muss `overscroll-behavior-y: contain` das eingebaute Neuladen
      unterdrücken, in der Web-App vom Home-Bildschirm darf das Gummiband der
      Seite nicht stören (mit dem Gerätetest in M9)
- [x] **[S]** Suchbegriff, Filter und Sortierung des Katalogs beim Zurücknavigieren erhalten. Eingeklappte Filter lassen sich einzeln entfernen.
- [ ] **[S]** Ton und Vibration beim Treffer abschaltbar machen, sobald es eine Stelle für persönliche Einstellungen gibt

## M9 – PWA und iOS

- [x] **[S]** `vite-plugin-pwa` einrichten, Manifest (`display: standalone`, `theme_color`, `background_color`, Start-URL)
- [x] **[S]** Icons erzeugen: 192, 512, maskable, `apple-touch-icon` 180
- [x] **[S]** iOS-Metatags, `viewport-fit=cover`, `env(safe-area-inset-*)` im Layout
- [x] **[S]** Service Worker: App-Shell vorcachen, API-Antworten nicht blind cachen
- [x] **[S]** Sichtbare Aktualisierungsaufforderung bei neuer Version
- [x] **[S]** Offline-Hinweisseite statt Browser-Fehlerseite
- [ ] **[M]** Auf einem echten iPhone prüfen: Installation, Scanner, Kamera-Upload, Sitzung überlebt Neustart, Safe-Area-Layout, dazu die Offline-Warteschlange samt Foto (dass ein `Blob` die IndexedDB übersteht, ist eine Zusage des Browsers – der Test-Ersatz gibt ihn als einfaches Objekt zurück und kann es deshalb nicht belegen). Stand 2026-08-24: Hinzufügen zum Home-Bildschirm, Scanner, Kamera-Upload und Safe-Area-Layout (Bedienelemente am unteren Rand kollidieren nicht mit dem Home-Indikator) bestätigt. Die Warteschlange verlor zunächst eine Erfassung, wenn iOS die App im Hintergrund beendete – Ursache und Behebung siehe HISTORY –, der Nachtest bestätigt die Behebung: die offline erfasste Erfassung überstand das Beenden und wurde danach automatisch übertragen. Offen bleibt allein die Erfassung mit Foto im selben Ablauf
- [x] **[S]** Nachtest der Warteschlange auf dem iPhone: offline erfassen, App aus dem App-Umschalter wischen, App neu starten – die Erfassung muss noch da sein und online übertragen werden. Bestätigt 2026-08-24
- [ ] **[S]** Anzeigen, wenn `navigator.storage.persist()` abgelehnt wurde: eine Warteschlange ohne Persistenzzusage kann iOS bei Platzmangel abräumen, und das sollte man erfahren, bevor man sich darauf verlässt
- [x] **[S]** In den Proxy-Beispielen (M12) sicherstellen, dass `sw.js` und `index.html` nicht mit langer Lebensdauer gecacht werden, `/assets/` dagegen schon – sonst bleiben Geräte auf einem alten Bundle stehen. Seit M10 setzt die Anwendung diese Header selbst; die Beispiele dürfen sie also nur durchreichen und nicht überschreiben
- [ ] **[S]** Aktualisierungshinweis auch außerhalb von `AppLayout` zeigen (Anmeldemaske, Registrierung) – dort hängt er derzeit nicht im Baum
- [ ] **[S]** Beim Übernehmen einer neuen Version vor ungespeicherten Eingaben warnen, statt nur nicht von selbst neu zu laden

## M10 – Docker

- [x] **[M]** Mehrstufiges `Dockerfile` (Build-Stufe, schlanke Laufzeitstufe, nicht-privilegierter Nutzer)
- [x] **[S]** Entrypoint: Verzeichnisse anlegen, Secret erzeugen, falls nicht vorhanden, Migrationen ausführen (`node dist/migrate.js`)
- [x] **[S]** `docker-compose.yml` mit Volume `/data` und gemounteter Konfiguration
- [x] **[S]** `HEALTHCHECK` auf `/healthz`
- [x] **[S]** `.dockerignore`
- [x] **[S]** Multi-Arch-Build für `linux/amd64` und `linux/arm64` dokumentieren
- [x] **[S]** Compose-Beispiel mit Caddy als vorgelagertem TLS-Proxy
- [x] **[M]** Auslieferung der gebauten Oberfläche durch den Server selbst (`server.static_dir`, `@fastify/static`, App-Shell-Fallback, Cache-Regeln) – ohne sie wäre das Image nur die API, während README 2 „API und Frontend in einem Prozess“ zusagt
- [x] **[M]** Image real bauen und starten: `docker build`, `docker compose up`, Anmeldung, Scan, Foto-Upload, Neustart mit vorhandenem Volume, `docker compose pull && up -d` als Update – in der Entwicklungsumgebung stand kein Docker-Daemon zur Verfügung, geprüft wurde bisher nur der Laufzeitpfad ohne Container (Entrypoint, gebautes Bundle, Auslieferung, `npm prune --omit=dev`). Erledigt am 10.10.2026 durch die Sitzung kidesk01 (Docker 29.1.3, Compose 2.40.3, amd64): `docker compose up -d --build` mit frischem Volume, Anmeldung, Produkt anlegen und Foto-Upload über die API, Neustart mit vorhandenem Volume, Update von 51a0f1d auf 6aa6a18 mit demselben Volume samt Migration 0010; Prozess läuft als uid 1000
- [ ] **[S]** Was der Docker-Test vom 10.10.2026 nicht abdeckt: Scan und Erfassung in der Oberfläche gegen den Container (dort lief kein Browser) und das Update per `docker compose pull && up -d` aus der GHCR statt mit einem lokal gebauten Image
- [ ] **[S]** Multi-Arch-Bau auf `linux/arm64` einmal durchführen und die Prebuilds von `better-sqlite3` und `sharp` bestätigen
- [ ] **[S]** `linux/arm/v7` (`armhf`) als weitere Zielarchitektur für den
      Multi-Arch-Build ergänzen, analog zum Debian-Paket (M14), das `armhf`
      bereits unterstützt. `better-sqlite3` hat dort keinen Prebuild und wird
      bei jedem Bau übersetzt (mehrere Minuten); Release-Workflow und
      Dokumentation (README 7.2) entsprechend nachziehen
- [ ] **[S]** Image-Größe prüfen: `npm prune --omit=dev` lässt auch die Laufzeitabhängigkeiten des Web-Workspaces (React, Router, `zxing-wasm`) im Baum, obwohl das Image nur das gebaute Bundle braucht; dazu die Frage, ob die Sourcemaps in der Laufzeitstufe bleiben. Gemessen am 10.10.2026 (amd64): `docker image inspect` nennt 125 MB, entpackt im containerd-Store 536 MB

## M11 – Debian-Paket

- [x] **[M]** Wildcard-Bindung unter systemd und in Containern mit gesperrter Schnittstellenabfrage unterstützen

- [x] **[M]** `packaging/debian/control`: Paketname, Abhängigkeit `nodejs (>= 22)`, `adduser`, architekturabhängig
- [x] **[M]** Buildskript `npm run package:deb`: Bundle bauen, Baum unter `packaging/build/` aufbauen, `dpkg-deb --build`
- [x] **[S]** Dateibaum: `/opt/product-rating`, `/etc/product-rating`, `/var/lib/product-rating/{db,uploads,tmp}`, `/var/log/product-rating`
- [x] **[S]** `conffiles`: `/etc/product-rating/config.toml` registrieren, damit Änderungen Updates überleben
- [x] **[M]** `postinst`: Systemnutzer anlegen, Verzeichnisse und Rechte setzen, Secret erzeugen (`0600`), Migrationen ausführen (`node dist/migrate.js`), Dienst aktivieren
- [x] **[S]** Prüfen, dass `dist/migrations/` im Paket und im Image landet – der Runner liest die SQL-Dateien zur Laufzeit
- [x] **[S]** `prerm` / `postrm`: Dienst stoppen, bei `purge` Konfiguration und Daten nach Rückfrage entfernen
- [x] **[S]** systemd-Unit mit Härtung: `ProtectSystem=strict`, `ReadWritePaths`, `NoNewPrivileges`, `PrivateTmp`, `Restart=on-failure`
- [x] **[S]** `/usr/bin/product-rating` als Wrapper auf die CLI
- [x] **[S]** logrotate-Regel für `/var/log/product-rating/`
- [x] **[S]** Lintlauf mit `lintian`, gemeldete Punkte abarbeiten
- [x] **[M]** Installation in einer sauberen Debian-VM oder einem Container testen: install, Konfiguration ändern, Neustart, Upgrade, remove, purge
- [ ] **[S]** Architekturen `amd64` und `arm64` bauen (native Module!) – `amd64` ist gebaut und geprüft, für `arm64` fehlte die Maschine; das Bauskript lehnt einen Fremdbau bewusst ab, README 7.2 nennt den Weg über einen `linux/arm64`-Container
- [ ] **[S]** Dienststart unter echtem systemd prüfen: die Härtung der Unit
      (`ProtectSystem=strict`, `SystemCallFilter=@system-service`, leeres
      `CapabilityBoundingSet`) ist bisher nur gelesen, nicht ausgeführt – in der
      Entwicklungsumgebung lief kein systemd. Geprüft wurde der Dienst als
      derselbe Systemnutzer mit demselben Aufruf, aber ohne die Sandbox
- [x] **[S]** Versionsschema festlegen (M14) und das Paket daraus versorgen –
      zurzeit nimmt `build-deb.sh` die `0.0.0` aus `package.json`, und
      `packaging/debian/changelog` wird von Hand gepflegt. Erledigt: SemVer,
      eine Nummer für das ganze Repository, `packaging/debian/changelog` bleibt
      von Hand gepflegt, aber `server/src/version.test.ts` besteht darauf, dass
      alle Stellen dieselbe nennen (README 9.1)
- [x] **[M]** Entwicklungsstände als zweites Paket `product-rating-dev`
      (`npm run package:deb -- --dev`): eigener Dienst, eigenes Dienstkonto,
      eigene Daten und Secrets, Port 8081, eigenes Sitzungscookie und eigene
      Proxy-Konfigurationen; parallel zu `product-rating` installierbar, die CI
      prüft Installation, Upgrade und Purge neben der laufenden Produktivinstanz
      (README 7.2, PR #59)
- [ ] **[S]** Beim Löschen des Pakets bleibt `/opt` als von dpkg angelegtes
      Verzeichnis zurück; harmlos, aber es lohnt zu prüfen, ob das Paket den
      Eintrag für `/opt` selbst gar nicht mitliefern muss
- [ ] **[M]** Dependencies-Install-Skript (`packaging/install-dependencies.sh`
      o. ä.) nach den Skript-Konventionen: installiert die für den Betrieb
      nötigen Systemabhängigkeiten (u. a. Node.js 22 LTS, Build-Werkzeuge für
      die nativen Module `better-sqlite3`/`sharp`) auf einem frischen System,
      damit `dpkg -i` bzw. `apt install ./product-rating*.deb` ohne manuelle
      Vorbereitung durchläuft. Vorerst nur für Debian/Ubuntu (`apt`); weitere
      Distributionen bei Bedarf als eigene Zweige im selben Skript oder als
      eigene Skripte ergänzen

## M12 – Mitgelieferte Konfigurationen

- [x] **[S]** Fehlende Rechte von abgewiesenen Herkünften unterscheiden und Proxy-Hinweise in Log und README aufnehmen
- [ ] **[S]** Prüfen, ob `proxy-config` die öffentliche Adresse auf ausdrücklichen Wunsch in die Konfiguration übernehmen soll

- [x] **[M]** `packaging/examples/nginx/product-rating.conf`: TLS-Vhost, `proxy_pass`, `client_max_body_size`, `X-Forwarded-*`, Security-Header, Cache-Regeln für Assets
- [x] **[S]** nginx-Variante für Betrieb unter einem Unterpfad
- [x] **[M]** `packaging/examples/apache2/product-rating.conf`: `mod_proxy`-Vhost, `ProxyPreserveHost`, `RequestHeader set X-Forwarded-Proto`, `LimitRequestBody`, benötigte Module dokumentiert
- [x] **[S]** `packaging/examples/caddy/Caddyfile`
- [x] **[S]** `packaging/examples/traefik/dynamic.yml` plus Compose-Labels
- [x] **[S]** `packaging/examples/systemd/override.conf` als Vorlage für abweichende Pfade
- [x] **[S]** `packaging/examples/ufw/product-rating` – Applikationsprofil
- [x] **[M]** `packaging/examples/backup/product-rating-backup` – Skript nach den Skript-Konventionen (Header, `--help`, Silent-/Verbose-Modus, Logging über `logger`), plus systemd-Timer
- [x] **[S]** In allen Proxy-Beispielen darauf hinweisen, dass `server.base_url` der öffentlichen Adresse entsprechen muss – sonst schlägt die Origin-Prüfung schreibender Anfragen fehl
- [x] **[S]** Jede Beispielkonfiguration einmal real gegen die laufende App testen
- [x] **[S]** Querverweise in `README.md` prüfen
- [x] **[S]** Nichts weiter zu tun fürs Paket: `packaging/build-deb.sh` legt ein vorhandenes `packaging/examples/` von sich aus nach `/usr/share/doc/product-rating/examples/` – nach dem Anlegen einmal im gebauten Paket nachsehen
- [x] **[M]** `product-rating proxy-config --server nginx|apache|caddy|traefik`: dieselben vier Konfigurationen erzeugt statt als Vorlage, mit den Werten der Instanz (Hostname und Unterpfad aus `server.base_url`, Adresse aus `server.host`/`server.port`, Limit aus `uploads.max_file_size_mb`) und `--cert`/`--key` für das Zertifikat
- [ ] **[S]** Die erzeugten Konfigurationen sind nur gegen die Beispieldateien geprüft, nicht gegen die Webserver selbst – in der Entwicklungsumgebung ist keiner davon installiert. Beim ersten Einsatz `nginx -t`, `apache2ctl configtest` und `caddy validate` darüberlaufen lassen; das erzeugte Traefik-YAML ist immerhin gegen einen YAML-Parser geprüft
- [ ] **[S]** Für die Traefik-Compose-Labels gibt es keinen erzeugten Gegenpart: Labels gehören in die Compose-Datei des Nutzers, nicht in eine eigene Datei. Falls das je stört, wäre ein `--server traefik-labels` denkbar, das nur den `labels:`-Block ausgibt
- [ ] **[S]** Die Compose-Labels für Traefik sind als Einzige nicht real gelaufen – in der Entwicklungsumgebung gab es keinen Docker-Daemon. Geprüft wurden dieselben Einstellungen als `dynamic.yml` gegen ein echtes Traefik 3.5; die Labels sind daraus übersetzt und nur auf gültiges YAML geprüft
- [ ] **[S]** nginx-Beispiele einmal gegen nginx >= 1.25.1 laufen lassen: getestet wurde mit 1.24 (Ubuntu 24.04), das `http2 on;` noch nicht kennt und deshalb im Test durch `listen 443 ssl http2;` ersetzt wurde. Ausgeliefert ist die neue Schreibweise mit dem Hinweis auf die alte
- [ ] **[S]** Unterpfad-Bau in Docker gegenprüfen: das Build-Argument `PRODUCT_RATING_BASE_PATH` im `Dockerfile` ist bisher nur gelesen, gebaut wurde ohne Daemon nichts. Der Weg über `npm run build` (und damit auch `npm run package:deb`) ist geprüft

## M13 – CLI und Betrieb

- [x] **[S]** CLI-Gerüst (`product-rating <befehl>`) mit `--help` und Exit-Codes
- [x] **[S]** `serve`, `migrate`
- [x] **[S]** `user add|list|disable|passwd`, `invite create|list|revoke` – dazu `user enable`, weil `disable` sonst nur über die Weboberfläche zurückzunehmen ist
- [x] **[M]** `backup --to <verzeichnis>`: SQLite `VACUUM INTO` plus Uploads, mit Zeitstempel und optionaler Aufbewahrungsgrenze (`--keep-days`)
- [x] **[M]** `restore --from <verzeichnis>` mit ausdrücklicher Bestätigung
- [x] **[S]** `fsck` – verwaiste Dateien und Datenbankeinträge finden
- [x] **[S]** `/healthz` liefert Version, DB-Erreichbarkeit, Schreibbarkeit der Uploads
- [x] **[S]** Strukturiertes Logging (pino) mit den Zielen stdout, Datei und syslog
- [x] **[S]** `log.format` und `log.destination` tatsächlich anwenden – seit M1 validiert, wirksam ist bislang nur `log.level`
- [x] **[S]** CLI-Argumente aus M1 (`--config`, `--set`, Kurzformen) in `--help` aufnehmen
- [x] **[S]** Bash-Vervollständigung für `product-rating` (`packaging/completion/`), im Debian-Paket unter `/usr/share/bash-completion/completions/`, mit Abgleich gegen Hilfetexte und Konfigurationsschema
- [x] **[S]** Geschützte Wortgrenzen und zitierte Werte in der Completion korrigieren; Versionsprüfung auf die Workspace-Einträge des Lockfiles erweitern (Review PR #49)
- [ ] **[S]** Bash-Vervollständigung auf Rocky Linux 9 (bash-completion 2.11, Bash 5.1) und in einer echten Debian-Installation des Pakets gegenprüfen; getestet ist sie bislang nur auf Ubuntu 24.04 mit den Bibliotheken 2.11, 2.14 und 2.16
- [ ] **[S]** Handbuchseite (`man 1 product-rating`) aus den Hilfetexten erzeugen und ins Paket legen; bis dahin steht dafür ein `lintian`-Override
- [ ] **[S]** `restore` kann nicht prüfen, ob der Dienst noch läuft – SQLite gibt darüber im Leerlauf keine Auskunft. Es bleibt bei Hinweis und Vorab-Kopie; eine Sperrdatei des laufenden Servers wäre der Weg, wenn das je stört
- [ ] **[S]** Der syslog-Weg läuft über `logger` (util-linux), weil Node keine Unix-Datagram-Sockets kann. Falls das je stört: eigenes natives Modul oder ein Dienst, der auf einem Stream-Socket lauscht

## M14 – Qualitätssicherung und Release

- [x] **[M]** Integrationstests über die API: Registrierung → Produkt anlegen → Foto → Bewertung → Suche
- [x] **[S]** Testabdeckung für EAN-Validierung, Konfigurationsauflösung und Berechtigungen sicherstellen
- [x] **[M]** GitHub-Actions-Workflow: lint, typecheck, test, build
- [x] **[M]** Release-Workflow: Debian-Pakete (amd64, arm64) und Container-Images bauen und anhängen
- [x] **[S]** Versionsschema festlegen (SemVer) und `CHANGELOG` oder `HISTORY.md` als Quelle bestimmen. Dazu gehört `server/package.json`: daraus lesen seit M13 `product-rating version` und `/healthz`, und dort steht bislang `0.0.0`
- [x] **[S]** Sicherheitsdurchsicht vor dem ersten Release: Header, Cookies, Limits, Dateirechte
- [x] **[S]** Content-Security-Policy und die übrigen Sicherheits-Header setzen – README 4 nennt sie unter „Härtung“, umgesetzt ist bisher keiner; seit M10 liefert die Anwendung das HTML selbst aus, also gehört die Regel in den Server und nicht nur in die Proxy-Beispiele
- [x] **[S]** Installationsanleitung anhand einer Neuinstallation gegenprüfen
- [x] **[S]** Jeder Merge nach `main` erhöht die Version (MINOR oder PATCH), geprüft vom CI-Job „Version raised“ bei jedem Pull Request. Anlass am 10.10.2026: Nach dem Merge von M17 baute `git pull` erneut ein Paket `0.2.3`
- [ ] **[S]** `1.0.0` vergeben, sobald die erste Installation produktiv läuft. M14 hat `0.1.0` gesetzt, weil bis dahin niemand die Anwendung im Alltag benutzt hat
- [ ] **[S]** Ratenbegrenzung für Uploads nachrüsten oder endgültig verwerfen. README nannte sie unter „Härtung“, gebaut war sie nie; die Durchsicht hat den Text auf den Stand gebracht (Größenlimit, eine Datei je Anfrage, 100-Megapixel-Grenze). Ein angemeldetes Konto gehört zum Haushalt, deshalb ist der Nutzen gering – wenn, dann als Schutz gegen ein Skript, das eine Platte vollschreibt
- [ ] **[S]** Die 100-Megapixel-Grenze der Bildverarbeitung ist ungetestet: ein Testbild dieser Größe zu erzeugen kostet mehr Speicher, als ein Testlauf haben sollte. Geprüft ist nur, dass die Option gesetzt wird
- [ ] **[S]** Die beiden Workflows sind noch nie gelaufen – sie werden mit diesem Commit überhaupt erst angelegt. Beim ersten Lauf gegenprüfen: `ubuntu-24.04-arm` als Runner, das Anmelden an der GHCR, `push-by-digest` und das Zusammenführen der Manifeste
- [ ] **[S]** Der Installationsdurchlauf lief ohne systemd (Container ohne PID 1): Verzeichnisse, Rechte, Secret, Migrationen, CLI, Start des Servers und `purge` sind geprüft, `systemctl start` und der Neustart beim Upgrade nicht. Der CI-Workflow holt genau das auf einem echten Runner nach
- [ ] **[S]** In der Paket-CI die systemd-Installation zusätzlich mit `server.host = "0.0.0.0"` starten und den Zustand nach dem ersten Aufruf von `/healthz` prüfen
- [x] **[S]** `armhf` ist seit dem 22.08.2026 baubar, aber ungetestet: Es gibt keinen Runner dafür, und `better-sqlite3` hat dort keinen Prebuild, wird also bei jedem Bau übersetzt (mehrere Minuten). Beim ersten produktiven Lauf gegenprüfen, ob das Paket startet und Abfragen beantwortet; danach entscheiden, ob armhf in README 7.2 als unterstützte Architektur genannt wird. Stand 2026-08-24: Alle bisherigen Tests und Produkterfassungen liefen bereits auf `armhf` – als unterstützte Architektur in README 7.2 aufgenommen
- [ ] **[S]** `.npmrc` setzt `engine-strict=true`, `jsdom` (nur Test-Abhängigkeit) verlangt Node `^22.22.2`. Ubuntu liefert derzeit `22.22.1`, dort scheitert `npm install` ohne `--engine-strict=false`. Für den Paketbau ist das am 22.08.2026 gelöst (`install_runtime_dependencies` schaltet die Regel ab, `check_prerequisites` prüft die Node-Version selbst); offen bleibt der Entwicklungs-Install. Prüfen, ob die Anforderung mit einem `jsdom`-Update verschwindet oder ob die Regel für Entwicklungsabhängigkeiten zu streng ist

## M15 – Codereview vom 07.09.2026 (CODEX-REVIEW.md)

- [x] **[M]** R1: Restore lehnt einen unvollständigen Snapshot vor der ersten Änderung ab und hält Datenbank und Uploads wiederherstellbar
- [x] **[S]** R1-Nachtrag: Datenbankdatei und Upload-Verzeichnis behalten beim Austausch Eigentümer und Rechte – sonst startet der Dienst nach einem `restore` als `root` nicht mehr
- [x] **[M]** R2: Offline-Erfassungen tragen die Konto-ID, Anzeige und Sync sind daran gebunden, jeder Sync-Request wird serverseitig gegengeprüft
- [x] **[S]** R3: Prüfen und Verbrauchen des Reset-Links in einer Transaktion nach dem Hashing
- [x] **[S]** R4: Jeder Passwortwechsel widerruft ausstehende Reset-Links in derselben Transaktion
- [x] **[S]** R5: Fehlerbehandlung im Sync führt den zuletzt gespeicherten Fortschritt fort
- [x] **[S]** R6: Automatischer Sync hängt an einem neuen Auslöser statt am Ende der vorherigen Mutation
- [ ] **[S]** Der Restore legt die eingehenden Fotos vor dem Austausch vollständig neben dem Upload-Verzeichnis ab; währenddessen liegen sie zweimal auf der Platte. Für sechsstellige Bestände prüfen, ob Hardlinks aus dem Snapshot heraus möglich sind – `fs.cp()` kann das nicht, `createBackup()` macht es mit `link()` bereits selbst
- [ ] **[S]** `inspectSnapshot()` läuft auf dem CLI-Weg zweimal (einmal in `restore.ts` vor der Rückfrage, einmal in `restoreBackup()`) und prüft dabei jede referenzierte Datei einzeln. Bei großen Beständen ist das spürbar; ein Ergebnis durchreichen, falls es je stört
- [ ] **[S]** Die wiederhergestellten Fotodateien gehören dem Konto, das `restore` aufruft, nicht dem Dienstnutzer. Über die Rechte des Verzeichnisses ist das abgedeckt; falls eine Installation strengere Vorgaben hat, `chown -R` im Wiederherstellungsweg nachrüsten
- [ ] **[S]** Web Locks sichern den Sync über Tabs hinweg ab, iOS Safari kann sie seit 15.4. Beim nächsten iPhone-Test gegenprüfen, dass der Rückfallweg (`navigator.locks === undefined`) dort nicht greift
- [ ] **[S]** R2 ist statisch und mit Komponententests belegt, ein echter Kontowechsel im Browser auf dem iPhone steht aus

## M16 – Verwaltung und Kategorienliste

- [x] **[M]** Verwaltung als Übersicht mit eigenen Ansichten für Kategorien,
      Einladungen, Nutzer und Papierkorb (`/admin/…`), Rollenprüfung einmal in
      `AdminLayout`; erreichbar wie bisher über die Einstellungen
- [x] **[M]** Tabellen `categories` und `product_categories`, Migration
      `0009_product_categories.sql` übernimmt die bisherigen Freitextwerte
      (Schreibvarianten in Groß-/Kleinschreibung zusammengeführt) und entfernt
      `products.category`
- [x] **[M]** Routen `GET/POST /api/v1/categories`, `PATCH/DELETE
      /api/v1/categories/:id` (schreibend nur Admin); Produkte tragen
      `categories`, Anlegen und Ändern nehmen `categoryIds`, Katalogfilter
      `categoryId`; `GET /api/v1/products/categories` entfällt
- [x] **[M]** Produktformular: häufig genutzte Kategorien als Checkboxen,
      übrige über eine Auswahlliste als Chips, mehrere je Produkt
- [x] **[S]** Offline-Warteschlange speichert Kategorie-Kennungen; ältere
      Erfassungen mit Freitext werden beim Abgleich über den Namen zugeordnet,
      gelöschte Kategorien weggelassen
- [x] **[S]** Export/Import im Dateiformat Version 2 mit Kategorienliste,
      Version 1 bleibt lesbar; CSV-Spalte `categories`
- [ ] **[S]** Auf dem iPhone prüfen: Auswahlrad der Kategorieauswahl, Chips und
      Checkboxen daumenfreundlich, Formular auf kleinem Bildschirm (mit dem
      Gerätetest in M9)
- [ ] **[S]** Nach dem Update der produktiven Instanz die von der Migration
      übernommenen Kategorien durchsehen: Schreibvarianten, die sich nicht nur
      in Groß-/Kleinschreibung unterscheiden („Getränk“/„Getränke“), bleiben
      zwei Einträge; zusammenführen geht derzeit nur über Umbenennen des einen
      und Neuzuordnen der Produkte. Häufig genutzte markieren
- [ ] **[S]** Zusammenführen zweier Kategorien in der Verwaltung („A in B
      aufgehen lassen“), falls die Durchsicht oben zeigt, dass es gebraucht
      wird
- [ ] **[S]** CLI-Gegenstück `product-rating category list|add|rename|remove`
      – Konten und Einladungen lassen sich über die Kommandozeile pflegen, die
      Kategorienliste bisher nur in der Weboberfläche
- [ ] **[S]** Reihenfolge der Kategorien frei sortierbar machen, falls
      alphabetisch nicht reicht (bewusst zurückgestellt, siehe HISTORY)

## M17 – Einträge ohne EAN: Gerichte, Rezepte, lose Ware

Abgestimmt mit dem Projektinhaber am 10.10.2026: Gerichte und Rezepte sowie
gekaufte Produkte ohne Barcode (Bäcker, Theke, Markt) stehen im selben
Katalog wie die gescannten Produkte. Bewertet wird das Gericht, nicht der
einzelne Kochabend; je Konto eine Bewertung mit Notiz, dazu Fotos. Bei
Gerichten bedeutet der Preis „Kosten pro Portion“.

- [x] **[M]** Migrator: Fremdschlüssel während der Migrationen außerhalb der
      Transaktion abschalten, vor dem Commit `PRAGMA foreign_key_check`, bei
      Fehlern zurückrollen und danach wieder einschalten. Ohne das nimmt jeder Neubau von `products` über die
      Kaskade Bewertungen, Fotos, Preise und Kategoriezuordnungen mit (siehe
      HISTORY zu 0009)
- [x] **[M]** Migration `0010`: `products.ean` darf `NULL` sein (`UNIQUE`
      bleibt), neue Spalte `kind` (`product` | `dish`, Standard `product`),
      `CHECK (kind = 'product' OR ean IS NULL)`. Neubau der Tabelle mit
      übernommener `rowid` – die Volltextsuche hängt daran –, Such-Trigger neu
      mit `coalesce(ean, '')`. Test von 0009 aus mit Bestandsdaten
- [x] **[M]** API: `kind` beim Anlegen, EAN bei Produkten optional, bei
      Gerichten verboten; Duplikat- und Papierkorbprüfung nur mit EAN;
      Katalogfilter `kind`; EAN nachträglich setzen, solange keine da ist
      (mit Konfliktprüfung); Export/Import mit `kind`, Einträge ohne EAN über
      die Kennung zugeordnet
- [x] **[M]** Weboberfläche: „Ohne Barcode erfassen“ auf der Scan-Seite mit
      Wahl Produkt oder Gericht; Formular ohne Pflicht-EAN, bei Gerichten
      „Quelle“ statt „Marke“ (z. B. „nach Oma“, „Thermomix“, „Kochbuch XY“);
      Hinweis auf ähnliche vorhandene Einträge beim Tippen des Namens;
      Kennzeichnung und Filter im Katalog; „Kosten pro Portion“ ohne
      Einkaufsort bei Gerichten
- [x] **[S]** Offline: Einträge ohne EAN zunächst nur online anlegbar, mit
      klarem Hinweis. Die Warteschlange ordnet über die EAN zu
- [ ] **[M]** Offline-Erfassung ohne EAN über eine vom Gerät erzeugte UUID als
      Kennung des neuen Eintrags (Server übernimmt sie, eine Wiederholung
      trifft denselben Eintrag)
- [ ] **[S]** Einem gescannten, unbekannten Barcode einen vorhandenen Eintrag
      ohne EAN zuordnen können („Das ist doch das Brot vom Bäcker“)

---

## M18 – Darstellung: Layouts, Modus, Farbpaletten

Abgestimmt mit dem Projektinhaber am 10.11.2026: Die Darstellung ist je Konto
wählbar und gilt auf allen Geräten des Kontos. Layout, Modus und Farbpalette
sind drei getrennte Einstellungen; die Funktionen bleiben in jedem Layout
dieselben. Der Schalter für hell und dunkel, der bis dahin bewusst nicht
vorgesehen war, gehört dazu. Die drei Layouts (Klassisch, Kompakt, Galerie)
und vier Paletten (Blau, Wald, Beere, Graphit) wurden als Entwurf vorgelegt und
so freigegeben.

- [x] **[M]** Migration `0013`: `users.appearance_layout`, `_scheme`,
      `_palette` als optionaler Text; `NULL` und unbekannte Werte werden als
      Standard gelesen. `PATCH /api/v1/auth/profile` nimmt `appearance`,
      `GET /api/v1/auth/me` liefert sie vollständig; Export und Import nehmen
      die gewählten Werte mit
- [x] **[M]** Modus und Paletten: `theme.css` auf Attribute an `<html>`
      umgestellt, dunkler Modus erzwingbar, vier Paletten je für hell und
      dunkel; Abschnitt „Darstellung“ in den Einstellungen, jede Wahl wird
      sofort gespeichert; Kopie der letzten Darstellung im Browser für den
      Start vor der ersten Serverantwort; `theme-color` folgt der Darstellung
- [x] **[M]** Layouts Kompakt und Galerie in `styles/layouts.css`, ohne
      zweites Markup; Bewertung in Listen dort als ein Stern mit Zahl
- [ ] **[M]** Auf einem echten iPhone prüfen, als App vom Home-Bildschirm: alle
      drei Layouts je hell und dunkel; Farbe und Lesbarkeit der Statusleiste,
      vor allem bei erzwungenem Modus entgegen dem Gerät; Abstand des Docks
      (Galerie) zum Home-Indikator; Kopfbereich ohne Kopfzeile (Kompakt,
      Galerie) im Querformat neben der Notch. Geprüft ist bisher nur in
      Chromium bei 390 × 844 und 1100 × 800
- [ ] **[S]** Aufblitzen beim Kaltstart beheben, wenn ein Modus entgegen dem
      Gerät erzwungen ist: bis das Bundle läuft, gilt die Media-Query. Braucht
      ein Skript, das vor dem Stylesheet läuft – ein Inline-Skript verbietet
      die CSP, eine eigene Datei in `web/public/` wäre reines JavaScript und
      berührt damit die Festlegung „TypeScript im gesamten Repo“. Erst
      angehen, wenn es auf dem Gerät stört, und dann mit dem Projektinhaber
      abstimmen
- [ ] **[S]** Manifest: `theme_color` und `background_color` stehen fest auf
      den Farben des klassischen hellen Layouts, weil das Manifest beim Bau
      entsteht. Prüfen, ob das beim Start der installierten App sichtbar ist
- [ ] **[S]** Aktualisierungshinweis, Offline-Hinweis und Synchronisations-Rückfrage
      in den drei Layouts auf dem Gerät ansehen (liegen über der Navigation
      und rechnen mit `--nav-height`)

---

## Backlog (nach dem MVP)

- [x] Fotos in der Vorschau und in der Galerie zuschneiden, drehen und mit einem Portrait-Effekt bearbeiten
- [ ] Fotoeditor auf einem echten iPhone prüfen: Ausschnitt aufziehen, Fokus antippen,
      Dialoghöhe mit `100dvh`, dazu alle drei Layouts in beiden Modi
- [x] Ersetzen eines Galeriefotos offline vormerken (Warteschlange wie bei der
      Erfassung, eigener Object Store `photoReplacements`)
- [ ] Ein Galeriefoto, dessen Bild in voller Größe noch nicht geladen war, lässt
      sich offline nicht im Editor öffnen; prüfen, ob die Detailansicht das
      Vollbild vorab laden soll oder ob die Einschränkung genügt
- [ ] Offline-Ersetzen auf einem echten iPhone prüfen: Vormerken nach
      Verbindungsabbruch, Hinweis in der Galerie, Übertragung nach Neustart der App
- [x] Entwurf einer Produkterfassung samt Foto beim Zurücknavigieren wiederherstellen
- [x] Ebenso auf der Produktseite: geöffnetes Bearbeiten-Formular, ungespeicherte
      eigene Bewertung und angefangener Preis bleiben am Verlaufseintrag und
      kommen beim Zurückwischen wieder (abgestimmt mit dem Projektinhaber am
      24.11.2026)
- [x] Mehrere Fotos pro Produkt inklusive Sortierung
- [x] Attribut „Sorte“ am Produkt (Name „5 Minuten Terrine“, Sorte „Spaghetti
      Bolognese“), auch in Suche, Export und Offline-Erfassung
- [ ] Tags mit Autovervollständigung (Kategorien sind seit M16 eine vorgegebene
      Liste der Verwaltung, freie Kategorien damit vom Tisch)
- [x] Papierkorb mit Wiederherstellung statt endgültigem Löschen
- [x] Export nach CSV und JSON, Import zum Umzug
- [x] Offline-Erfassung mit Sync-Queue (IndexedDB) und Konfliktbehandlung
- [x] Bewertungsskala von 0–5 auf 0–10 Sterne erweitern – halbe Sterne bleiben
      draußen, die feineren Abstufungen stehen stattdessen auf der Skala selbst
- [ ] Statistiken: Bewertungsverteilung, meistbewertete Marken
- [ ] Globale Statistik-Seite mit Kennzahlen für den ganzen Katalog: Anzahl
      erfasster Produkte, Anzahl Bewertungen, Anzahl Fotos, Größe der
      Datenbank, Größe aller Fotos zusammen, Anzahl Nutzer, ggf. weitere
      interessante Kennzahlen (z. B. Durchschnittsbewertung, Produkte ohne
      Bewertung, Aktivität je Nutzer)
- [x] Anzeigename je Konto, selbst gesetzt und selbst geändert: der Name, unter
      dem die anderen im Haushalt eine Bewertung, einen Preis oder einen
      Papierkorb-Eintrag sehen. Bewusst ohne Eindeutigkeit; Anmeldung und
      Verwaltung laufen weiter über den Benutzernamen
- [x] Katalogfilter „von mir erstellt“ neben „von mir bewertet“ (beide
      zusammen: UND), dazu der Ersteller auf der Produktseite
- [x] Checkbox „Sonderpreis“ bei der Preiserfassung (Spalte `prices.special`,
      Migration `0011`); der günstigste erfasste Preis lässt Sonderpreise aus,
      der günstigste Sonderpreis steht in einer eigenen Zeile. Nicht bei
      Gerichten; mit Export/Import und Offline-Erfassung
- [x] Preisformular: „Sonderpreis“ heißt „Aktionspreis“, die Checkbox steht
      rechts neben dem halb so breiten Betragsfeld, der Hinweis unter dem
      Betrag („Komma oder Punkt, beides geht“) entfällt
- [x] Katalog aufgeräumt: nur die Suchzeile sichtbar, Filter und Sortierung
      hinter „Zusätzliche Filter“; neuer Filter „Enthält Preis“ (`hasPrice`)
- [x] Katalog mit Suchzeile und direkter Auswahl der Art. Weitere Filter
      einschließlich „Enthält Preis“ (`hasPrice`) und Sortierung aufklappbar
- [x] Anmeldung, Katalog und Navigation für kleine und große Bildschirme
      überarbeiten. Direkter Link zur eigenen Bewertung in allen drei Layouts
- [x] „Kategorie auswählen“ als Platzhalter der zusätzlichen Kategorien
- [x] Markierung „Preisbeobachtung“ am Eintrag (Spalte `products.price_watch`,
      Migration `0012`): nur wegen des Preises erfasste Artikel blendet der
      Katalog ohne Suchbegriff aus, bei einer Suche erscheinen sie; Filter
      „Preisbeobachtungen“ mit „nur bei Suche“, „immer anzeigen“, „nur
      diese“. Produktseite, Bewertung, Fotos und Notizen bleiben unverändert
      (abgestimmt mit dem Projektinhaber am 01.11.2026); mit Export/Import und
      Offline-Erfassung
- [x] Katalog: Findet eine Suche nach einer gültigen EAN (gescannt oder
      getippt) nichts, bietet der Hinweis „Neuen Artikel erfassen“ mit
      vorbelegter EAN an (`/products/new?ean=…`). Sind außer der Suche Filter
      gesetzt, fragt die Seite erst `GET /products/by-ean/:ean` und führt zum
      Artikel, wenn ihn nur die Filter ausblenden (abgestimmt mit dem
      Projektinhaber am 02.11.2026)
- [x] Anlegeformular: ersten Preis gleich mit erfassen, zugeklappt hinter
      „Preis erfassen“ über dem Foto (bei Gerichten „Kosten erfassen“);
      „Preisbeobachtung“ steht dort als letzte Option. Zuklappen versteckt nur,
      die zugeklappte Schaltfläche fasst den Inhalt zusammen. Produkt und Preis
      in einer Transaktion (`price` in `POST /api/v1/products`), offline in
      derselben Erfassung (abgestimmt mit dem Projektinhaber am 21.11.2026)
- [ ] Anlegeformular: Meldet das Anlegen `409`, weil jemand anders die EAN
      inzwischen erfasst hat, geht ein eingegebener Preis mit den übrigen
      Feldern verloren; anbieten, ihn beim vorhandenen Produkt zu erfassen
- [ ] Aktionspreis-Markierung an vorhandenen Preiseinträgen nachträglich
      setzen oder entfernen – bisher gibt es kein Bearbeiten eines Preises,
      nur Erfassen und Löschen (vom Projektinhaber am 30.10.2026 vorerst
      zurückgestellt)
- [x] Einstellungsseite: Abschnitt „Verwaltung“ zwischen „Konto“ und
      „Anzeigename“ statt am Ende
- [x] Fremde Bewertungen sichtbar machen: wer im Haushalt hat wie viele Sterne vergeben – bisher liefert die API nur Durchschnitt, Anzahl und die eigene Bewertung
- [x] FTS5-Suche nachrüsten, falls die `LIKE`-Suche mit wachsendem Katalog spürbar langsam wird
- [x] Freitextsuche findet auch Kategorien, ganz oder als Teilwort („thermo“
      findet „Thermomix“), ohne Rücksicht auf Groß-/Kleinschreibung und
      Akzente; jedes Wort des Suchbegriffs wird einzeln geprüft
- [x] Produktkarten in den Listen immer vierzeilig (Name, Sorte, Marke,
      Sterne), damit die Liste gleichförmig aussieht: leere Sortenzeile bleibt
      stehen, Durchschnitt neben den Sternen in der Kurzform „9,0 (2)“
- [x] Laufende Version oben rechts in den Einstellungen: die des App-Bundles,
      dazu die des Servers, wenn sie abweicht
- [x] Kreuz rechts im Suchfeld des Katalogs, nur bei Eingabe sichtbar: leert
      die Suche sofort, lässt die übrigen Filter stehen und setzt den Fokus
      zurück ins Feld
- [x] Abmelden nur noch auf der Einstellungsseite, nicht mehr in der
      Kopfzeile; dort bleibt „Angemeldet als …“ stehen
- [x] Lokale Abmeldung auch offline ausführen; Anfrage, Sitzungsbereinigung und
      Navigation über die Einstellungen gemeinsam absichern (Review PR #48)
- [ ] TOTP-Zweitfaktor
- [ ] Optionale Delegation der Authentifizierung an Reverse-Proxy-SSO
- [x] Preisverlauf und Einkaufsort je Produkt
- [ ] Teilen einer Produktansicht per zeitlich begrenztem Link
- [ ] Barrierefreiheitsdurchgang (Fokusreihenfolge, Kontraste, Screenreader)
- [ ] Mehrere Fotos gleichzeitig auswählen und hochladen (die Ansicht nimmt bewusst eines nach dem anderen)
- [ ] PostgreSQL als alternatives Backend, falls jemals nötig

## Web Push

- [x] Server-Konfiguration, Freigabe durch App-Admin und Abo pro Installation.
- [x] Testmitteilung an das Gerät mit Workbox-Service-Worker.
