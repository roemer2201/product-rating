# product-rating

Selbst-hostbare Web-App zum Erfassen und Bewerten von Produkten: EAN scannen oder
eingeben – oder ohne Barcode erfassen, auch Selbstgekochtes –, Foto hinterlegen,
0–10 Sterne vergeben. Die App läuft als PWA und lässt
sich unter iOS zum Home-Bildschirm hinzufügen.

> **Status:** Der MVP aus Abschnitt 1 ist gebaut – Server, Oberfläche,
> Docker-Image und Debian-Paket. Die Version steigt mit jedem Merge und steht in
> `package.json`, `product-rating version` nennt sie. Was noch offen ist und was als
> Nächstes kommt, steht in [TODO.md](TODO.md); was wann warum entschieden wurde,
> in [HISTORY.md](HISTORY.md). Die `1.0.0` bekommt die erste Installation, die
> im Alltag läuft (Abschnitt 9.1).

---

## 1. Funktionsumfang

**MVP**

- Anmeldung mit Benutzername und Passwort (Session-Cookie)
- EAN per Kamera scannen (EAN-13, EAN-8, UPC-A) oder manuell eingeben
- Produkt anlegen und bearbeiten: Name, Sorte, Marke, Kategorien, Notizen
- Einträge ohne EAN: Gerichte und Rezepte („Spaghetti“, Sorte „Bolognese“,
  Quelle „nach Oma“) sowie Produkte ohne Barcode (Bäcker, Theke, Markt); beim
  Anlegen zeigt das Formular ähnlich benannte Einträge, einen Barcode kann ein
  Produkt später bekommen
- Kategorien aus einer Liste, die Administratoren in der Verwaltung vorgeben;
  mehrere je Produkt, „häufig genutzte“ stehen im Formular zum Ankreuzen
- Beliebig viele Fotos pro Produkt aufnehmen oder hochladen, in fester
  Reihenfolge; das erste ist das Hauptbild
- Bewertung von 0 bis 10 Sternen, optional mit Kommentar – die eigene ist
  änderbar, die der anderen im Haushalt sichtbar
- Preisverlauf je Produkt mit Einkaufsort, bei Gerichten die Kosten pro Portion
- Produktliste mit Volltextsuche (Name, Sorte, Marke, EAN, Kategorie) und Filter/Sortierung
  nach Bewertung und Art (Produkt oder Gericht)
- Papierkorb: Gelöschtes lässt sich zurückholen
- Offline erfassen: Ohne Verbindung Eingetipptes wartet auf dem Gerät und geht
  später von selbst hoch, inklusive Rückfrage bei widersprüchlichen Bewertungen
- Darstellung je Konto: drei Layouts (Klassisch, Kompakt, Galerie), heller oder
  dunkler Modus oder der des Geräts, vier Farbpaletten – gewählt in den
  Einstellungen, gültig auf jedem Gerät des Kontos
- Export nach JSON und CSV, Import zum Umzug (Kommandozeile)
- Installierbar als PWA auf dem iOS-Home-Bildschirm
- Optionales Web Push mit Freigabe durch den App-Admin und Anmeldung pro Gerät

**Später** (siehe [TODO.md](TODO.md), Abschnitt Backlog)

- Tags mit Autovervollständigung, Statistiken
- Zweiter Faktor, SSO über den Reverse Proxy

---

## 2. Architektur

Eine containerisierbare Anwendung: REST-API und ausgeliefertes Frontend in einem
Prozess, Daten in SQLite, Fotos als Dateien auf der Platte.

```
[iOS Safari / Home-Bildschirm-PWA]
        │ HTTPS
[Reverse Proxy: nginx | Apache | Caddy  – TLS-Terminierung]
        │ HTTP (127.0.0.1:8080)
[product-rating: Fastify-API + statisches Frontend]
        ├── <paths.database>   SQLite (WAL-Modus)
        └── <paths.uploads>    Detailbilder + Thumbnails (WebP)
```

Beide Speicherorte sind frei konfigurierbar (siehe Abschnitt 6).

Die Oberfläche liefert der Server selbst aus, sobald `server.static_dir` auf das
gebaute Bundle zeigt (Container: `/app/web`, Debian-Paket:
`/opt/product-rating/web`). Damit sieht der Browser eine einzige Herkunft –
genau das, worauf Session-Cookie und Origin-Prüfung aufbauen –, und der Reverse
Proxy braucht nur eine `proxy_pass`-Regel statt eines zweiten Wurzelverzeichnisses.
Dateien unter `/assets/` tragen einen Inhalts-Hash im Namen und werden mit
`immutable` für ein Jahr ausgeliefert, alles andere – `index.html`, `sw.js`,
Manifest, Icons – mit `no-cache`, damit eine neue Version wirklich ankommt. Bleibt
`static_dir` leer, ist die Anwendung reine API; so läuft die Entwicklung, wo der
Vite-Server die Oberfläche ausliefert.

### Technologie-Entscheidungen

| Ebene          | Wahl                                    | Begründung |
|----------------|-----------------------------------------|------------|
| Backend        | Node.js 22 LTS + TypeScript + Fastify   | Eine Sprache im ganzen Repo, kleiner Footprint |
| DB-Zugriff     | Drizzle ORM + better-sqlite3            | Typsichere Queries, versionierte SQL-Migrationen, offener Weg zu PostgreSQL |
| Datenbank      | SQLite im WAL-Modus                     | Keine zweite Instanz nötig, Backup = Datei kopieren, ausreichend für Einzelplatz-/Haushaltsbetrieb |
| Frontend       | React + Vite + TypeScript               | Standard-Toolchain, gute PWA-Integration |
| Routing        | React Router (deklarativ)               | Reicht für eine Handvoll Ansichten; Daten kommen aus dem Query-Cache, nicht aus Router-Loadern |
| Serverstatus   | TanStack Query                          | Cache, Nachladen und Fehlerzustände an einer Stelle statt in jeder Ansicht von Hand |
| Styling        | Eigenes CSS mit Custom Properties       | Ein Token-Satz plus je ein Block für hell und dunkel ist weniger Ballast als ein Framework samt Klassenvokabular |
| PWA            | `vite-plugin-pwa` (Workbox)             | Manifest und Service Worker aus einer Quelle |
| Barcode        | `zxing-wasm` im Browser                 | iOS Safari bietet **keine** `BarcodeDetector`-API; WASM-Decoder ist der verlässliche Weg |
| Bildverarbeitung | `sharp`                               | Re-Encoding, EXIF-Entfernung (inkl. GPS), Thumbnails |
| Passwort-Hash  | argon2id                                | Aktueller Standard |
| Konfiguration  | TOML-Datei + Umgebungsvariablen         | Kommentierbar, gut von Hand pflegbar, gut als Debian-`conffile` geeignet |

### 2.1 Aufbau der Weboberfläche

Die Oberfläche ist für ein Telefon in einer Hand gebaut: Navigation unten,
Scannen als hervorgehobene mittlere Schaltfläche, alle Bedienelemente
mindestens 44 Pixel hoch, Ränder über `env(safe-area-inset-*)`.

| Adresse | Ansicht |
|---|---|
| `/` | Katalog mit Suchzeile, Barcode-Suche und Direktauswahl für Produkte und Gerichte; weitere Filter und Sortierung über die Filtertaste neben der Suche; als Preisbeobachtung markierte Einträge erscheinen erst bei einer Suche oder über den Filter; findet die Suche nach einer gültigen EAN nichts, führt „Neuen Artikel erfassen“ zum Anlegeformular mit dieser EAN, blenden nur Filter den Artikel aus, „Artikel öffnen“ zu ihm |
| `/scan` | Scanner, primäre Aktion („Kamera starten“ im Kamerafeld); darunter „Ohne Barcode erfassen“ und die Eingabe von Hand |
| `/products/new?ean=…` | Anlegeformular mit vorbelegter EAN; über dem Foto aufklappbar „Preis erfassen“ mit dem ersten Preis und der Markierung „Preisbeobachtung“ |
| `/products/new?kind=dish` | Anlegeformular für ein Gericht oder Rezept, ohne EAN; aufklappbar „Kosten erfassen“ |
| `/products/new?kind=product` | Anlegeformular für ein Produkt ohne Barcode |
| `/products/:id` | Produkt: Foto, Durchschnitt, eigene Bewertung, Bearbeiten, Löschen |
| `/ratings` | Eigene Bewertungen |
| `/settings` | Konto, Verwaltung (nur Admin), Anzeigename, Darstellung, Benachrichtigungen, Passwort, eigene Sitzungen, Abmelden |
| `/admin` | Verwaltung (nur Administratoren): Übersicht über die Bereiche darunter |
| `/admin/categories` | Kategorienliste: anlegen, umbenennen, „häufig genutzt“, löschen |
| `/admin/invites` | Einladungscodes erzeugen, weitergeben, zurückziehen |
| `/admin/users` | Konten: Rolle, Sperre, Passwort und Passwort-Links |
| `/admin/trash` | Papierkorb: zurückholen oder endgültig entfernen |
| `/admin/push` | Web Push für die Instanz freigeben oder sperren |
| `/login`, `/register` | Anmeldung und Registrierung mit Einladungscode |

Wer aus einem Produkt zum Katalog zurückwischt, erhält Suchtext, Filter und
Sortierung dieses Besuchs zurück. Bei eingeklappten Filtern lässt sich jede
aktive Auswahl direkt über der Trefferliste einzeln entfernen. Über „Katalog“
in der Navigation beginnt eine neue Suche. Abmelden oder Neuladen verwirft
die gemerkten Ansichten. Wurde eine Kategorie zwischenzeitlich gelöscht,
entfällt ihr Filter beim Zurückkehren.

Ebenso gehen **ungespeicherte Eingaben** nicht verloren, wenn man versehentlich
auf „Katalog“ oder einen anderen Bereich tippt und dann zurückwischt
(`web/src/components/ProductDrafts.tsx`). Das betrifft das Formular für ein
neues Produkt samt Foto, auf der Seite eines vorhandenen Produkts das geöffnete
Bearbeiten-Formular, eine geänderte, noch nicht gespeicherte eigene Bewertung
und einen angefangenen Preis. Die Eingaben hängen am Eintrag im Browserverlauf:
Zurückwischen bringt sie wieder, ein neuer Aufruf desselben Produkts aus dem
Katalog beginnt in der normalen Ansicht. Während eines Speichervorgangs
bleibt das betreffende Formular auch nach dem Zurückkehren gesperrt.
Erfolgreiches Speichern und Offline-Vormerken beenden den jeweiligen Entwurf.
Abbrechen verwirft die Korrektur. Neuladen und Abmelden verwerfen alle
Entwürfe, da sie im Arbeitsspeicher der App liegen. Wer ein wiederhergestelltes
Bearbeiten-Formular speichert, überschreibt Änderungen, die jemand anders am
Produkt inzwischen gemacht hat – wie bei einem Formular, das lange offen war.

Die Adressen sind wie der übrige Code englisch; deutsch ist ausschließlich, was
auf dem Bildschirm steht. Sämtliche Oberflächentexte liegen in
`web/src/lib/strings.ts`, damit eine spätere Übersetzung eine Datei betrifft und
nicht dreißig Komponenten.

**Anmeldung.** `RequireAuth` liegt vor allen Ansichten hinter dem Login und
unterscheidet drei Fälle: solange die Sitzung geprüft wird, wartet der Schirm;
ist der Server nicht erreichbar, erscheint ein Hinweis mit Wiederholung –
Unerreichbarkeit ist kein Abmelden; nur ein eindeutiges „niemand angemeldet“
führt zur Anmeldemaske, zusammen mit der ursprünglich gewünschten Adresse, zu
der es nach dem Anmelden zurückgeht. Der zweite Fall zerfällt seit dem Service
Worker noch einmal: weiß das Gerät selbst, dass es offline ist, steht dort die
Offline-Erklärung statt „der Server meldet einen Fehler“.

**Fehlerbehandlung.** Der API-Client (`web/src/lib/api.ts`) ist die einzige
Stelle, die HTTP kennt. Jede fehlgeschlagene Anfrage – auch eine abgerissene
Verbindung – wird zu einem `ApiError`, dessen Meldung bereits der deutsche Satz
für die Oberfläche ist; die englische Serverantwort bleibt für die Konsole
daneben erhalten. Übersetzt wird nicht der Text des Servers, sondern sein
Fehlercode samt `details`: `field` zeigt an, an welchem Eingabefeld die Meldung
steht, und Angaben wie die Mindestlänge eines Passworts oder die Wartezeit nach
zu vielen Anmeldeversuchen wandern in den Satz. Ein `401` an beliebiger Stelle
schreibt der Query-Cache in die Sitzungsabfrage – damit landet die Nutzerin auf
der Anmeldemaske statt vor einem Schirm voller fehlschlagender Anfragen.

**Zwischenspeicher.** Die Cache-Zeiten stehen gesammelt in
`web/src/lib/queries.ts`: fünf Minuten für die Sitzung, dreißig Sekunden für den
gemeinsamen Katalog (jemand anderes im Haushalt kann etwas geändert haben), eine
Minute für die eigenen Bewertungen. Eine wegen falscher Eingabe abgelehnte
Anfrage wird nicht wiederholt, eine abgerissene Verbindung schon.

**Ziehen zum Aktualisieren.** Am Anfang des Katalogs weiter nach unten gezogen,
kommt ein Aktualisieren-Symbol hervor; ab 64 Pixel geladener Strecke lädt das
Loslassen Liste und Kategorien neu. Die Geste steckt in
`web/src/components/PullToRefresh.tsx`, greift nur am Seitenanfang und nimmt
dem Browser den Bildlauf erst ab, wenn sie ihn wirklich übernimmt.

**Verwaltung.** Erreichbar über die Einstellungen, nicht über die Navigation:
sie wird ein paar Mal im Leben einer Instanz gebraucht, die Navigation gehört
dem Alltag. `/admin` ist eine Übersicht mit je einem Eintrag für Kategorien,
Einladungen, Nutzer und Papierkorb, jeder Bereich hat eine eigene Ansicht mit
einem Weg zurück. Die Rollenprüfung sitzt einmal in
`web/src/components/AdminLayout.tsx` um alle fünf Ansichten herum – ein Konto
ohne Rolle landet wieder in den Einstellungen; die eigentliche Sperre ist
ohnehin der Server, der jede dieser Routen mit `403` beantwortet.

**Darstellung.** Jedes Konto wählt in den Einstellungen drei Dinge
unabhängig voneinander; jede Wahl wird sofort gespeichert und gilt auf allen
Geräten des Kontos. An den Funktionen ändert keine davon etwas.

| Wahl | Werte | Wirkung |
|---|---|---|
| Layout | Klassisch, Kompakt, Galerie | Anordnung der Ansichten |
| Modus | System, Hell, Dunkel | „System“ folgt dem Gerät, die beiden anderen übersteuern es |
| Farbpalette | Blau, Wald, Beere, Graphit | Akzentfarbe, je für hell und dunkel |

| | Klassisch | Kompakt | Galerie |
|---|---|---|---|
| Listen | Karten mit Foto und eigener Bewertungszeile, ab 48 rem zweispaltig | Zweizeiler mit Trennlinien | Kacheln unter dem Foto, zwei je Reihe (ab 36 rem drei, ab 58 rem vier) |
| Bewertung in Listen | Punktzahl von 10 und Sternreihe | Punktzahl neben dem Namen | Punktzahl auf dem Foto |
| Kopfzeile auf dem Handy | App-Name und Konto | entfällt | entfällt, großer Seitentitel |
| Navigation auf dem Handy | Leiste mit Beschriftung | flache Leiste, nur Symbole | schwebendes Dock mit Beschriftung |

Ab 58 rem Bildschirmbreite stehen App-Name, Konto und Hauptnavigation in
einer gemeinsamen Kopfzeile. „Artikel erfassen“ im Katalog öffnet die
Scanseite. Das Titelbild wird mit der App ausgeliefert und gehört zum
Offline-Cache der PWA.

Im Katalog schaltet „Alle / Produkte / Gerichte“ mit einem Tipp die Art des
Eintrags um. Suchtext und weitere Filter gelten dabei weiter. Auf dem Handy
beginnt die Trefferliste direkt unter diesen Bedienelementen. Die Karte öffnet
die Produktdetails. „Bewerten“ (in Kompakt und Galerie das Stiftsymbol) führt
direkt zur eigenen Bewertung. Erst „Bewertung speichern“ übernimmt die Eingabe.

Die Wahl gehört zum Konto und liegt auf dem Server (`users.appearance_*`,
`PATCH /api/v1/auth/profile`). Im Browser kommt sie als drei Attribute an
`<html>` an – `data-layout`, `data-scheme`, `data-palette` –, gesetzt von
`web/src/lib/appearance.ts`; die Liste der gültigen Werte steht einmal in
`shared/src/appearance.ts`. Darauf antworten zwei Dateien:
`web/src/styles/theme.css` (Modus und Paletten) und
`web/src/styles/layouts.css` (Kompakt und Galerie). `app.css` ist das
klassische Layout und kennt die Attribute nicht; jede Regel in `layouts.css`
beginnt mit `[data-layout=…]`, sodass ein Konto ohne Wahl nichts davon
ausführt.

Ein Layout ordnet nur um: Das Markup ist in allen dreien dasselbe. Was vom
Bildschirm verschwindet – die Beschriftung unter den Symbolen, die Reihe aus
zehn Sternen –, wird nur dem Auge entzogen und bleibt für Screenreader stehen.
Drei Dinge muss jedes Layout halten, weil der Rest der Oberfläche damit
rechnet: `--nav-height` nennt den Platz, den die Navigation unten belegt,
jedes Bedienelement bleibt mindestens `--tap-target` hoch, und Scannen ist der
hervorgehobene Eintrag.

Weil der Server vor dem ersten Bild nicht gefragt werden kann, merkt sich der
Browser die zuletzt gezeigte Darstellung (`localStorage`). Damit starten die
App, ein Start ohne Verbindung und die Anmeldemaske im gewohnten Aussehen;
maßgeblich bleibt, was `GET /api/v1/auth/me` antwortet. Auf einem gemeinsam
genutzten Gerät zeigt die Anmeldemaske deshalb die Darstellung des Kontos, das
zuletzt angemeldet war. Wer einen Modus entgegen dem Gerät erzwingt, kann beim
Kaltstart für einen Moment die Farbe des Geräts sehen: bis das Skript läuft,
gilt die Media-Query. Eine Abhilfe bräuchte ein Skript, das vor dem Stylesheet
läuft, und steht in [TODO.md](TODO.md).

Ein weiteres Layout oder eine weitere Palette braucht drei Stellen: den Wert in
`shared/src/appearance.ts`, die Regeln in `layouts.css` beziehungsweise
`theme.css` und den Namen in `strings.ts`. `web/src/styles/theme.test.ts`
schlägt fehl, wenn die Liste einen Wert nennt, den das Stylesheet nicht kennt,
wenn eine Layout-Regel ohne das Attribut auskäme oder wenn die beiden Kopien
des dunklen Modus – eine für das Gerät, eine für die ausdrückliche Wahl –
auseinanderlaufen. Die Paletten sind auf einen Kontrast von mindestens 4,5:1
geprüft, in beiden Modi.

**Kategorien im Produktformular.** Kategorien werden nicht getippt, sondern aus
der Liste der Verwaltung gewählt, mehrere je Produkt
(`web/src/components/CategoryPicker.tsx`). Die als „häufig genutzt“
markierten stehen immer als Checkboxen da; alle übrigen bietet eine
Auswahlliste „Kategorie auswählen“ an – ein natives `<select>`, das auf dem
iPhone das Auswahlrad öffnet. Was dort gewählt wurde, erscheint als Chip mit
einem ×, das die Kategorie wieder abnimmt. Eine Kategorie, die eine
Administratorin gelöscht hat, während das Formular offen war, wird beim
Speichern stillschweigend weggelassen; das Produkt trägt sie da ohnehin nicht
mehr.

**Scanner.** `web/src/lib/scanner.ts` kapselt Kamera und Decoder. Gelesen werden
nur EAN-13, EAN-8 und UPC-A; UPC-E bleibt bewusst außen vor, weil es als acht
Ziffern ankommt, die *keine* gültige EAN-8 sind. Das WebAssembly-Modul liegt im
eigenen Bundle. Der Scanner lädt es erst beim Start der Kamera vom eigenen Server
(dynamischer Import, eigener Chunk), damit die übrigen Ansichten das gute
Megabyte nicht mitbezahlen. Jeder gelesene Code läuft anschließend noch durch
`normaliseEan()`: der Katalog speichert ausschließlich, was die eigene
Prüfung akzeptiert.

Die Kamera startet nicht von selbst, sondern auf Tastendruck – sie kostet Akku
und schaltet die Anzeigeleuchte des Telefons ein. Jeder Grund, aus dem sie
ausfällt, hat einen eigenen Satz: fehlendes HTTPS, verweigerte Berechtigung,
keine Kamera, Kamera belegt. Die Eingabe von Hand steht immer daneben, nicht
erst hinter einem Fehler.

**Fotos.** Zwei Schaltflächen führen zum selben Ziel: „Foto aufnehmen“ trägt
`capture="environment"` und öffnet auf dem Telefon unmittelbar die Kamera,
„Bild auswählen“ trägt das Attribut nicht und öffnet die Fotomediathek. Die
zweite ist kein Beiwerk – iOS lässt hinter einem `capture`-Feld nichts anderes
zu, ein bereits vorhandenes Bild wäre sonst unerreichbar. Vor dem Upload
verkleinert der Browser das Bild auf 2048 Pixel
Kantenlänge (`web/src/lib/image.ts`) – ein iPhone-Foto von vier Megabyte über
eine Mobilverbindung zu schicken, damit der Server neun Zehntel davon wegwirft,
ist Wartezeit für nichts. Das ist eine Höflichkeit, keine Prüfung: kann der
Browser das Format nicht dekodieren (HEIC außerhalb von Safari), geht das
Original hoch und `sharp` erledigt es. Der Fortschrittsbalken braucht
`XMLHttpRequest`; `fetch` kann den Fortschritt eines Requestbodys nicht melden.

„Bearbeiten“ öffnet in der Vorschau und bei eigenen Galeriefotos einen Editor.
Der Ausschnitt lässt sich im Bild aufziehen, und jede Drehung erfolgt in
90-Grad-Schritten. Für den Portrait-Effekt legt ein Tipp den Mittelpunkt des
scharfen Bereichs fest. Der Bereich ist ein Kreis, dessen Radius sich als
Anteil der kürzeren Bildkante einstellen lässt; der Rand geht weich in den
unscharfen Hintergrund über. Ohne Zeiger geht beides mit der Tastatur: Die
Pfeiltasten verschieben Ausschnitt oder Fokus, mit Umschalt ändern sie die
Größe des Ausschnitts. Der Browser verarbeitet das Bild lokal.
Bei einem Galeriefoto ersetzt erst „Foto ersetzen“ das bisherige Bild.
Erreicht das Speichern den Server nicht, bietet der Editor „Offline merken“
an; das bearbeitete Bild wartet dann in der Warteschlange (Abschnitt 2.3).

Dieselben zwei Schaltflächen stehen auf dem Formular für ein neues Produkt
(`web/src/components/PhotoPicker.tsx` ist der gemeinsame Teil): Wer nach einem
Scan ein unbekanntes Produkt anlegt, hat es gerade in der Hand, und ein Verweis
auf eine zweite Ansicht ist genau die Stelle, an der das Bild nicht entsteht.
Die Reihenfolge gibt der Server vor – ein Foto gehört zu einem Produkt –, also
wird erst angelegt und unmittelbar danach hochgeladen. Scheitert nur der Upload,
bleibt die Ansicht stehen und sagt es: das Produkt ist da, das Bild fehlt, und
daneben stehen „Upload wiederholen“ und der Weg zum Produkt. Ohne Verbindung
wandert das Bild in die Warteschlange, bei einem gescheiterten Anlegen zusammen
mit den eingegebenen Feldern, danach allein – der Abgleich findet das Produkt
über seine EAN wieder.

Auch der **erste Preis** lässt sich gleich beim Anlegen erfassen: Wer am Regal
steht, hat das Preisschild vor Augen. Damit das Formular auf dem Telefon nicht
unnötig lang wird, liegen die Felder hinter der Schaltfläche „Preis erfassen“
über dem Foto, zugeklappt wie die zusätzlichen Filter im Katalog
(`web/src/components/PriceEntry.tsx`). Aufgeklappt stehen dort dieselben Felder
wie auf der Produktseite (`PriceFields.tsx` ist der gemeinsame Teil) und als
letzte Option die Markierung „Preisbeobachtung“, die beim Anlegen nur als
Folge eines Preises Sinn ergibt; beim Bearbeiten steht sie weiter direkt im
Formular. **Zuklappen versteckt nur:** Was eingetragen ist, wird mit dem
Produkt gespeichert, und die zugeklappte Schaltfläche nennt es in einer zweiten
Zeile („2,49 · Wochenmarkt · Preisbeobachtung“). Ist ein Preis begonnen – ein
Einkaufsort, eine Notiz, ein Aktionspreis oder ein abweichendes Datum –, aber kein
gültiger Betrag eingetragen, klappt der Bereich auf und sagt es, statt die Angaben
stillschweigend zu verwerfen. Bei einem Gericht heißt der Bereich „Kosten
erfassen“, wie auf der Gerichtsseite ohne Einkaufsort und Aktionspreis.
Gespeichert wird in **einer** Anfrage (`price` in `POST /api/v1/products`,
Abschnitt 4.3); ein Zwischenstand „Produkt da, Preis fehlt“ entsteht so nicht.
Ohne Verbindung nimmt „Offline merken“ den Preis mit in die Erfassung. Meldet
das Anlegen `409`, weil jemand anders die EAN inzwischen erfasst hat, führt der
Hinweis zum vorhandenen Produkt; der eingegebene Preis ist dort noch einmal
einzutragen (TODO.md).

### 2.2 PWA: Installation, Offline-Verhalten und Aktualisierung

`vite-plugin-pwa` erzeugt das Manifest und ergänzt den Service Worker
`web/src/sw.ts` mit der Workbox-Precache-Liste. Die App meldet sich als
`display: standalone`, deutschsprachig, im Hochformat.

**Icons.** Das Zeichen ist ein Barcode über einer Reihe von fünf Sternen auf
grünem Grund (`#16a34a`, Sterne `#ffc93c`) – Scannen und Bewerten, die beiden
Dinge, um die es in der App geht. Gezeichnet ist es auf dem 360er-Raster der
Vorlage: Balkenbreiten im Verhältnis 1:2:3, Sterne im Abstand von 50 Einheiten.
Handgepflegt sind nur zwei SVG-Dateien in `web/public/`: `icon.svg`
mit abgerundeten Ecken für alles, was das Symbol unverändert anzeigt, und
`icon-maskable.svg` randlos und kleiner gezeichnet, weil Android und iOS ihre
eigene Form daraus schneiden – sichtbar bleibt garantiert nur der innere Kreis
mit 80 % Durchmesser. Alles Übrige entsteht daraus mit `npm run icons`
(`web/scripts/generate-icons.ts`, rendert mit `sharp`): 192 und 512 Pixel je
Variante sowie das `apple-touch-icon` mit 180 Pixeln. Die PNG-Dateien liegen im
Repository, damit ein Produktionsbau ohne das native Modul auskommt.

**iOS.** Vom Manifest liest iOS beim Hinzufügen zum Home-Bildschirm nichts:
Standalone-Modus, Name unter dem Symbol und Symbol selbst kommen aus den
`apple-*`-Metatags in `web/index.html`. Für die Statusleiste steht dort
`default` und nicht `black-translucent` – letzteres erzwingt weiße Symbole, die
auf der hellen Kopfzeile verschwinden. Die Farbe der Leiste kommt aus
`theme-color`, das zweimal mit `media`-Abfrage gesetzt ist, weil das Manifest
nur eine Farbe kennt. Sobald das Skript läuft, schreibt `lib/appearance.ts` in
beide die Farbe am oberen Bildschirmrand der gewählten Darstellung – gelesen
aus dem Stylesheet (`--color-chrome`), nicht ein zweites Mal im Code
festgehalten. Das Manifest selbst bleibt bei den Farben des klassischen hellen
Layouts; es wird beim Bau geschrieben und kennt kein Konto. `viewport-fit=cover` und `env(safe-area-inset-*)` sorgen
dafür, dass die untere Navigationsleiste nicht unter dem Home-Indikator liegt.
`format-detection: telephone=no` verhindert, dass Safari eine 13-stellige EAN in
einen Telefonlink verwandelt.

**Was gecacht wird – und was nicht.** Vorgehalten wird die App-Shell: HTML, JS,
CSS, Icons, Manifest, zusammen knapp 500 kB. Bewusst **nicht** dabei:

- **`/api/v1/…`** – überhaupt keine `runtimeCaching`-Regel. Ein veralteter
  Katalog wäre lästig, ein veraltetes `GET /auth/me` würde das falsche Konto
  anzeigen, und Fotos kommen über eine authentifizierte Route mit
  `Cache-Control: private`. Was sich zu behalten lohnt, hält TanStack Query im
  Speicher.
- **Das WebAssembly des Decoders** (gut ein Megabyte) – es wird erst beim Start
  der Kamera geholt. Ein offline gelesener Barcode landet in der Warteschlange
  (2.3), nachschlagen lässt er sich aber erst wieder mit Verbindung.

Jede Adresse der App wird offline aus der zwischengespeicherten `index.html`
beantwortet (Workbox `NavigationRoute`), `/api/` ausdrücklich nicht – eine Anfrage, die
den Server erreichen muss, soll als Anfrage scheitern und nicht HTML bekommen.
Damit startet die App ohne Netz, statt die Fehlerseite des Browsers zu zeigen;
sie erklärt dann selbst, was fehlt: ein Streifen über der Navigation, solange
nur nichts gespeichert werden kann, und ein ganzer Schirm, wenn gar nichts
geladen werden konnte.

### 2.3 Offline erfassen und nachträglich übertragen

Der Katalog ist offline **nicht** lesbar – siehe oben, `/api/v1/…` wird bewusst
nicht gecacht. Erfassen geht trotzdem, und genau darum geht es: Man steht im
Laden, im Keller, im Funkloch.

**Die Einheit ist eine Erfassung, kein API-Aufruf.** Gespeichert wird „ich stand
vor diesem Artikel, und das habe ich dazu zu sagen“: die EAN, dazu wahlweise
Produktdaten, eine Bewertung, ein Preis und Fotos. Ein Gerät ohne Verbindung
kann nämlich gar nicht wissen, ob es die EAN schon im Katalog gibt – die Absicht
festzuhalten statt des Requests ist das, was diese Frage später beantwortbar
macht. Die Warteschlange liegt in **IndexedDB** (`web/src/lib/offlineQueue.ts`),
nicht in `localStorage`: Fotos sind `Blob`s und blieben dort nur als Base64 in
ein paar Megabyte Textquote übrig.

**Aufgelöst wird über die EAN** (`web/src/lib/sync.ts`), in dieser Reihenfolge:

1. **Produkt:** EAN nachschlagen. Gibt es sie nicht und trägt die Erfassung
   Produktdaten, wird das Produkt angelegt. Gibt es sie schon, **gewinnt der
   Katalog** – eine Offline-Notiz vom Regal überschreibt nicht, worauf sich der
   Haushalt seither geeinigt hat. Alles Weitere der Erfassung kommt trotzdem
   dazu, und genau deshalb lohnt es sich, sie aufzuheben.
2. **Preis** und **Fotos** – anhängend, deshalb wird mitgezählt, was schon oben
   ist: Ein Abbruch beim dritten Foto darf die ersten beiden nicht erneut
   hochladen.
3. **Bewertung** zuletzt, weil sie als Einzige strittig sein kann.

**Konfliktbehandlung.** Strittig ist genau ein Fall: Dasselbe Konto hat dasselbe
Produkt zwischenzeitlich woanders bewertet, **nach** dem Zeitpunkt der Erfassung.
Dann gilt nicht „der letzte gewinnt“ – keine der beiden Fassungen ist offensicht­
lich richtig, die vom Regal kann der frischere Eindruck sein, die von zu Hause
die überlegte Korrektur. Die Erfassung wechselt in den Zustand `conflict` und
stellt die Frage: „Meine Offline-Eingabe“ oder „Fassung vom Server“. Alles
andere ist entweder anhängend (Preis, Foto) oder über die EAN idempotent.

**Einträge ohne EAN bleiben vorerst außen vor.** Die Warteschlange findet alles
über die EAN wieder; ein Gericht oder ein Brot vom Bäcker hat keine. Scheitert
dort ein Speichern an der fehlenden Verbindung, erklärt die Oberfläche das,
statt „Offline merken“ anzubieten. Eine vom Gerät erzeugte Kennung als
Zuordnung steht in [TODO.md](TODO.md) (M17).

**Bearbeitete Galeriefotos** warten in derselben Datenbank, aber in einem
eigenen Object Store (`photoReplacements`, ab Datenbankversion 2). Sie sind
keine Erfassung: Wiedergefunden werden sie über das Foto, das sie ersetzen
sollen, nicht über eine EAN – deshalb gehen sie auch bei Gerichten ohne
Barcode. Je Konto und Foto wartet höchstens eine Bearbeitung; eine weitere
ersetzt die wartende. Die Galerie zeigt das vorgemerkte Bild mit dem Hinweis
„Änderung vorgemerkt“, und der Editor beginnt beim nächsten Mal dort statt beim
Bild auf dem Server, sodass sich zwei Bearbeitungen ohne Verbindung addieren.
Geht ein Speichern doch noch durch, verwirft es die wartende Bearbeitung.
Jeder Eintrag trägt dafür eine `revision`: Eine Antwort auf einen älteren
Upload löscht oder ändert nur den Stand, mit dem sie gesendet wurde. Eine
Bearbeitung, die währenddessen dazukam, wird nach dem Ersetzen auf die neue
Foto-ID umgehängt und ersetzt beim nächsten Lauf das Foto, wie es dann ist.

Übertragen werden sie im selben Lauf, nach den Erfassungen und nach denselben
Regeln. Strittig ist hier ein anderer Fall: Das Foto gibt es bei der
Übertragung nicht mehr (`404`), weil es gelöscht oder auf einem anderen Gerät
ersetzt wurde – Ersetzen vergibt eine neue Foto-ID. Der Eintrag wechselt dann
nach `conflict` und bietet „Als neues Foto hinzufügen“ oder „Verwerfen“ an.

Offline öffnen lässt sich ein Galeriefoto im Editor nur, wenn das Bild in
voller Größe schon im Browser-Cache liegt: beim Hauptfoto durch die große
Ansicht oben auf der Produktseite, bei den übrigen erst nach einer früheren
Bearbeitung – die Galerie selbst lädt nur Vorschaubilder, und der Service
Worker cacht `/api/v1/…` bewusst nicht. Sonst meldet der Editor, dass sich das
Bild nicht öffnen lässt. Der häufige Fall – die Verbindung reißt beim Speichern
ab – ist davon nicht betroffen.

**Haltbarkeit ist hier eine Zusage, kein Nebeneffekt.** Zwei Dinge, die man in
IndexedDB leicht falsch macht und die auf dem iPhone sofort auffallen:

- Ein Schreibvorgang gilt erst als erledigt, wenn die **Transaktion committet**
  ist, nicht wenn `request.onsuccess` gefeuert hat. Dazwischen liegt ein echtes
  Fenster: Wer die App aus dem App-Umschalter wischt, beendet den Prozess sofort,
  und was noch nicht committet war, ist weg – während die Oberfläche es längst
  mitgezählt hatte. `withStore` löst deshalb in `transaction.oncomplete` auf und
  schreibt mit `durability: 'strict'`, weil die Voreinstellung `relaxed` einen
  Commit melden darf, bevor die Bytes im Dateisystem sind.
- Beim ersten Schreiben wird `navigator.storage.persist()` angefragt. Ohne das
  ist der Speicher „best effort“: WebKit räumt ihn bei Platzmangel ab und löscht
  ihn nach sieben Tagen ohne Besuch. Eine Home-Bildschirm-App bekommt die Zusage
  in aller Regel ohne Rückfrage; lehnt der Browser ab, arbeitet die
  Warteschlange unverändert weiter, nur eben ohne diesen Schutz.

**Verworfen wird nichts von selbst.** Eine Erfassung, die der Server ablehnt
(etwa: das Produkt ist inzwischen gelöscht und die Erfassung trägt keine
Produktdaten), bleibt als `failed` mit der Begründung stehen; löschen kann sie
nur ein Mensch, mit zwei Klicks.

**Übertragen** wird beim Start der App und sobald der Browser wieder eine
Verbindung meldet, dazu von Hand über „Jetzt übertragen“ in den Einstellungen.
Bewusst **kein Timer**: Eine Warteschlange, die alle dreißig Sekunden im Keller
nachfragt, verbraucht Akku für eine Antwort, die sie schon kennt. Scheitert die
Übertragung am Netz, bricht der Lauf ab, statt die restliche Schlange gegen
dieselbe tote Leitung laufen zu lassen.

**In der Oberfläche** taucht das an drei Stellen auf: das Angebot „Offline
merken“ direkt unter dem fehlgeschlagenen Speichern (nur bei einem Fehler, der
das Gerät nie verlassen hat – eine abgelehnte Eingabe wird auch in einer Stunde
abgelehnt) – im Fotoeditor ebenso –, ein Streifen über der Navigation, solange
etwas wartet, und die Liste in den Einstellungen mit Zustand, Inhalt und den
nötigen Entscheidungen; bearbeitete Fotos dort mit Vorschaubild.

**Aktualisierung.** `registerType: 'prompt'`: eine neue Version übernimmt nicht
von selbst, sondern wartet und meldet sich sichtbar („Neue Version verfügbar“,
`web/src/components/UpdatePrompt.tsx`). Zwei Gründe – ein Neuladen mitten im
Anlegen eines Produkts wirft das Formular weg, und auf dem iOS-Home-Bildschirm
wird eine App nie wirklich geschlossen, weshalb der Browser von sich aus tagelang
nicht nach einer neuen Version fragen würde. Genau dagegen fragt die App
zusätzlich selbst: stündlich und jedes Mal, wenn sie in den Vordergrund kommt.
Nur der erste Service Worker übernimmt sofort (`clientsClaim`), damit die App
schon nach dem ersten Besuch einen Verbindungsabbruch übersteht.

**Für den Reverse Proxy heißt das:** `sw.js` und `index.html` dürfen nicht mit
langer Lebensdauer zwischengespeichert werden – sonst bleiben Geräte auf einem
alten Bundle stehen. Die Dateien unter `/assets/` tragen einen Hash im Namen und
dürfen dauerhaft gecacht werden. Die Anwendung setzt beide Header seit M10
selbst; die Beispielkonfigurationen (Abschnitt 7.3) reichen sie deshalb nur
durch und setzen bewusst keine eigenen Cache-Regeln.

---

## 3. Datenmodell

Produkte bilden einen **gemeinsamen Katalog** (eine EAN existiert höchstens
einmal), Bewertungen und Fotos gehören jeweils einem Nutzer. `kind` unterscheidet
Gekauftes (`product`) von Selbstgekochtem (`dish`); ein Gericht hat nie eine
EAN, ein Produkt kann ohne sein (`CHECK (kind = 'product' OR ean IS NULL)`).
Mehrere Einträge ohne EAN vertragen sich mit dem `UNIQUE`-Index, weil SQLite –
wie PostgreSQL – `NULL`-Werte darin als verschieden behandelt.

```
users     (id, username, display_name, email, password_hash, role,
           password_reset_required, appearance_layout, appearance_scheme,
           appearance_palette, created_at, disabled_at)
sessions  (id, user_id, expires_at, user_agent, created_at, last_seen_at)
password_resets (id = SHA-256 des Tokens, user_id, created_by, expires_at,
           used_at, created_at)
invites   (code, created_by, expires_at, used_by, used_at)
products  (id, kind, ean UNIQUE NULL, name, variant, brand, notes, price_watch,
           created_by, created_at, updated_at, deleted_at, deleted_by)
categories (id, name UNIQUE, frequent, created_at, updated_at)
product_categories (product_id, category_id)  PRIMARY KEY (product_id, category_id)
ratings   (id, product_id, user_id, stars 0..5, comment, created_at, updated_at)
           UNIQUE (product_id, user_id)
photos    (id, product_id, user_id, filename, mime, width, height,
           position, created_at)

prices    (id, product_id, user_id, cents, currency, shop, note, special,
           purchased_at, created_at)

products_fts (name, variant, brand, ean, product_id)  FTS5, Trigramme, per Trigger gepflegt
```

Die drei `appearance_*`-Spalten halten die Darstellung eines Kontos (2.1). Sie
sind einfacher Text ohne `CHECK` und dürfen leer sein: `NULL` heißt „nie
gewählt“ und wird als Standard gelesen, ebenso ein Wert, den diese Version
nicht kennt – etwa nach der Rückkehr von einer neueren.

Fotos werden **nicht** als BLOB in der Datenbank abgelegt: das Dateisystem ist
schneller, hält DB-Backups klein und erlaubt HTTP-Caching und Range-Requests.

---

## 4. Zugriff und Sicherheit

- **API:** REST unter `/api/v1/*`, JSON. Kernrouten: `GET /products`,
  `GET /products/by-ean/:ean`, `POST /products`, `PATCH /products/:id`,
  `PUT /products/:id/rating`, `POST /products/:id/photos`,
  `GET /media/:id?size=thumb|full`.
- **Sessions:** serverseitig in SQLite, Cookie `HttpOnly`, `SameSite=Lax` und
  signiert mit dem Secret aus `auth.secret_file`. Das Cookie trägt 32 zufällige
  Bytes, gespeichert wird nur deren SHA-256-Abdruck – aus der Datenbank lässt
  sich also kein benutzbares Cookie gewinnen. `Secure` wird gesetzt, sobald
  `server.base_url` mit `https://` beginnt; über reines HTTP würde der Browser
  ein `Secure`-Cookie kommentarlos verwerfen. Laufzeit standardmäßig 90 Tage mit
  rollierender Verlängerung – wichtig, damit die Home-Bildschirm-PWA nicht bei
  jedem Öffnen nach dem Passwort fragt. Einzelne Sessions lassen sich
  serverseitig sofort widerrufen.
- **Fehlerformat:** jede Fehlerantwort ist
  `{"error": {"code": "...", "message": "...", "details": {...}}}`. Unerwartete
  Fehler werden protokolliert, aber nur als `internal_error` beantwortet.
- **Uploads:** `multipart/form-data`, Größenlimit und MIME-Whitelist aus der
  Konfiguration, serverseitiges Re-Encoding mit `sharp`. Das entfernt EXIF-Daten
  (inklusive GPS-Position) und entschärft manipulierte Bilddateien.
- **Medienzugriff** ausschließlich über eine authentifizierte Route mit
  Berechtigungsprüfung – keine erratbaren Direktlinks im Webroot.
- **Härtung:** Rate-Limit auf die Anmeldung (je Adresse und je Benutzername),
  CSRF-Schutz über `SameSite=Lax` plus Origin-Prüfung, `/healthz`-Endpunkt.
  Bei schreibenden Anfragen muss die Herkunft aus `Origin` oder ersatzweise
  `Referer` zu `server.base_url` oder zu `server.trusted_origins` passen.
  Fehlen beide Angaben, ist die Anfrage nur ohne Sitzungscookie zulässig.
  Bei einer Ablehnung meldet die API `origin_rejected` (Abschnitt 8.4). Eine Anmeldung
  unter einem Namen, den es nicht gibt, kostet dieselbe argon2id-Prüfung wie
  eine echte – sonst verriete die Antwortzeit, wer hier ein Konto hat.
- **Grenzen:** JSON-Rumpf höchstens 1 MiB, je Upload eine Datei bis
  `uploads.max_file_size_mb`, und das Bild dahinter höchstens 100 Megapixel.
  Die Bytegrenze allein reicht nicht: ein einfarbiges PNG von einigen hundert
  Megapixeln passt in wenige Megabyte und würde beim Dekodieren den Speicher
  sprengen. Uploads haben bewusst **kein** Ratenlimit – wer hochladen darf, ist
  angemeldet und gehört zum Haushalt.
- **Härtungs-Header** setzt die Anwendung auf jeder Antwort selbst, für
  Oberfläche, API und Fehlerseiten gleichermaßen. Sie stehen an genau einer
  Stelle (`server/src/plugins/securityHeaders.ts`), damit Anwendung und Proxy
  nicht auseinanderlaufen:

  | Header | Wert | Warum |
  | --- | --- | --- |
  | `Content-Security-Policy` | `default-src 'self'` und die Ableitungen unten | Alles kommt aus dem eigenen Bundle |
  | `X-Content-Type-Options` | `nosniff` | Kein Raten am Content-Type vorbei |
  | `X-Frame-Options` | `DENY` | Dasselbe wie `frame-ancestors`, für ältere Browser |
  | `Referrer-Policy` | `same-origin` | Der eigene `Referer` bleibt – die Origin-Prüfung fällt darauf zurück |
  | `Permissions-Policy` | `camera=(self)`, Rest leer | Der Scanner braucht die Kamera, sonst nichts |
  | `Cross-Origin-Opener-Policy` | `same-origin` | Kein fremdes Fenster mit Zugriff |
  | `Cross-Origin-Resource-Policy` | `same-origin` | Fotos und Bundle sind nicht zum Einbetten da |

  In der Policy stehen neben `'self'` nur vier Zugeständnisse, jedes an einer
  Stelle der Oberfläche festgemacht: `'wasm-unsafe-eval'` im `script-src` für
  den WebAssembly-Decoder des Scanners (kein `eval()` von JavaScript),
  `blob:` im `img-src` für die Vorschau eines gerade aufgenommenen Fotos und im
  `media-src` für das Kamerabild, dazu `data:` im `img-src` für kleine
  Bilddateien, die der Bau in das Bundle einbettet. `'unsafe-inline'` kommt
  nirgends vor: der Bau erzeugt weder ein Inline-Skript noch einen Inline-Stil.
  `upgrade-insecure-requests` kommt dazu, sobald `server.base_url` mit `https://`
  beginnt.

  Nicht dabei ist `Strict-Transport-Security`. Der gehört dem, der TLS
  terminiert – die Anwendung dahinter spricht einfaches HTTP und kann nicht
  wissen, ob wirklich ein Zertifikat davorsteht. Die Proxy-Beispiele unter
  `packaging/examples/` setzen ihn deshalb, und sonst keinen.
- **Ausgehende Verbindungen nur für freigeschaltetes Web Push.** Der Server
  stellt Mitteilungen per HTTPS über bekannte Push-Dienste zu. Produktdaten
  werden lokal erfasst.

### 4.1 Routen zum Produktkatalog

Alle Routen setzen eine Anmeldung voraus. Der Katalog ist gemeinsam: jedes Konto
darf Produkte anlegen und korrigieren. Löschen bleibt Administratoren
vorbehalten, weil es fremde Bewertungen und Fotos mitnimmt.

| Route | Rolle | Zweck |
|---|---|---|
| `POST /api/v1/products` | angemeldet | Produkt oder Gericht anlegen (`kind`, EAN optional, erster Preis optional als `price`); belegte EAN → `409` mit `details.productId` |
| `GET /api/v1/products` | angemeldet | Liste mit Suche, Filtern, Sortierung und Cursor-Pagination |
| `GET /api/v1/products/by-ean/:ean` | angemeldet | Nachschlagen nach dem Scan |
| `GET /api/v1/products/:id` | angemeldet | Produkt inklusive Ersteller, eigener Bewertung, Durchschnitt, Anzahl, Fotos und aller Bewertungen |
| `PATCH /api/v1/products/:id` | angemeldet | Name, Sorte, Marke, Kategorien, Notizen oder Markierung `priceWatch` ändern; EAN einmalig nachtragen |
| `DELETE /api/v1/products/:id` | admin | Produkt in den Papierkorb legen (umkehrbar) |
| `GET /api/v1/trash` | admin | Inhalt des Papierkorbs, jüngste Löschung zuerst |
| `POST /api/v1/trash/:id/restore` | admin | Produkt aus dem Papierkorb zurückholen |
| `DELETE /api/v1/trash/:id` | admin | Produkt endgültig entfernen, samt Bewertungen, Fotos und Dateien |

**Papierkorb.** Löschen ist zweistufig. `DELETE /api/v1/products/:id` setzt
`deleted_at` und `deleted_by`: die Zeile bleibt mitsamt Bewertungen, Fotos und
Bilddateien liegen, jede lesende Abfrage sieht sie nur nicht mehr – Katalog,
Suche, „Meine Bewertungen“ und das Nachschlagen per EAN. Seine Kategorien
behält es; mitgezählt wird es bei ihnen nicht mehr.
Erst `DELETE /api/v1/trash/:id` löscht wirklich, und nur das entfernt die
Dateien von der Platte. Nach `app.trash_retention_days` erledigt der Server das
von selbst (Standard 30 Tage, `0` schaltet es ab); geprüft wird beim Start und
danach einmal täglich, zusammen mit dem Aufräumen abgelaufener Sitzungen.

Die EAN bleibt belegt, solange ein Produkt im Papierkorb liegt – der
`UNIQUE`-Index kennt keinen Papierkorb. Wer dieselbe EAN erneut anlegt, holt das
Produkt deshalb **zurück**, statt eine Fehlermeldung zu bekommen: die frisch
eingegebenen Daten überschreiben Name, Sorte, Marke, Kategorien und Notizen
(die Markierung als Preisbeobachtung nur, wenn die Anfrage sie mitschickt), die
alten
Bewertungen und Fotos kommen mit. Ein `409` wäre hier eine Sackgasse – wer am
Regal steht, darf den Papierkorb in der Regel gar nicht sehen. Die Antwort auf
`POST /api/v1/products` trägt dafür das Feld `restored`.

**Name, Sorte und Marke.** Der Name ist die Produktlinie („5 Minuten Terrine“),
die Sorte die Geschmacksrichtung oder Ausführung darin („Spaghetti Bolognese“,
„Kartoffelbrei mit Röstzwiebeln“). Jede Sorte trägt eine eigene EAN und ist
damit ein eigenes Produkt; die Trennung in zwei Felder hält nur die beiden
Hälften des Namens auseinander, damit die Liste die Sorten einer Linie
untereinander zeigt. Die Marke ist der Hersteller oder die Handelsmarke auf der
Verpackung (bei der Terrine also „Maggi“), nicht der Laden, in dem gekauft
wurde – der steht am Preiseintrag. Sorte und Marke sind beide freiwillig und
werden beide durchsucht.

**Gerichte und Einträge ohne EAN.** `kind` ist `product` (Standard) oder
`dish`. Ein Produkt darf die EAN weglassen – fehlend, `null` und `""` bedeuten
dasselbe –, ein Gericht muss es (sonst `400`). Die Felder bleiben dieselben, nur
ihre Bedeutung verschiebt sich beim Gericht: die Marke ist die **Quelle** („nach
Oma“, „Thermomix“, „Kochbuch XY“), die Sorte die Ausführung („Spaghetti“ –
„Bolognese“ oder „Tomatensoße“), die Notizen haben Platz für das Rezept, und
ein Preis ist, was eine Portion kostet. Bewertet wird das Gericht, nicht der
einzelne Kochabend – je Konto eine Bewertung wie bei jedem Produkt.

Ohne EAN gibt es nichts, woran der Server eine Doppelanlage erkennen könnte;
jedes `POST` ist ein neuer Eintrag. Das Formular sucht deshalb beim Tippen des
Namens nach ähnlichen Einträgen derselben Art und bietet sie als Link an. Ein
Produkt ohne EAN bekommt per `PATCH` mit `ean` einmalig eine, mit derselben
Konfliktprüfung wie beim Anlegen; eine vorhandene EAN lässt sich weder ändern
noch entfernen (`400`), weil Scanner und Offline-Warteschlange das Produkt
darüber finden.

Bis zur Version 0.2.3 war `products.ean` Pflicht. SQLite kann `NOT NULL` nicht
per `ALTER TABLE` aufheben, die Migration `0010_product_kind.sql` baut die
Tabelle deshalb neu auf – mit übernommener `rowid`, an der die Volltextsuche
hängt, und neu angelegten Such-Triggern. Damit das `DROP TABLE` nicht über
`ON DELETE CASCADE` Bewertungen, Fotos, Preise und Kategoriezuordnungen
mitnimmt, schaltet der Migrator die Fremdschlüssel für den Lauf ab und prüft
vor dem Commit mit `PRAGMA foreign_key_check` (siehe `server/src/db/migrate.ts`).
Ein Verstoß rollt alle anstehenden Migrationen samt Journaleinträgen zurück;
auch beim nächsten Start bleiben sie damit ausstehend.

**Kategorien.** Die Liste führen Administratoren, gelesen wird sie von jedem
Konto, weil jedes Produktformular sie zeigt:

| Route | Rolle | Zweck |
|---|---|---|
| `GET /api/v1/categories` | angemeldet | Ganze Liste, alphabetisch, mit `frequent` und `productCount` |
| `POST /api/v1/categories` | admin | Kategorie anlegen (`name`, optional `frequent`); belegter Name → `409` |
| `PATCH /api/v1/categories/:id` | admin | Umbenennen und/oder `frequent` setzen |
| `DELETE /api/v1/categories/:id` | admin | Löschen; nimmt sie allen Produkten ab, Antwort nennt `removedFrom` |

Ein Produkt nennt seine Kategorien als `categories: [{ id, name }]`, beim
Anlegen und Ändern schickt der Client `categoryIds` – höchstens 20, doppelte
werden zusammengefasst, eine unbekannte Kennung beantwortet der Server mit
`400` und `details.unknown`. Beim Ändern ersetzt `categoryIds` die ganze Menge,
`[]` nimmt alle ab, ein fehlendes Feld lässt sie stehen. Namen sind ohne
Rücksicht auf Groß- und Kleinschreibung eindeutig („getränke“ neben „Getränke“
gibt es nicht); der `UNIQUE`-Index kennt nur die genaue Schreibweise, die
übrige Prüfung macht der Dienst über `pr_lower()`, weil SQLites `lower()` keine
Umlaute faltet. Umbenennen wirkt sofort auf allen Produkten, weil sie auf den
Eintrag zeigen und nicht auf seinen Namen; Änderungen an der Liste setzen
`updated_at` der Produkte nicht neu – sie sind Pflege der Liste, keine
Korrektur des Produkts. `productCount` zählt nur den Katalog, nicht den
Papierkorb.

Bis zur Version 0.2.3 war die Kategorie ein Freitextfeld am Produkt. Die Migration
`0009_product_categories.sql` übernimmt die vorhandenen Werte: je Schreibweise,
die sich nur in Groß- und Kleinschreibung unterscheidet, ein Eintrag, benannt
nach der Schreibweise, die die meisten Produkte hatten; danach entfällt die
Spalte `products.category`. Keine übernommene Kategorie ist als „häufig
genutzt“ markiert – das entscheidet, wer die Liste danach durchsieht.

**EAN-Normalisierung.** Akzeptiert werden EAN-13, EAN-8 und UPC-A, jeweils mit
Prüfung der Prüfziffer. Gespeichert und nachgeschlagen wird immer die auf
dreizehn Stellen aufgefüllte Form – dieselbe Ware ergibt also unabhängig davon,
welches Symbol der Scanner gelesen hat, denselben Eintrag. Führende Nullen
ändern die Prüfziffer nicht, weil sie von rechts berechnet wird.

**Parameter der Liste** (`GET /api/v1/products`):

| Parameter | Werte | Bedeutung |
|---|---|---|
| `q` | Text | Sucht in Name, Sorte und Marke, bei mindestens vier Ziffern zusätzlich als EAN-Präfix |
| `categoryId` | Kennung | Nur Produkte, die diese Kategorie tragen – neben welchen auch immer |
| `kind` | `product`, `dish` | Nur Gekauftes oder nur Gerichte; ohne Angabe beides |
| `minStars` | 0–10 | Nur Produkte, deren Durchschnitt diesen Wert erreicht; unbewertete fallen heraus |
| `ratedByMe` | `true`/`false` | Nur selbst bewertete Produkte |
| `createdByMe` | `true`/`false` | Nur selbst angelegte Produkte; zusammen mit `ratedByMe` gilt beides |
| `hasPrice` | `true`/`false` | Nur Produkte mit mindestens einem erfassten Preis, gleich von wem – Aktionspreise und Kosten pro Portion zählen mit |
| `priceWatch` | `include`, `exclude`, `only` | Als Preisbeobachtung markierte Einträge mitliefern, weglassen oder nur sie; Standard `include` |
| `sort` | `name`, `created`, `updated`, `rating` | Standard `updated` |
| `order` | `asc`, `desc` | Standard: `asc` bei `name`, sonst `desc` |
| `limit` | 1–100 | Standard 25 |
| `cursor` | Zeichenkette | `nextCursor` der vorherigen Seite |

**Preisbeobachtung.** Manches landet nur wegen des Preises im Katalog –
Gouda in Scheiben, Butter, Milch –, und bewerten will das im Haushalt niemand.
Solche Einträge bekommen im Produktformular die Markierung „Preisbeobachtung“
(beim Anlegen als letzte Option unter „Preis erfassen“, Abschnitt 2.1; Spalte `products.price_watch`, Migration `0012_price_watch.sql`). Sie wirkt
**nur auf die Katalogliste**: Ohne Suchbegriff blendet die Katalogseite markierte
Einträge aus (`priceWatch=exclude`), mit Suchbegriff zeigt sie sie wie alle
anderen (`include`) – wer „Gouda“ tippt, findet den Käse samt Preisverlauf.
Unter „Zusätzliche Filter“ stellt die Auswahl „Preisbeobachtungen“ das auf
„immer anzeigen“ oder „nur diese“ um; beides zählt als gesetzter Filter. Alles
andere bleibt, wie es ist: Produktseite, Bewertungen, Fotos, Notizen und Preise
funktionieren unverändert, der Scan findet den Eintrag direkt, und die Markierung
lässt sich jederzeit im Formular wieder entfernen. Die API liefert ohne
Parameter weiterhin alles, damit etwa der Hinweis auf ähnliche Namen beim
Anlegen auch markierte Einträge kennt und keine Doppelung entsteht.

Die Antwort ist `{ products, nextCursor, total }`. Der Cursor merkt sich die
Sortierung, mit der er entstanden ist; wird sie gewechselt, antwortet die Route
mit `400`, statt Produkte zu überspringen oder doppelt zu liefern.

**Suche.** `q` läuft über `products_fts`, eine FTS5-Tabelle mit dem
**Trigramm-Tokenizer** (`tokenize='trigram remove_diacritics 1'`) über Name,
Sorte, Marke und EAN. Drei Trigger auf `products` halten sie aktuell; angelegt
und gefüllt wird sie in der Migration `0003_product_search.sql`, um die Sorte
erweitert in `0006_product_variant.sql`; seit `0010_product_kind.sql` schreiben
die Trigger eine fehlende EAN als leere Zeichenkette.

Trigramme statt Wörtern, weil Deutsch es verlangt: „saft“ findet „Apfelsaft“,
was ein wortbasierter Index nie täte. Groß-/Kleinschreibung und diakritische
Zeichen faltet der Tokenizer selbst, „müsli“, „MÜSLI“ und „musli“ sind also
dasselbe. Ziffern verhalten sich genauso – anders als früher findet auch das
Ende eines Barcodes sein Produkt und nicht nur der Anfang.

Der Suchbegriff wird in Wörter zerlegt, und **jedes Wort muss irgendwo
vorkommen** – wer „kölln müsli“ tippt, engt ein. Ein Wort wird in
Anführungszeichen gesetzt, damit ein Bindestrich, ein Umlaut oder ein
Anführungszeichen Text bleibt und keine Abfragesyntax wird. Ein Wort mit
weniger als drei Zeichen kann ein Trigramm-Index nicht beantworten; es läuft
über `LIKE` mit der Anwendungsfunktion `pr_lower()`, die – anders als SQLites
eingebautes `lower()` – die vollen Unicode-Regeln kennt. Weil das je Wort
geschieht, findet auch „kölln ha“ die Haferflocken von Kölln, obwohl Marke und
Name in zwei Feldern stehen.

**Kategorien.** Jedes Wort darf statt in Name, Sorte, Marke oder EAN auch im
Namen einer Kategorie des Produkts stehen. „Thermomix“ im Suchfeld liefert
dieselben Produkte wie der Kategorie-Filter „Thermomix“, „thermo“ ebenso, und
„thermomix suppe“ findet die Suppe in dieser Kategorie. Die Kategorien stehen
nicht in `products_fts`, sondern werden per `LIKE` über `categories` und
`product_categories` abgefragt: Die Liste wird von Hand gepflegt und ist kurz,
ein eigener Index brächte nichts, und eine Umbenennung wirkt ohne Trigger
sofort. Zuerst werden die passenden Kategorien bestimmt, dann ihre Produkte
über den vorhandenen Index auf `category_id`; so wird jeder Kategoriename nur
einmal je Suchwort und Abfrage normalisiert und nicht einmal je zugeordnetem
Produkt. Der Vergleich läuft über die Anwendungsfunktion `pr_fold()`, die
neben Groß- und Kleinschreibung auch diakritische Zeichen entfernt – wie der
Tokenizer, sodass „kase“ die Kategorie „Käse“ findet. Eine Migration braucht
das nicht.

### 4.2 Routen zu Bewertungen

Eine Bewertung gehört immer dem angemeldeten Konto. Die Routen sprechen „meine
Bewertung dieses Produkts“ an – eine fremde Bewertung lässt sich darüber gar
nicht adressieren, Eigentum wird also nicht nachträglich geprüft.

| Route | Rolle | Zweck |
|---|---|---|
| `PUT /api/v1/products/:id/rating` | angemeldet | Eigene Bewertung anlegen oder ersetzen; `201` beim ersten Mal, danach `200` |
| `DELETE /api/v1/products/:id/rating` | angemeldet | Eigene Bewertung entfernen |
| `GET /api/v1/ratings/mine` | angemeldet | Eigene Bewertungen mit Sortierung und Cursor-Pagination |

**Körper von `PUT`:** `{ "stars": 0…10, "comment": "…" }`. `stars` ist eine ganze
Zahl; null Sterne sind ein bewusstes Urteil und keine fehlende Bewertung –
„nicht bewertet“ drückt sich dadurch aus, dass es keine Bewertung gibt. Der
Kommentar ist optional und höchstens 1000 Zeichen lang. `PUT` ersetzt die
Bewertung vollständig, ein weggelassener Kommentar löscht also einen früher
gespeicherten. Dieselbe Anfrage zweimal hinterlässt denselben einen Datensatz:
`created_at` bleibt beim ersten Urteil, `updated_at` wandert mit.

Beide schreibenden Routen liefern zusätzlich den neuen Stand des Produkts mit
(`{ "rating": …, "ratings": { "average": …, "count": … } }`), damit die
Detailseite die Zusammenfassung ohne zweite Anfrage aktualisieren kann.

**Parameter von `GET /api/v1/ratings/mine`:**

| Parameter | Werte | Bedeutung |
|---|---|---|
| `sort` | `rated`, `stars`, `name` | Standard `rated`, also wann zuletzt bewertet wurde |
| `order` | `asc`, `desc` | Standard: `asc` bei `name`, sonst `desc` |
| `limit` | 1–100 | Standard 25 |
| `cursor` | Zeichenkette | `nextCursor` der vorherigen Seite |

Die Antwort ist `{ ratings, nextCursor, total }`. Jeder Eintrag ist das ganze
Produkt samt eigener Bewertung und Gesamtdurchschnitt, sodass sich dieselbe
Kachel wie im Katalog verwenden lässt. Gegenüber
`GET /api/v1/products?ratedByMe=true` kann diese Route zusätzlich nach der
eigenen Sternzahl und dem Bewertungsdatum sortieren; der Cursor arbeitet wie
beim Katalog über (Sortierwert, ID).

**Fremde Bewertungen.** Die Einzelabfrage eines Produkts liefert unter
`allRatings` **alle** Bewertungen dieses Produkts – die eigene eingeschlossen,
jüngstes Urteil zuerst –, jeweils mit Sternen, Kommentar, Datum und dem Namen
dahinter. Der Name reist doppelt: als `username` und als `displayName`; die
Oberfläche zeigt den Anzeigenamen und fällt auf den Benutzernamen zurück, wenn
das Konto keinen gesetzt hat (5). Mehr als der Name verlässt die Kontodaten
nicht. Der
gemeinsame Katalog lebt davon: „Kaufen wir das wieder?“ beantwortet im Haushalt
selten einer allein, und ein Durchschnitt von 3,5 sagt nichts darüber, ob sich
zwei einig oder uneins waren. Ändern lässt sich weiterhin nur die eigene
Bewertung – die schreibenden Routen sprechen ausschließlich „meine Bewertung
dieses Produkts“ an.

Die Liste bleibt bewusst aus dem Katalog heraus: eine Kachel zeigt eine Zahl,
und die Bewertungen jedes Produkts mitzulesen wäre auf jeder Seite zu bezahlen.

**Ersteller.** Jedes Produkt merkt sich in `created_by`, wer es angelegt hat;
die API liefert die Kennung als `createdBy` überall mit. Die Einzelabfrage
nennt dazu den Namen nach derselben Regel wie bei den Bewertungen, als
`createdByUsername` und `createdByDisplayName`. Die Produktseite nennt ihn klein
in der Fußzeile („Angelegt von Anna am …“, beim eigenen Produkt „Angelegt von
dir am …“). Im Katalog grenzt `createdByMe=true` auf selbst angelegte Produkte
ein.

**Aggregation.** Durchschnitt und Anzahl reisen als korrelierte Unterabfragen
mit der Produktzeile mit – eine Abfrage für die ganze Liste, kein Nachladen je
Produkt. Beide laufen über den Index `ratings_product_user_unique`, dessen
führende Spalte `product_id` ist, und lesen damit nur die Bewertungen des
jeweiligen Produkts. Ein `GROUP BY` über die gesamte Tabelle wäre in der Liste
gleich schnell, müsste aber auch dann alles zusammenzählen, wenn nur ein
einzelnes Produkt gefragt ist – und genau das ist die häufigste Anfrage nach
einem Scan.

### 4.3 Routen zu Preisen

Der Preisverlauf beantwortet eine Frage: „War es letztes Mal billiger, und wo?“
Erfassen darf ihn jedes angemeldete Konto – was etwas kostet, ist eine Tatsache
über den Haushalt. Ein Eintrag gehört aber dem Konto, das ihn geschrieben hat;
Löschen bleibt ihm und den Administratoren, dieselbe Regel wie bei Fotos.

| Route | Rolle | Zweck |
|---|---|---|
| `POST /api/v1/products/:id/prices` | angemeldet | Preis erfassen |
| `DELETE /api/v1/prices/:id` | Eigentümer, admin | Eintrag entfernen |
| `GET /api/v1/prices/shops` | angemeldet | Bereits verwendete Einkaufsorte als Vorschlagsliste |

Gelesen wird der Verlauf über `GET /api/v1/products/:id`, der ihn unter
`prices` mitliefert (jüngster Einkauf zuerst, höchstens 50 Einträge). Eine
eigene Leseroute gibt es bewusst nicht: Ein Preis ist nur neben seinem Produkt
interessant.

**Körper von `POST`:** `{ "cents": 199, "shop": "Bioladen", "note": "500-g-Packung",
"special": false, "purchasedAt": "2026-08-10" }`. Nur `cents` ist Pflicht;
`special` fehlt bei älteren Clients und gilt dann als `false`.

**Erster Preis beim Anlegen.** `POST /api/v1/products` nimmt denselben Körper
optional unter `price` an. Produkt und Preis entstehen in einer Transaktion:
Lehnt der Server den Preis ab (Datum in der Zukunft, Aktionspreis bei einem
Gericht), entsteht auch kein Produkt. Die Antwort trägt den Eintrag unter
`price`, ohne Preis `null`. Holt die Anfrage ein Produkt aus dem Papierkorb
zurück, kommt der Preis zu dessen Verlauf hinzu.

Beide Routen akzeptieren optional eine vom Client erzeugte UUIDv4 unter
`id` im Preiskörper. Die Offline-Warteschlange übernimmt die ID aus dem
ersten Speicherversuch. Schickt sie den Preis an
`POST /api/v1/products/:id/prices`, liefert der Server bei derselben ID,
denselben Preisangaben, demselben Produkt und demselben Konto den
gespeicherten Eintrag. Bei abweichenden Angaben antwortet er mit `409`.

**Aktionspreise** (Angebot, Aktion, reduziert) sind am Eintrag markiert, im
Formular über die Checkbox „Aktionspreis“ rechts neben dem Betrag. Der
„Günstigste erfasste Preis“ über der Liste lässt sie aus, sonst stünde dort
nach einem einzigen Angebot dauerhaft ein Preis, den man sonst nie bezahlt.
Gibt es einen Aktionspreis, nennt eine eigene Zeile den günstigsten; in der
Liste trägt jeder ein Abzeichen. Im Code und in der API heißt die Markierung
`special`.
Bei Gerichten gibt es die Markierung nicht, wie den Einkaufsort. Markiert wird
beim Erfassen; ein nachträgliches Ändern vorhandener Einträge gibt es bisher
nicht.

**Beträge sind ganze Zahlen in der kleinsten Einheit der Währung**, nie
Dezimalzahlen: 1,10 + 2,20 ergibt binär nicht 3,30, und ein Preisverlauf, der
sich verrechnet, ist schlimmer als keiner. Der Client rechnet um, was jemand
tippt (`web/src/lib/money.ts`, Komma und Punkt gleichermaßen), und formatiert
zurück über `Intl` – wie ein Betrag aussieht, entscheidet also das Telefon.

**Die Währung steht am Eintrag**, kopiert aus `app.currency` beim Anlegen.
Bezahlt ist bezahlt: Wird die Instanz später umgestellt, bleiben alte Einträge,
was sie waren.

**Das Einkaufsdatum** ist optional und heute, wenn es fehlt. Es darf in der
Vergangenheit liegen – ein Kassenbon aus der Jackentasche ist genau der Fall –,
aber nicht in der Zukunft (ein Tag Toleranz für Uhren und Zeitzonen). Ein
reines Datum (`YYYY-MM-DD`) wird als Mittag UTC gelesen, damit der Tag der Tag
bleibt, den jemand eingetippt hat.

### 4.4 Routen zu Fotos

Hochladen darf jedes angemeldete Konto – der Katalog ist gemeinsam. Ein Foto
gehört aber dem Konto, das es aufgenommen hat: Bearbeiten, Löschen und Zum-Hauptbild-Machen
bleiben ihm und den Administratoren vorbehalten.

| Route | Rolle | Zweck |
|---|---|---|
| `POST /api/v1/products/:id/photos` | angemeldet | Foto hochladen (`multipart/form-data`, Feld `photo`) |
| `PUT /api/v1/photos/:id/image` | Eigentümer, admin | Bild ersetzen (`multipart/form-data`, Feld `photo`). Die neue Foto-ID aktualisiert den Browsercache. |
| `DELETE /api/v1/photos/:id` | Eigentümer, admin | Foto samt Dateien entfernen |
| `PUT /api/v1/photos/:id/primary` | Eigentümer, admin | Foto zum Hauptbild des Produkts machen (Kurzform für Position 0) |
| `PUT /api/v1/photos/:id/position` | Eigentümer, admin | Foto in der Reihenfolge verschieben (`{ "position": 0…999 }`) |
| `GET /api/v1/media/:id?size=thumb\|full` | angemeldet | Bild ausliefern; Standard `full` |

**Verarbeitung.** Weder der Dateiname noch der vom Client angegebene MIME-Typ
werden geglaubt; maßgeblich ist das Format, das `sharp` in den Bytes findet, und
nur das wird gegen `uploads.allowed_mime` geprüft. Jedes Bild wird neu kodiert –
das entfernt EXIF-Daten samt GPS-Position, wendet die Ausrichtung an, die ein
iPhone nur als Metadatum notiert, und macht aus einer präparierten Bilddatei
gewöhnliche Pixel. Geschrieben werden zwei Ableitungen, beide als **WebP**:
`full` mit der Kantenlänge `uploads.detail_px` und `thumb` mit
`uploads.thumbnail_px`. Das Original wird nicht aufbewahrt. Ein Format für alles
hält Speicherlayout und Cache-Header einfach, und WebP versteht jeder Browser,
auf den diese Anwendung zielt – anders als HEIC vom iPhone.

**Speicherlayout.** Unterhalb von `paths.uploads` liegen die Dateien als
`<zwei Zeichen der Produkt-ID>/<produkt-id>/<foto-id>.webp`, das Thumbnail
daneben als `<foto-id>.thumb.webp`. Der Präfix verteilt einen sechsstelligen
Katalog auf 256 Verzeichnisse, statt alles in eines zu legen. Dateinamen erzeugt
der Server; was der Client seine Datei genannt hat, erreicht die Platte nie.
Geschrieben wird über `paths.temp` und einen abschließenden `rename`, damit nie
eine halbe Datei sichtbar ist.

**Reihenfolge und Hauptbild.** Ein Produkt trägt beliebig viele Fotos in einer
festen Reihenfolge; `photos.position` zählt von null an und bleibt lückenlos.
Das Foto auf Position 0 ist das Hauptbild – „Hauptbild“ wird also *abgeleitet*
und nicht ein zweites Mal gespeichert, sodass Kachel und Detailseite nicht
auseinanderlaufen können. Neue Fotos hängen sich hinten an, das erste wird damit
von selbst zum Hauptbild. `PUT …/position` verschiebt ein Foto (eine Position
hinter dem Ende bedeutet „ans Ende“) und antwortet mit der neuen Reihenfolge
des ganzen Produkts; `PUT …/primary` ist die Kurzform für Position 0. Wird ein
Foto gelöscht, rücken die übrigen auf – ein Produkt verliert sein Bild also
nicht. Verschieben gehört wie Löschen dem Konto, das das Foto aufgenommen hat,
und den Administratoren: die Reihenfolge ist zwar eine Eigenschaft des Produkts,
das einzelne Bild aber nicht.

**Auslieferung.** `GET /api/v1/media/:id` verlangt eine Sitzung wie jede andere
Route; es gibt bewusst kein statisches Verzeichnis im Webroot und keine
erratbaren Direktlinks. Jedes angemeldete Konto darf jedes Bild lesen, denn der
Katalog ist gemeinsam. Der Inhalt hinter einer ID ändert sich nie – ein neues
Foto ist eine neue ID –, deshalb ist das `ETag` die ID selbst, die Antwort trägt
`Cache-Control: private, max-age=31536000, immutable` und beantwortet ein
passendes `If-None-Match` mit `304`. `Range`-Anfragen werden unterstützt
(`206` mit `Content-Range`, `416` bei einem Bereich hinter dem Dateiende).

**Grenzen.** `uploads.max_file_size_mb` bricht den Upload ab, während er läuft;
die Datei wird also nicht erst vollständig in den Speicher gelesen. Das
Limit muss zum Reverse Proxy passen (`client_max_body_size` bei nginx,
`LimitRequestBody` bei Apache) – sonst lehnt der Proxy ab, bevor die Anwendung
antworten kann.

### TLS ist Pflicht, nicht optional

iOS gibt `getUserMedia` – und damit den Live-Kamera-Scanner – nur in einem
*secure context* frei. Ohne gültiges Zertifikat funktioniert im LAN nur der
Fallback über `<input type="file" capture="environment">` plus manuelle
EAN-Eingabe. Empfohlen ist deshalb eine eigene Subdomain mit einem
Let's-Encrypt-Zertifikat (DNS-Challenge funktioniert auch ohne offenen Port 80).

---

## 5. Nutzerverwaltung

- Keine offene Registrierung.
- Der **erste Start** legt aus `BOOTSTRAP_ADMIN_USER` und
  `BOOTSTRAP_ADMIN_PASSWORD` ein Administratorkonto an. Alternativ:
  `product-rating user add <name> --role admin` (8.1). Die Variablen wirken nur, solange die
  Instanz überhaupt kein Konto hat – ein vergessener Eintrag in einer
  Unit- oder Compose-Datei kann später also keinen Administrator nachschieben.
- Weitere Konten entstehen nur über **Einladungscodes**
  (`product-rating invite create`, oder in der Weboberfläche als Admin).
  Ein Code hat die Form `A1B2-C3D4-E5F6`, gilt `auth.invite_ttl_days` lang und
  ist genau einmal verwendbar.
- Benutzernamen werden klein geschrieben gespeichert; „Anna“ und „anna“ sind
  dasselbe Konto. Erlaubt sind Buchstaben, Ziffern, Punkt, Bindestrich und
  Unterstrich.
- Daneben steht der **Anzeigename**: der Name, unter dem die anderen im
  Haushalt ein Konto bei Bewertungen und Preisen sehen. Jedes Konto setzt und
  ändert ihn selbst (Einstellungen, `PATCH /api/v1/auth/profile` oder
  `product-rating user display-name`), zwei bis 40 Zeichen mit Leerzeichen und
  Umlauten. Er ist **bewusst nicht eindeutig** und keine Anmeldekennung –
  angemeldet wird sich weiterhin mit dem Benutzernamen. Ohne Anzeigename steht
  überall der Benutzername.
- Ebenfalls Sache des Kontos ist seine **Darstellung** – Layout, Modus und
  Farbpalette (2.1). Sie wird in den Einstellungen gewählt, liegt am Konto und
  gilt damit auf jedem Gerät; ein Administrator braucht und kann sie nicht
  setzen.
- Konten werden nie gelöscht, sondern deaktiviert – Bewertungen und Fotos
  behalten damit einen gültigen Eigentümer. Mit dem Deaktivieren verfallen alle
  Sessions des Kontos.
- Rollen: `admin` (Nutzerverwaltung, Einladungen, Kategorienliste, alle Daten) und `user`
  (eigene Bewertungen und Fotos, gemeinsamer Produktkatalog). Der letzte aktive
  Administrator kann weder herabgestuft noch deaktiviert werden.
- Ein Konto kann **ohne Passwort** dastehen: nach einem Import (der bewusst
  keine Hashes mitbringt) oder wenn ein Administrator es entzogen hat. Zurück
  hilft nur ein **Passwort-Link** – siehe 5.2.

### 5.1 Routen zu Konten und Sitzungen

| Route | Rolle | Zweck |
|---|---|---|
| `POST /api/v1/auth/login` | – | Anmelden, setzt das Session-Cookie |
| `POST /api/v1/auth/logout` | angemeldet | Aktuelle Sitzung widerrufen |
| `GET /api/v1/auth/me` | angemeldet | Eigenes Konto |
| `POST /api/v1/auth/register` | – | Konto mit gültigem Einladungscode anlegen |
| `PATCH /api/v1/auth/profile` | angemeldet | Eigenen Anzeigenamen (`displayName`; `null` entfernt ihn) und die eigene Darstellung setzen (`appearance` mit `layout`, `scheme`, `palette`, einzeln oder zusammen); was fehlt, bleibt unverändert |
| `POST /api/v1/auth/password` | angemeldet | Passwort ändern, verwirft die übrigen Sitzungen |
| `GET /api/v1/auth/sessions` | angemeldet | Eigene Sitzungen auflisten |
| `DELETE /api/v1/auth/sessions/:id` | angemeldet | Eine eigene Sitzung widerrufen |
| `DELETE /api/v1/auth/sessions` | angemeldet | Alle anderen eigenen Sitzungen widerrufen |
| `POST /api/v1/invites` | admin | Einladungscode erzeugen |
| `GET /api/v1/invites` | admin | Codes mit Status `open`/`used`/`expired` |
| `DELETE /api/v1/invites/:code` | admin | Unbenutzten Code zurückziehen |
| `GET /api/v1/users` | admin | Konten auflisten |
| `POST /api/v1/users` | admin | Konto ohne Einladung anlegen |
| `PATCH /api/v1/users/:id` | admin | Rolle, Zustand, E-Mail oder Anzeigename ändern |
| `POST /api/v1/users/:id/password` | admin | Passwort zurücksetzen |
| `POST /api/v1/users/:id/reset-link` | admin | Passwort-Link erzeugen, einmalig ausgegeben |
| `POST /api/v1/users/:id/lock` | admin | Passwort entziehen, alle Sitzungen beenden |
| `GET /api/v1/auth/reset/:token` | – | Zu welchem Konto ein Link gehört |
| `POST /api/v1/auth/reset` | – | Passwort über einen Link setzen und anmelden |
- Nachrüstbar: TOTP-2FA oder Delegation an ein Reverse-Proxy-SSO
  (Authelia/Authentik) über vertrauenswürdige Header.

### 5.2 Passwort-Links

Ein Konto ohne Passwort entsteht auf zwei Wegen: `product-rating import` legt
Konten an, ohne Hashes mitzubringen (8.3), und `POST /api/v1/users/:id/lock`
beziehungsweise `product-rating user lock` entzieht das Passwort – nach einem
verlorenen Telefon der richtige Griff. Beide setzen `users.password_reset_required`
und tragen als Hash den Sperrvermerk `!` ein, die Schreibweise aus
`/etc/shadow`: kein Passwort kann dagegen verifizieren.

Zurück ins Konto führt ein **Passwort-Link**:

```bash
product-rating user reset-link anna
# https://heim.example.org/reset?token=…
```

In der Weboberfläche erzeugt ihn die Verwaltung je Konto. Der Administrator
kopiert den Link und gibt ihn weiter, so wie eine Einladung.

| | Einladung | Passwort-Link |
|---|---|---|
| Zweck | neues Konto anlegen | bestehendes Konto zurückgeben |
| Speicherung | Klartext (muss wieder lesbar sein) | nur SHA-256 des Tokens |
| Lesbar | jederzeit in der Verwaltung | **einmal**, direkt nach dem Erzeugen |
| Gültigkeit | `auth.invite_ttl_days` (14 Tage) | `auth.password_reset_ttl_hours` (48 Stunden) |
| Anzahl | beliebig viele parallel | genau einer je Konto, ein neuer ersetzt den alten |

Der Unterschied bei der Speicherung ist Absicht: Ein Einladungscode erlaubt
nur, ein *neues* Konto anzulegen, ein Passwort-Link übernimmt ein
*bestehendes*. Eine gestohlene Datenbank darf deshalb keinen benutzbaren Link
enthalten. Der Preis ist, dass ein verlorener Link nicht nachgeschlagen, sondern
nur ersetzt werden kann.

Wer den Link öffnet, sieht, zu welchem Konto er gehört, setzt ein Passwort und
ist damit angemeldet. Der Link ist verbraucht, alle alten Sitzungen des Kontos
sind beendet. Ein abgelaufener, verbrauchter oder ersetzter Link sagt das,
bevor jemand ein Passwort eintippt.

**Eine bewusste Ausnahme bei der Anmeldung.** Sonst antwortet `login` immer
gleich – unbekannter Name, falsches Passwort und deaktiviertes Konto sind
ununterscheidbar, damit die Route nicht verrät, wer hier ein Konto hat. Ein
Konto *ohne Passwort* bekommt dagegen eine eigene Meldung („Für dieses Konto
muss ein neues Passwort gesetzt werden"). Die Alternative wäre, dass jemand
nach einem Umzug sein korrektes altes Passwort eintippt und dauerhaft „falsches
Passwort" liest. Der Preis ist, dass ein Fremder für einen erratenen Namen
erfährt, dass das Konto existiert und gesperrt ist; dagegen steht dieselbe
Ratenbegrenzung wie bei jedem Fehlversuch, und die Instanz hat ohnehin keine
offene Registrierung.

---

## 6. Konfiguration

Die App liest eine TOML-Datei. Suchreihenfolge:

1. `--config <pfad>`
2. `$PRODUCT_RATING_CONFIG`
3. `/etc/product-rating/config.toml` (Debian-Paket)
4. `./config/config.toml` (Entwicklung)

Ein Pfad aus `--config` oder `$PRODUCT_RATING_CONFIG` muss existieren, sonst
bricht der Start ab. Die beiden festen Orte werden übersprungen, wenn dort
nichts liegt – die App startet also auch allein mit Standardwerten und
Umgebungsvariablen. `./config/config.toml` wird zusätzlich in bis zu vier
übergeordneten Verzeichnissen gesucht, weil npm Workspace-Skripte im jeweiligen
Workspace-Verzeichnis startet (`npm run dev` läuft in `server/`, die Datei liegt
eine Ebene darüber).

Vorrang der Quellen: **Standardwerte < Konfigurationsdatei < Umgebungsvariablen
< CLI-Argumente.** Jeder Schlüssel lässt sich per Umgebungsvariable
überschreiben, Schema `PR_<SEKTION>__<SCHLÜSSEL>`, zum Beispiel
`PR_PATHS__DATABASE=/srv/app.db`. Listen werden durch Kommas getrennt
(`PR_UPLOADS__ALLOWED_MIME=image/jpeg,image/png`), Wahrheitswerte als
`true`/`false` (auch `1`/`0`, `yes`/`no`, `on`/`off`). Auf der Kommandozeile gibt
es zusätzlich `--set <sektion>.<schlüssel>=<wert>` sowie die Kurzformen
`--host`, `--port`, `--base-url`, `--database`, `--uploads`, `--temp`,
`--log-level`, `--log-format` und `--log-destination`.

Unbekannte Sektionen und Schlüssel sind ein Fehler und keine stille Annahme:
ein Tippfehler in der Datei oder in einer `PR_*`-Variablen bricht den Start mit
einer benannten Meldung ab.

Vollständig kommentierte Vorlage: [`config/config.example.toml`](config/config.example.toml).
Alle dort eingetragenen Werte entsprechen den Standardwerten.

### 6.1 Schlüssel

**`[server]`**

| Schlüssel | Typ | Standard | Bedeutung |
|---|---|---|---|
| `host` | Zeichenkette | `127.0.0.1` | Adresse, an die gebunden wird |
| `port` | Zahl 1–65535 | `8080` | Port der HTTP-Schnittstelle |
| `base_url` | URL | `http://127.0.0.1:8080` | Öffentliche HTTP(S)-Adresse für Links, Cookies und Origin-Prüfung. Wildcards wie `0.0.0.0` und `::` gehören in `host` |
| `trust_proxy` | Wahrheitswert | `false` | `X-Forwarded-*` auswerten, nur hinter vertrauenswürdigem Proxy |
| `trusted_origins` | Liste von URLs | `[]` | Zusätzliche HTTP(S)-Herkünfte für Schreibanfragen. `base_url` gilt immer |
| `static_dir` | Pfad | `""` | Verzeichnis der gebauten Weboberfläche, relativ zur Konfigurationsdatei aufgelöst; leer heißt „nur API“ (Entwicklung) |

**`[paths]`** – relative Pfade werden gegen das Verzeichnis der
Konfigurationsdatei aufgelöst, ohne Datei gegen das Arbeitsverzeichnis.

| Schlüssel | Typ | Standard | Bedeutung |
|---|---|---|---|
| `database` | Pfad | `/var/lib/product-rating/db/app.db` | SQLite-Datenbank |
| `uploads` | Pfad | `/var/lib/product-rating/uploads` | Fotos und Thumbnails |
| `temp` | Pfad | `/var/lib/product-rating/tmp` | Zwischendateien beim Upload |

**`[uploads]`**

| Schlüssel | Typ | Standard | Bedeutung |
|---|---|---|---|
| `max_file_size_mb` | Zahl 1–512 | `15` | Größenlimit je Bild; Reverse Proxy muss dazu passen |
| `allowed_mime` | Liste | `["image/jpeg", "image/png", "image/webp", "image/heic"]` | Akzeptierte Bildtypen |
| `thumbnail_px` | Zahl 64–2048 | `400` | Kantenlänge des Thumbnails |
| `detail_px` | Zahl 256–8192 | `1600` | Kantenlänge des Detailbilds, muss größer als `thumbnail_px` sein |
| `strip_exif` | Wahrheitswert | `true` | EXIF-Daten inklusive GPS entfernen |

**`[auth]`**

| Schlüssel | Typ | Standard | Bedeutung |
|---|---|---|---|
| `secret_file` | Pfad | `/etc/product-rating/secret.env` | Datei mit dem Session-Secret, Rechte `0600` |
| `session_ttl_days` | Zahl 1–3650 | `90` | Laufzeit einer Sitzung |
| `session_renew_threshold_days` | Zahl 0–3650 | `7` | Ab dieser Restlaufzeit wird verlängert, muss kleiner als `session_ttl_days` sein |
| `invite_ttl_days` | Zahl 1–365 | `14` | Gültigkeit eines Einladungscodes |
| `password_reset_ttl_hours` | Zahl 1–720 | `48` | Gültigkeit eines Passwort-Links |
| `login_rate_limit_per_minute` | Zahl 1–1000 | `5` | Fehlversuche je Minute, je IP und Benutzername |
| `argon2_memory_mib` | Zahl 8–4096 | `64` | Speicherbedarf des argon2id-Hashings |
| `argon2_time_cost` | Zahl 1–20 | `3` | Anzahl der argon2id-Durchläufe |
| `argon2_parallelism` | Zahl 1–16 | `1` | Anzahl der argon2id-Lanes |
| `min_password_length` | Zahl 8–256 | `10` | Kürzestes akzeptiertes Passwort |

**`[log]`**

| Schlüssel | Typ | Standard | Bedeutung |
|---|---|---|---|
| `level` | `error`\|`warn`\|`info`\|`debug` | `info` | Ausführlichkeit |
| `format` | `json`\|`pretty` | `json` | Ausgabeformat |
| `destination` | `stdout`\|`file`\|`syslog` | `stdout` | Ziel der Logausgabe |
| `file` | Pfad | `/var/log/product-rating/app.log` | Nur bei `destination = "file"` |

**`[app]`**

| Schlüssel | Typ | Standard | Bedeutung |
|---|---|---|---|
| `title` | Zeichenkette | `product-rating` | Anzeigename der Instanz |
| `external_lookup` | Wahrheitswert | `false` | Reserviert; `true` wird abgelehnt, solange es keine Implementierung gibt |
| `trash_retention_days` | Zahl 0–3650 | `30` | Tage im Papierkorb bis zum endgültigen Entfernen; `0` = nie automatisch |
| `currency` | ISO-4217-Code | `EUR` | Währung neuer Preiseinträge; wird in den Eintrag kopiert |

**`[push]`**

| Schlüssel | Typ | Standard | Bedeutung |
|---|---|---|---|
| `enabled` | Wahrheitswert | `false` | Erlaubt Web Push serverseitig. Zusätzlich muss ein App-Admin die Instanz freigeben. |
| `secret_file` | Pfad | `/etc/product-rating/push-vapid.key` | Privater VAPID-Schlüssel mit Rechten `0600`. Im Container ist der Pfad `/data/push-vapid.key`. |

### 6.2 Startprüfungen

Die Speicherorte für Datenbank und Bilder sind frei wählbar – etwa auf einem
NAS-Mount oder einer separaten Platte. Beim Start prüft die App:

- `paths.database` (Verzeichnis), `paths.uploads`, `paths.temp` und bei
  `log.destination = "file"` auch das Logverzeichnis: fehlende Verzeichnisse
  werden angelegt, nicht beschreibbare führen zum Abbruch mit einer Liste aller
  Beanstandungen.
- `auth.secret_file`: vorhanden, keine Rechte für Gruppe und andere (`0600`),
  Inhalt mindestens 32 Zeichen. Andernfalls bricht der Start mit dem Befehl zum
  Erzeugen der Datei ab.
- `server.static_dir`, sofern gesetzt: vorhandenes Verzeichnis mit einer
  `index.html` darin. Angelegt wird es bewusst nicht – es stammt aus dem Bau,
  ein falscher Pfad ist also ein Fehler und kein fehlendes Verzeichnis.

Das Session-Secret steht **nicht** in der Konfigurationsdatei, sondern in einer
eigenen Datei mit Rechten `0600` (`secret_file`), die bei der Installation
beziehungsweise beim ersten Containerstart erzeugt wird. Die Datei enthält
entweder nur das Secret oder eine Zeile `PRODUCT_RATING_SECRET=…`:

```bash
sudo install -m 600 /dev/null /etc/product-rating/secret.env
openssl rand -hex 32 | sudo tee /etc/product-rating/secret.env > /dev/null
```

---

## 7. Deployment

Es gibt zwei gleichrangig gepflegte Wege: **Docker** und ein **Debian-Paket**.

### 7.1 Docker

```bash
git clone https://github.com/roemer2201/product-rating.git
cd product-rating/docker
PRODUCT_RATING_BASE_URL=https://produkte.example.org \
BOOTSTRAP_ADMIN_USER=admin BOOTSTRAP_ADMIN_PASSWORD=… \
  docker compose up -d --build
```

`PRODUCT_RATING_BASE_URL` muss die Adresse sein, unter der der Browser die App
aufruft – jede schreibende Anfrage wird dagegen geprüft. Ohne Angabe nimmt die
Compose-Datei `http://127.0.0.1:8080` an, was für einen Test auf demselben
Rechner reicht. Die beiden `BOOTSTRAP_ADMIN_*`-Variablen legen beim allerersten
Start das Administratorkonto an und können danach entfallen.

- **Image** mehrstufig gebaut (`docker/Dockerfile`): Bau-Stufe mit allen
  Abhängigkeiten, Laufzeitstufe nur mit `node_modules` ohne Entwicklungspakete,
  dem Server-Bundle samt Migrationen und der gebauten Oberfläche unter
  `/app/web`. Läuft als `node` (uid 1000), nicht als root.
- **Konfiguration:** Das Image bringt `docker/config.container.toml` als
  `/etc/product-rating/config.toml` mit. Einzelne Werte werden über
  `PR_<SEKTION>__<SCHLÜSSEL>` gesetzt; wer mehr ändern will, kopiert diese Datei,
  passt sie an und mountet sie schreibgeschützt an dieselbe Stelle.
- **Daten** im Volume `/data` mit `db/`, `uploads/`, `tmp/` und `secret.env`.
  Das Secret erzeugt der Entrypoint beim ersten Start mit Rechten `0600`,
  danach überlebt es jedes neue Image.
- **Entrypoint** (`docker/entrypoint.sh`): Verzeichnisse anlegen, Secret
  erzeugen, Migrationen ausführen, dann den Server als PID 1 starten – alles
  idempotent, ein Neustart wiederholt nur, was fehlt. `--help` erklärt die
  Schalter. Argumente für den Server stehen hinter `--`, etwa
  `docker compose run --rm app -- --log-level debug`; eine Option ohne `--`
  davor, die der Entrypoint nicht kennt, lehnt er mit Exit-Code 2 ab.
- **`HEALTHCHECK`** auf `/healthz`, mit `start_period`, die den Migrationen Zeit
  lässt.
- **Reverse Proxy:** Die Compose-Datei veröffentlicht den Port nur auf
  `127.0.0.1`. Soll der Proxy ebenfalls im Container laufen, nimmt
  `docker/docker-compose.caddy.yml` samt `docker/Caddyfile.example` Caddy dazu
  und lässt es das Zertifikat selbst besorgen.

**Zwei Architekturen.** `better-sqlite3` und `sharp` enthalten native Module, das
Image wird deshalb je Architektur gebaut. Mit `buildx` in einem Durchgang:

```bash
docker buildx create --use --name product-rating   # einmalig
docker buildx build --platform linux/amd64,linux/arm64 \
  -f docker/Dockerfile -t <registry>/product-rating:<version> --push .
```

Der Build-Kontext ist das Wurzelverzeichnis des Repositories, nicht `docker/`.
Ohne `--push` behält buildx das Ergebnis im Cache; ein Multi-Arch-Image lässt
sich nicht in den lokalen Docker-Speicher laden. Für nur eine Architektur reicht
`docker build -f docker/Dockerfile -t product-rating .`. Der Bau für eine fremde
Architektur läuft über QEMU (`docker run --privileged --rm tonistiigi/binfmt
--install all`) und dauert entsprechend länger.

### 7.2 Debian-Paket

**Vor dem Upgrade auf 0.20.0** in `/etc/product-rating/config.toml` die
öffentliche HTTP(S)-Adresse unter `server.base_url` prüfen. Steht dort
`0.0.0.0` oder `[::]`, bricht die Paketkonfiguration beim Migrationsschritt
ab. Diese Bindeadressen gehören als `0.0.0.0` oder `::` in `server.host`.
Bei `server.base_url` die Adresse eintragen, über die der Browser die App
aufruft, etwa `https://produkte.example.org`.

```bash
# Node.js 22 - weder Debian 13 noch Ubuntu 24.04 haben es im eigenen Archiv:
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install nodejs

sudo apt install ./product-rating_<version>_<arch>.deb
sudoedit /etc/product-rating/config.toml      # vor allem server.base_url
sudo systemctl start product-rating
```

Die Abhängigkeit `nodejs (>= 22)` ist der einzige Punkt, an dem die
Installation eine fremde Paketquelle braucht. Wer NodeSource nicht einbinden
will, kann Node auch anders installieren – das Paket verlangt nur, dass
`node` in Version 22 oder neuer im `PATH` liegt.

Das `postinst` aktiviert den Dienst, startet ihn bei einer Neuinstallation aber
bewusst **nicht**: `server.base_url` muss der Adresse entsprechen, unter der der
Browser die App aufruft, und die kennt nur der Betreiber. Bei einem Upgrade wird
ein laufender Dienst neu gestartet, ein gestoppter bleibt gestoppt.

Installationslayout:

| Pfad | Inhalt |
|------|--------|
| `/opt/product-rating/` | Anwendungsbundle (`server/dist` samt Migrationen, `web/`, `node_modules`) |
| `/etc/product-rating/config.toml` | Konfiguration, als `conffile` registriert – Änderungen überleben Updates |
| `/etc/product-rating/secret.env` | Session-Secret, `0600`, im `postinst` erzeugt |
| `/var/lib/product-rating/{db,uploads,tmp}` | Nutzdaten, `0750`, Eigentümer `product-rating` |
| `/var/log/product-rating/` | Logs, sofern `log.destination = "file"` |
| `/usr/lib/systemd/system/product-rating.service` | Dienst, gehärtet (`ProtectSystem=strict`, `ReadWritePaths`, `NoNewPrivileges`, leeres `CapabilityBoundingSet`) |
| `/etc/logrotate.d/product-rating` | Logrotation, ebenfalls `conffile` |
| `/usr/bin/product-rating` | CLI (siehe 8.1) |
| `/usr/share/doc/product-rating/` | `copyright`, `changelog.gz`, `README.md.gz`, `config.example.toml`, `examples/` |

Das `postinst` legt den Systemnutzer `product-rating` an, erzeugt Verzeichnisse
und Secret, führt die Migrationen aus und meldet die Unit bei systemd an – alles
idempotent, ein Upgrade wiederholt nur, was fehlt. `remove` stoppt den Dienst
und lässt die Daten liegen. `purge` entfernt `/etc/product-rating` samt Secret
immer und fragt über debconf nach, ob auch Datenbank, Fotos und Logs weg dürfen;
ohne Antwort (`DEBIAN_FRONTEND=noninteractive`) gilt „nein“ und die Daten
bleiben. Vorbelegen lässt sich die Antwort mit:

```bash
echo 'product-rating product-rating/purge-data boolean true' | sudo debconf-set-selections
```

Die Unit setzt `MemoryDenyWriteExecute` bewusst **nicht**: die JavaScript-Engine
übersetzt zur Laufzeit in Maschinencode und braucht dafür Seiten, die
beschreibbar und ausführbar sind. Ein Port unter 1024 bräuchte zusätzlich
`AmbientCapabilities=CAP_NET_BIND_SERVICE` – dafür steht aber der Reverse Proxy
davor.

`/usr/bin/product-rating` ist ein dünner Aufsatz: Er beantwortet `version` aus
der Paketversion und übergibt alles andere unverändert an das Bundle. Die
Befehle selbst stehen in der Anwendung (8.1), damit Docker und Paket dieselben
haben. Dazu legt das Paket die Bash-Vervollständigung nach
`/usr/share/bash-completion/completions/product-rating` (8.1).

**Paket bauen.** `npm run package:deb` baut beide Workspaces, stellt einen
Abhängigkeitsbaum nur aus Laufzeitpaketen zusammen, wirft die Binärdateien
fremder Plattformen heraus, legt den Baum unter `packaging/build/` an und ruft
`dpkg-deb` auf. Ist `lintian` installiert, wird das Ergebnis geprüft.
`--help` zeigt die Schalter, unter anderem `--version` und `--output`.

Weil `better-sqlite3`, `sharp` und `@node-rs/argon2` native Module enthalten,
wird das Paket je Architektur gebaut. Unterstützt sind `amd64`, `arm64` und
`armhf`. Die Prebuilds stammen vom Baurechner, deshalb lehnt das Skript ein
`--arch` ab, das nicht zur eigenen Architektur passt – für eine andere wird auf
ihr gebaut, notfalls im Container:

```bash
docker run --rm -v "${PWD}:/src" -w /src --platform linux/arm64 \
  node:22-bookworm bash -c 'apt-get update && apt-get install -y dpkg-dev \
    && npm run package:deb'
```

**`armhf` ist der Sonderfall der drei.** Der automatisierte Release (9.2) baut
ihn nicht mit, weil GitHub Actions keinen `armhf`-Runner anbietet – ein Paket
für diese Architektur entsteht nur, wer selbst auf einem 32-Bit-ARM-System oder
im entsprechenden Container baut (`--platform linux/arm/v7`). `better-sqlite3`
hat dort außerdem keinen Prebuild, der native Anteil wird also bei jedem Bau neu
übersetzt statt heruntergeladen – das dauert einige Minuten länger als bei den
beiden anderen Architekturen, ändert aber nichts am Ergebnis. Im Alltagsbetrieb
auf `armhf` (Tests wie Produkterfassung) verhält sich das Paket wie auf `amd64`
und `arm64`.

Abhängigkeiten des Pakets: `nodejs (>= 22)`, `adduser`, `init-system-helpers`,
`debconf` sowie die C-Bibliotheken, die `dpkg-shlibdeps` beim Bau aus den
nativen Modulen ermittelt (`libc6`, `libgcc-s1`, `libstdc++6`).

#### Entwicklungsbranch parallel installieren

Ein Checkout eines Branches mit diesem Paketbau liefert mit `--dev` ein eigenes
Paket. Auf einem Host gibt es einen Dev-Platz. Ein weiterer Entwicklungsstand
aktualisiert diesen Platz. Die beiden Instanzen haben folgende Standardwerte.

| | Produktiv | Entwicklung |
|---|---|---|
| Paket, CLI und Dienstkonto | `product-rating` | `product-rating-dev` |
| systemd-Dienst | `product-rating.service` | `product-rating-dev.service` |
| Backend | `127.0.0.1:8080` | `127.0.0.1:8081` |
| Programm und Web-App | `/opt/product-rating/` | `/opt/product-rating-dev/` |
| Konfiguration und Session-Secret | `/etc/product-rating/` | `/etc/product-rating-dev/` |
| Datenbank, Fotos und temporäre Dateien | `/var/lib/product-rating/` | `/var/lib/product-rating-dev/` |
| Dateilogs und Logrotate-Regel | `/var/log/product-rating/`, `/etc/logrotate.d/product-rating` | `/var/log/product-rating-dev/`, `/etc/logrotate.d/product-rating-dev` |

**Bauen.** Im gewünschten Branch auf einer zum Ziel passenden Distribution
und Architektur mit den Voraussetzungen aus Abschnitt 7.2:

```bash
git switch mein-dev-branch
npm ci
npm run package:deb -- --dev
```

Im Verzeichnis `packaging/build/` liegt danach
`product-rating-dev_<Version>~dev.<Commitzeit>.g<Kennung>_<Architektur>.deb`.
Ein veränderter Arbeitsbaum bekommt zusätzlich `.dirty`. Für eine bewusst
vorgegebene Debian-Versionsnummer dient `--version`. Wer den GitHub-Workflow
**CI** auf dem gewünschten Branch ausführt, kann das fertige amd64-Paket
aus dem Artefakt **debian-dev-package-amd64** herunterladen.

**Installieren.** Das gewünschte Paket auf den Zielhost übertragen oder das
CI-Artefakt dort entpacken. Im folgenden Beispiel liegt genau ein Dev-Paket im
aktuellen Verzeichnis. Die Erstinstallation legt eine eigene leere Datenbank an.

```bash
sudo apt install ./product-rating-dev_*.deb
sudoedit /etc/product-rating-dev/config.toml
```

Für den Zugriff vom Telefon einen eigenen DNS-Namen und ein dazu passendes
TLS-Zertifikat verwenden. Unter `[server]` beispielsweise
`base_url = "https://produkte-dev.example.org"` und hinter dem lokalen
Reverse Proxy `trust_proxy = true` setzen. Die eigene Herkunft trennt auch
den Service Worker, die lokalen Entwürfe und die Offline-Warteschlange im Browser.

```bash
sudo -u product-rating-dev product-rating-dev user add devadmin --role admin
sudo systemctl enable --now product-rating-dev
curl --fail http://127.0.0.1:8081/healthz
```

**Webserver einrichten.** Der Dev-Befehl liest die Einstellungen der
Dev-Instanz. Er erzeugt eine eigene Site mit eigenen Logdateinamen, bei nginx
zusätzlich einen eigenen Upstream und bei Traefik eigene Router, Dienste und
Middlewares. Beispiel für nginx bei bereits vorhandenem Zertifikat:

```bash
sudo product-rating-dev proxy-config --server nginx --out /etc/nginx/sites-available/product-rating-dev.conf
sudo ln -s ../sites-available/product-rating-dev.conf /etc/nginx/sites-enabled/product-rating-dev.conf
sudo nginx -t && sudo systemctl reload nginx
curl --fail https://produkte-dev.example.org/healthz
```

Andere Zertifikatspfade lassen sich mit `--cert` und `--key` übergeben.
Für Apache, Caddy und Traefik denselben Befehl mit `--server apache`,
`caddy` oder `traefik` aufrufen. Mit `--out VERZEICHNIS/` heißt die Datei
`product-rating-dev.conf`, `product-rating-dev.caddy` oder
`product-rating-dev.yml`. Die vereinbarte Konfiguration aktiviert der
Betreiber im jeweiligen Webserver (Abschnitt 7.3). Vier fertige Beispiele
liegen in `/usr/share/doc/product-rating-dev/examples/`. Sie übernehmen den
Unterpfad aus dem gebauten Web-Client, auch bei `--skip-build`.

**Aktualisieren und zurücknehmen.** Vor einem Branchwechsel mit
Schemaänderungen die Entwicklungsdaten sichern:

```bash
sudo install -d -o product-rating-dev -g product-rating-dev -m 0750 /var/backups/product-rating-dev
sudo -u product-rating-dev product-rating-dev backup --to /var/backups/product-rating-dev
```

Das nächste Dev-Paket wieder mit `sudo apt install ./<Paketdatei>.deb`
installieren. Die Paketkonfiguration migriert die Dev-Datenbank und startet
einen laufenden Dev-Dienst neu. Die Versionsnummer sortiert nach der
Commitzeit: Ein Branch mit älterem letzten Commit ergibt eine niedrigere
Nummer. apt fragt vor einem solchen Downgrade nach; mit `-y` bricht es ab,
solange `--allow-downgrades` fehlt. `product-rating-dev version` nennt die
Paketversion samt Build-Kennung, `journalctl -u product-rating-dev` zeigt
das Dienstprotokoll. Für einen Rücksprung über eine Migration hinweg den
passenden Sicherungsstand einplanen (Wiederherstellung in Abschnitt 8.1).
Zum Abbauen zuerst die Dev-Site deaktivieren und den Proxy neu laden, dann
`sudo apt remove product-rating-dev` ausführen. Beim Purge betrifft die
debconf-Frage `product-rating-dev/purge-data` ausschließlich die Dev-Daten.

### 7.3 Mitgelieferte Konfigurationen für Fremdkomponenten

Unter `/usr/share/doc/product-rating/examples/` (im Repo: `packaging/examples/`,
mit einer eigenen [Übersicht](packaging/examples/README.md)):

- **nginx** – `nginx/product-rating.conf`: Vhost mit TLS, `proxy_pass` auf
  `127.0.0.1:8080`, `client_max_body_size` passend zum Upload-Limit,
  `X-Forwarded-*`-Header, HSTS, gzip. Dazu
  `nginx/product-rating-subpath.conf` für den Betrieb unter einem Unterpfad.
- **Apache 2.4** – `apache2/product-rating.conf`: Vhost mit `mod_proxy`,
  `ProxyPreserveHost On`, `RequestHeader set X-Forwarded-Proto https`,
  `AllowEncodedSlashes NoDecode` und Größenbegrenzung. Benötigt
  `a2enmod proxy proxy_http headers ssl deflate rewrite`.
- **Caddy** – `caddy/Caddyfile`: kürzeste Variante inklusive automatischem TLS.
- **Traefik** – `traefik/dynamic.yml` für den File-Provider sowie
  `traefik/docker-compose.labels.yml` mit denselben Einstellungen als Labels.
- **systemd** – `systemd/override.conf`: Drop-in-Vorlage für abweichende Pfade,
  Ports und Log-Stufe. Die Unit selbst gehört zum Paket und wird nicht
  bearbeitet, sondern mit `systemctl edit product-rating` überschrieben.
- **Backup** – `backup/product-rating-backup` (Skript: SQLite-Snapshot per
  `VACUUM INTO` plus Upload-Verzeichnis, Fotos gegen den Vorgänger hart
  verlinkt) mit `.service` und `.timer` für den täglichen Lauf.
- **ufw** – Applikationsprofil.

**Dieselbe Konfiguration ausgefüllt statt als Vorlage.** Die vier
Proxy-Beispiele erklären jede Einstellung und erwarten, dass Hostname,
Zertifikatspfade und Port von Hand ersetzt werden.
`product-rating proxy-config --server <name>` schreibt dieselbe Konfiguration
mit den Werten dieser Instanz – Hostname und Unterpfad aus `server.base_url`,
Adresse aus `server.host` und `server.port`, Größenlimit aus
`uploads.max_file_size_mb` plus fünf Megabyte Luft für den Multipart-Rahmen.
Als `<name>` gelten `nginx`, `apache` (auch `apache2` und `httpd`), `caddy`
und `traefik`:

```bash
# nach stdout, zum Ansehen oder Weiterleiten
product-rating proxy-config --server nginx

# mit eigenem Zertifikat direkt an seinen Platz
product-rating proxy-config --server apache \
  --cert /etc/ssl/certs/produkte.pem --key /etc/ssl/private/produkte.key \
  --out /etc/apache2/sites-available/product-rating.conf
```

`--cert` und `--key` gehören zusammen; die Zertifikatsdatei muss die volle
Kette enthalten. Ohne sie stehen bei nginx und Apache die Pfade von certbot in
der Datei (`/etc/letsencrypt/live/<domain>/fullchain.pem` und `privkey.pem`) –
beide können sich kein Zertifikat selbst besorgen. Caddy und Traefik bleiben
ohne `--cert` bei ihrer eigenen ACME-Verwaltung und werden mit `--cert` auf die
angegebenen Dateien umgestellt. Was die Anwendung noch braucht
(`server.base_url`, `server.trust_proxy`) und was noch fehlt (Zertifikat nicht
vorhanden, Unterpfad nicht mitgebaut), meldet der Befehl auf stderr; die Datei
selbst enthält nur Konfiguration. Eine vorhandene Datei wird nur mit `--force`
überschrieben.

Die logrotate-Regel ist keine Vorlage, sondern Teil des Pakets
(`/etc/logrotate.d/product-rating`, als `conffile` registriert).

Keins der Beispiele setzt Cache- oder Härtungs-Header: beide setzt die
Anwendung selbst. Bei den Cache-Headern ist sie die einzige Stelle, die die
unveränderlichen Dateien unter `/assets/` von `index.html`, `sw.js` und dem
Manifest unterscheiden kann (Abschnitt 2.2); bei der Content-Security-Policy
ist sie die einzige Stelle, die ihr eigenes Bundle kennt (Abschnitt 4). Eine
eigene Regel im Proxy überschriebe das eine und verdoppelte das andere.
Ausgenommen ist `Strict-Transport-Security`, den die Beispiele setzen – nur die
TLS-Seite weiß, dass wirklich ein Zertifikat davorsteht.

**Betrieb unter einem Unterpfad.** Möglich, kostet aber einen eigenen Bau: der
Pfad steckt in `index.html`, im Manifest, im Service Worker und in der
API-Adresse des Bundles und lässt sich nachträglich nicht umschreiben.

```bash
PRODUCT_RATING_BASE_PATH=/produkte npm run package:deb
docker build --build-arg PRODUCT_RATING_BASE_PATH=/produkte \
  -f docker/Dockerfile -t product-rating .
```

Der Proxy schneidet das Präfix wieder ab (`proxy_pass … /` mit Schrägstrich am
Ende), die Anwendung antwortet also weiterhin auf `/` und `/api/v1` und braucht
keine eigene Einstellung. `server.base_url` bekommt den vollen Pfad, zum
Beispiel `https://heim.example.org/produkte`. Zwei Instanzen unter zwei
Unterpfaden **desselben** Hostnamens funktionieren nicht: das Sitzungs-Cookie
gilt für `/` und beide überschrieben sich gegenseitig.

---

## 8. Betrieb

- **Backup:** `product-rating backup --to <verzeichnis>` erzeugt einen
  konsistenten SQLite-Snapshot (`VACUUM INTO`) und sichert die Uploads. Ein
  einfaches Kopieren der `.db` im laufenden Betrieb ist wegen WAL nicht sicher.
  Der Dienst muss dafür nicht angehalten werden. Dieselben Snapshots erzeugt
  `packaging/examples/backup/product-rating-backup` samt Timer – gedacht für
  Maschinen, die die Anwendung dafür gar nicht erst aufrufen wollen.
- **Update:** `apt install ./product-rating_<neue-version>.deb` beziehungsweise
  `docker compose pull && docker compose up -d`. Migrationen laufen automatisch;
  vorher wird ein Datenbank-Snapshot angelegt.
- **Monitoring:** `/healthz` antwortet ohne Anmeldung mit Version, Erreichbarkeit
  der Datenbank und Beschreibbarkeit des Upload-Verzeichnisses – Status `200`
  mit `{"status":"ok",…}`, sonst `503` mit `"degraded"`. Dazu strukturierte Logs
  nach stdout, Datei oder syslog (8.2).
- **Umzug und Auswertung:** `product-rating export --to <verzeichnis>` schreibt
  den Katalog in lesbarer Form (8.3), `product-rating import --from
  <verzeichnis>` liest ihn in eine andere Instanz. Das ist ausdrücklich **kein**
  Backup – dafür ist `backup`/`restore` da, das die Datenbankdatei samt Konten
  mitnimmt.
- **Konsistenzprüfung:** `product-rating fsck --uploads` vergleicht das
  Upload-Verzeichnis in beide Richtungen mit der Fototabelle: Dateien, zu denen
  keine Zeile mehr existiert, und Zeilen, deren Datei fehlt. Gemeldet wird
  immer, gelöscht nur mit `--repair` – eine verwaiste Datei kostet Platz, eine
  zu Unrecht gelöschte ein Foto.
- **Webserver davor:** `product-rating proxy-config --server <name>` schreibt
  die Konfiguration für nginx, Apache, Caddy oder Traefik – nicht als Vorlage
  mit Platzhaltern, sondern mit den Werten dieser Instanz: Hostname und Pfad aus
  `server.base_url`, Adresse aus `server.host`/`server.port`, Größenlimit aus
  `uploads.max_file_size_mb`. Die Zertifikatspfade nimmt `--cert` und `--key`
  entgegen (7.3).

### Web Push einrichten

Web Push braucht die HTTPS-Adresse der App in `server.base_url` und ausgehendes
HTTPS vom Server zum Push-Dienst. Erlaubte Ziele sind `*.push.apple.com` für
iPhone und iPad, `fcm.googleapis.com` für Chrome und
`updates.push.services.mozilla.com` für Firefox.

1. Den VAPID-Schlüssel einmal erzeugen. Die Datei enthält ausschließlich den
   privaten P-256-Schlüssel als Base64url-Text. Der App-Prozess muss sie lesen
   können. Die Befehle legen sie mit Modus `0600` an und schützen eine
   vorhandene Datei vor Überschreiben.

   **Debian-Paket**

   ```bash
   sudo -u product-rating sh <<'SH'
   umask 077
   set -C
   node -p "require('node:crypto').generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'jwk' }).d" > /var/lib/product-rating/push-vapid.key
   SH
   ```

   In `/etc/product-rating/config.toml` unter `[push]` die Werte
   `enabled = true` und `secret_file = "/var/lib/product-rating/push-vapid.key"`
   setzen. Anschließend den Dienst mit `systemctl restart product-rating`
   neu starten.

   **Docker Compose**

   ```bash
   docker compose exec -T app sh <<'SH'
   umask 077
   set -C
   node -p "require('node:crypto').generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'jwk' }).d" > /data/push-vapid.key
   SH
   ```

   `PR_PUSH__ENABLED: "true"` in der Umgebung des Compose-Dienstes setzen
   und ihn mit `docker compose up -d app` neu erstellen. Die Datei bleibt
   im Datenvolume.

2. In product-rating als Admin **Verwaltung → Benachrichtigungen → Web Push
   freigeben** wählen.
3. Auf dem iPhone oder iPad die Web-App ab iOS/iPadOS 16.4 vom Home-Bildschirm
   öffnen. Unter **Einstellungen → Benachrichtigungen** Mitteilungen aktivieren,
   die iOS-Abfrage bestätigen und eine Testmitteilung senden.

Der Push-Dienst erhält den Abo-Endpunkt, den öffentlichen VAPID-Schlüssel und
ein signiertes Token mit der Herkunft aus `server.base_url`. Er sieht außerdem
Zeitpunkt, Größe, Gültigkeitsdauer und Dringlichkeit. Der Nachrichteninhalt ist
nach [RFC 8291](https://www.rfc-editor.org/rfc/rfc8291.html) bis zum Gerät
verschlüsselt. Bei der Testmitteilung verschickt der Server ein Testsignal und
der Service Worker setzt den sichtbaren Text lokal ein.

Die Freigabe der Instanz kann der Admin jederzeit sperren. Nutzer können
ihr Abo für die jeweilige Installation abmelden. Abmeldung vom Konto oder
Widerruf der Sitzung entfernt zugehörige Abos auf dem Server. Das lokale Abo
kann im Browser verbleiben. Nach einer erneuten Anmeldung muss der Nutzer
Mitteilungen wieder aktivieren. Wenn das Abo noch mit einer anderen Sitzung
verknüpft ist, zunächst **Lokales Abo entfernen** wählen. Der private
Schlüssel gehört in die geschützte Sicherung der Instanz. Nach einem
Schlüsselwechsel müssen Nutzer das alte Abo deaktivieren und erneut aktivieren.

### 8.1 Kommandozeile

`product-rating <befehl>` ist der einzige Einstiegspunkt: Der systemd-Dienst
ruft `serve` auf, das `postinst` `migrate`, alles Weitere ein Mensch auf der
Konsole. Im Container liegt derselbe Befehl unter
`node /app/server/dist/index.js`, zum Beispiel
`docker compose exec app node /app/server/dist/index.js user list`.

| Befehl | Wirkung |
|---|---|
| `serve` | API und Weboberfläche ausliefern; wendet vorher fehlende Migrationen an |
| `migrate` | Migrationen anwenden und beenden (idempotent, mit Snapshot vorweg) |
| `user add\|list\|disable\|enable\|passwd` | Konten anlegen, auflisten, sperren, entsperren, Passwort setzen |
| `user reset-link\|lock` | Passwort-Link ausgeben; Passwort entziehen (nur noch per Link erreichbar) |
| `user display-name <name> [text]` | Anzeigenamen setzen; ohne Text wieder entfernen |
| `invite create\|list\|revoke` | Einladungscodes ausgeben, auflisten, zurückziehen |
| `backup --to <dir>` | Snapshot aus `VACUUM INTO` plus Fotos, `--keep-days N` als Aufbewahrungsgrenze |
| `restore --from <dir>` | Snapshot zurückspielen, nach ausdrücklicher Bestätigung (`--yes` überspringt sie) |
| `export --to <dir>` | Katalog als JSON und/oder CSV schreiben; `--with-photos` nimmt die Bilder mit, `--no-users` lässt die Konten weg |
| `import --from <dir>` | Export einlesen; `--owner`, `--update`, `--skip-users`, `--dry-run` |
| `fsck --uploads` | Upload-Verzeichnis gegen die Fototabelle prüfen, `--repair` löscht verwaiste Dateien |
| `proxy-config --server <name>` | Webserver-Konfiguration für diese Instanz schreiben (`nginx`, `apache`/`apache2`/`httpd`, `caddy`, `traefik`); `--cert`/`--key`, `--domain`, `--base-path`, `--out` |
| `help [befehl]`, `version` | Hilfe und Version |

Jeder Befehl versteht zusätzlich die Konfigurationsschalter aus 6:
`--config <datei>`, `--set <sektion>.<schlüssel>=<wert>` und die Kurzformen
`--host`, `--port`, `--base-url`, `--database`, `--uploads`, `--temp`,
`--log-level`, `--log-format`, `--log-destination`. Damit lässt sich jeder
Befehl auf eine zweite Instanz richten. Einzige Doppelbelegung: `fsck --uploads`
meint die Prüfung, nicht den Pfad – dafür `--set paths.uploads=<dir>`.

**Bash-Vervollständigung.** `packaging/completion/product-rating.bash`
vervollständigt mit TAB die Befehle, die Unterbefehle von `user` und `invite`,
die Optionen jedes Befehls samt Konfigurationsschaltern und deren Werte, soweit
es eine feste Auswahl gibt (`--log-level`, `--format`, `--server`, `--role`,
die Schlüssel hinter `--set` und für einige davon auch den Wert) oder es Pfade
sind. Kontonamen und Einladungscodes bietet sie bewusst nicht an: Dafür müsste
TAB die Datenbank der gerade konfigurierten Instanz öffnen. Voraussetzung ist
das Paket `bash-completion` (Debian/Ubuntu und Rocky Linux gleichnamig), ab
Version 2.7 und Bash 4.2.

Das Debian-Paket installiert die Datei als
`/usr/share/bash-completion/completions/product-rating`; sie wird beim ersten
TAB in einer neuen Shell geladen. Ohne Paket, etwa in einem Checkout:

```bash
# für das eigene Konto
install -D -m 0644 packaging/completion/product-rating.bash \
  "${XDG_DATA_HOME:-$HOME/.local/share}/bash-completion/completions/product-rating"
# oder nur für die laufende Shell
source packaging/completion/product-rating.bash
```

Im Container hilft sie nicht: Das Image hat weder `bash-completion` noch
`product-rating` im `PATH`, der Aufruf läuft dort über `docker compose exec`.
Wer einen Befehl oder eine Option ergänzt, trägt sie auch in die Completion ein;
`server/src/cli/completion.test.ts` vergleicht deren Listen mit den Hilfetexten,
dem Konfigurationsschema und den Proxy-Zielen und scheitert bei einer Lücke.

Exit-Codes: `0` erledigt, `1` fehlgeschlagen oder Fund (`fsck`), `2` falsch
aufgerufen. Ergebnisse gehen nach stdout, Fortschritt und Fehler nach stderr –
`product-rating invite create` liefert also genau den Code auf stdout und lässt
sich weiterverarbeiten.

Passwörter nimmt die CLI nie als Argument entgegen; sie stünden in der
Shell-History und in der Prozessliste. Entweder fragt sie danach (zweimal, ohne
Echo) oder sie liest sie mit `--password-stdin` aus einer Pipe:

```bash
product-rating user add anna --role admin
echo "…" | product-rating user add tom --password-stdin
product-rating invite create --note "für Tom"

systemctl stop product-rating
product-rating restore --from /var/backups/product-rating/2026-08-16_030000
systemctl start product-rating
```

`restore` überschreibt den laufenden Zustand, deshalb erst den Dienst anhalten:
Ein laufender Server hält die Datenbank offen und schriebe in die Datei, die
gerade ersetzt wird. Die vorhandene Datenbank wird vorher als
`pre-restore-<zeitstempel>.db` daneben abgelegt. Die bisherigen Uploads bleiben
als `<uploads-pfad>.pre-restore-<zeitstempel>` erhalten. Beide gehören für eine
Wiederherstellung des vorherigen Zustands zusammen; erst nach Prüfung des
Restores löschen. Vor Änderungen prüft `restore` das Upload-Verzeichnis und
alle in der Snapshot-Datenbank referenzierten Originale und Thumbnails und
bereitet die eingehenden Dateien vor. Ein unvollständiger Snapshot wird abgelehnt.
Solange diese Vorbereitung läuft, liegen die Fotos zweimal auf der Platte;
entsprechend viel Platz muss frei sein. Datenbankdatei und Upload-Verzeichnis
werden vollständig ausgetauscht, behalten dabei aber Eigentümer und Rechte des
Bestands – ein `restore` als `root` sperrt den Dienst also nicht aus seinen
eigenen Dateien aus. Das gilt gleichermaßen im Docker- und Debian-Betrieb.

Offline-Erfassungen sind an das ursprünglich bestätigte Konto gebunden. Diese
Zuordnung bleibt für Offline-Kaltstarts gespeichert und wird beim Abmelden
entfernt. Ein anderes Konto sieht und synchronisiert dessen Warteschlange nicht.
Ältere Erfassungen ohne Kontozuordnung müssen unter Einstellungen ausdrücklich
als eigene Erfassung übernommen werden, bevor sie übertragen werden. Nach einem
vorübergehenden Sync-Fehler erfolgt kein sofortiger automatischer Wiederholungsversuch;
eine neue Online-Verbindung oder der manuelle Sync startet den nächsten Versuch.

### 8.2 Logging

`log.level` bestimmt die Ausführlichkeit, `log.format` die Form (`json` für
Auswertung, `pretty` für den Blick auf die Konsole) und `log.destination` das
Ziel:

| Ziel | Wohin | Anmerkung |
|---|---|---|
| `stdout` | Standardausgabe | Standard. Unter systemd das Journal, im Container das, was `docker logs` zeigt |
| `file` | `log.file` | Verzeichnis wird beim Start geprüft und angelegt; Rotation über `/etc/logrotate.d/product-rating` (`copytruncate`) |
| `syslog` | lokaler syslog-Dienst | Über `logger` (util-linux), Facility `daemon`, Priorität je Zeile. Beim Start wird eine Testzeile geschrieben; klappt das nicht, bricht der Start mit Begründung ab |

Anmeldeversuche stehen unter einem einheitlichen Ereignisnamen im Log:
`event: "auth.login"` mit `outcome` `success`, `failure` oder `rate_limited`,
dazu Benutzername, IP und – nur im Log, nie in der Antwort – der Grund
(`unknown_user`, `wrong_password`, `account_disabled`). Damit lässt sich „alle
Fehlversuche dieser Adresse“ abfragen, ohne nach Sätzen zu suchen.

### 8.3 Export und Import

`export` und `import` bewegen **Daten**, nicht eine Installation. Der
Unterschied zu `backup`/`restore`:

| | `backup` / `restore` | `export` / `import` |
|---|---|---|
| Umfang | ganze Instanz: Datenbankdatei, Konten mit Passwörtern, Sitzungen, Einladungen, Uploads | Konten **ohne** Passwörter, Kategorienliste, Produkte, Bewertungen, Preise, Fotos |
| Form | SQLite-Datei und Bilddateien | JSON und CSV, Bilder als WebP |
| Ziel | dieselbe Anwendung, meist dieselbe Maschine | eine andere Instanz, ein Tabellenprogramm |
| Konten | kommen mit, samt Hash | werden drüben angelegt, aber ohne Passwort |

```bash
product-rating export --to /srv/umzug --format both --with-photos
product-rating export --to /tmp/tabelle --format csv --no-users   # nur Daten
product-rating import --from /srv/umzug --dry-run   # erst schauen
product-rating import --from /srv/umzug            # dann einlesen
product-rating user reset-link anna                # Link je Konto weitergeben
```

**Was geschrieben wird:**

```
/srv/umzug/export.json     alles, in der Form, die "import" liest
/srv/umzug/users.csv       eine Zeile je Konto, ohne alles Geheime (entfällt mit --no-users)
/srv/umzug/products.csv    eine Zeile je Produkt, mit Anzahl und Durchschnitt
/srv/umzug/ratings.csv     eine Zeile je Bewertung
/srv/umzug/prices.csv      eine Zeile je erfasstem Preis
/srv/umzug/photos/         die Detailbilder (nur mit --with-photos)
```

**Konten reisen mit, ihre Passwörter nicht.** Der Export enthält
Benutzername, Anzeigename, Rolle, E-Mail-Adresse, die beiden Daten und – wo ein
Konto eine gewählt hat – die Darstellung (`appearance`, nur in der JSON-Datei,
nicht in `users.csv`), aber **keine Passwort-Hashes**; eine Datei, die welche
mitnähme, wäre ein Satz Zugangsdaten und keine Datensicherung. Nennt eine Datei
aus einer neueren Version ein Layout oder eine Palette, die es hier nicht gibt,
bekommt das Konto an dieser Stelle den Standard; der Import scheitert daran
nicht.

Der Import legt die Konten deshalb **ohne Passwort** an: sie sind mit
`password_reset_required` markiert, tragen den Sperrvermerk als Hash und lassen
sich erst betreten, wenn eine Administratorin oder ein Administrator je einen
Passwort-Link ausgibt (5.2). Der Import sagt am Ende, wen das betrifft:

```
accounts: 2 new, 0 already here
…
2 account(s) arrived without a password. Hand each of them a link:
  product-rating user reset-link anna
  product-rating user reset-link bert
```

Konten, die drüben schon existieren, bleiben unangetastet – Rolle, E-Mail und
Passwort dieser Instanz wiegen schwerer als eine Datei. `--skip-users` legt gar
keine Konten an; dann muss jeder Name drüben existieren oder von
`--owner <konto>` übernommen werden. Ein Name, der weder hier noch in der Datei
steht, bricht den Import ab, **bevor** etwas geschrieben wird.

**Konten mitzunehmen ist abschaltbar.** `product-rating export --no-users`
lässt sie weg: `users.csv` entsteht gar nicht erst, und in `export.json` fehlt
der Schlüssel `users` – bewusst nicht als leere Liste, denn „keine Konten in
dieser Datei“ und „diese Instanz hat keine Konten“ sind zwei verschiedene
Aussagen. Für einen Umzug will man die Konten (sonst hat drüben niemand die
Bewertungen abgegeben, und der Import braucht `--owner`); für eine Datei, die
nur als Tabelle gelesen wird, haben die Namen des Haushalts dagegen nichts
verloren. Die Benutzernamen an den Bewertungen, Preisen und Fotos bleiben in
beiden Fällen stehen – sie sind die Zuordnung, die der Import braucht.

**Zusammenführen statt Ersetzen.** Ein Produkt, das drüben schon existiert,
behält seine Daten (`--update` schreibt sie über und holt es zugleich aus dem
Papierkorb); eine vorhandene Bewertung wird nie überschrieben – ein Urteil
gehört dem, der es abgegeben hat. Damit ist derselbe Import zweimal
ausführbar, ohne dass sich etwas verdoppelt: Fotos erkennt der Import an Konto
und Aufnahmezeitpunkt wieder, Preise an Konto, Einkaufstag, Betrag und der
Markierung als Aktionspreis – ein normaler Preis und ein Angebot über denselben
Betrag am selben Tag bleiben zwei Einträge. Bilder laufen beim Einlesen durch denselben Weg
wie ein Upload – neu kodiert, Thumbnail erzeugt, Metadaten entfernt. Die
Markierung als Aktionspreis reist als `special` mit, in `prices.csv` als Spalte
`special` mit `1` oder `0`. Dateien von davor kennen sie nicht: Neue Preise
daraus werden normale Preise, und beim Wiedererkennen zählen nur Konto,
Einkaufstag und Betrag – ein Eintrag, den jemand drüben inzwischen als
Aktionspreis markiert hat, kommt so nicht ein zweites Mal als normaler Preis
hinzu. Ein Gericht trägt keinen Aktionspreis; steht einer in der Datei, wird
der Preis ohne Markierung übernommen und das als Problem gemeldet. Eine neue
Version des Dateiformats braucht es für das Feld nicht, denn ein zusätzliches
Feld kann ein älterer Leser nicht missverstehen.

**Kategorien reisen als Namen.** `export.json` trägt die ganze Liste –
auch Einträge, die noch an keinem Produkt hängen – samt Markierung „häufig
genutzt“, und jedes Produkt nennt seine Kategorien als Liste von Namen. Der
Import legt an, was drüben fehlt, mit der Markierung aus der Datei; ein Name,
den es drüben schon gibt (auch in anderer Groß- und Kleinschreibung), bleibt,
wie er ist – wie bei den Konten wiegt die Instanz schwerer als die Datei.
`--update` ersetzt die Kategorien eines vorhandenen Produkts durch die der
Datei. In `products.csv` stehen sie in einer Spalte `categories`, durch „; “
getrennt.

Seit den Kategorien hat das Dateiformat die Version 2. Dateien der Version 1
mit dem früheren Einzelwert `category` liest der Import weiterhin und macht aus
jedem Wert einen Eintrag der Liste. Eine ältere Installation lehnt eine Datei
der Version 2 dagegen ab, statt die fehlende `category` als „keine“ zu lesen und
sie mit `--update` zu löschen.

**Einträge ohne EAN reisen mit ihrer Kennung.** Seit Version 3 trägt jedes
Produkt `kind` und `id`, die EAN darf `null` sein. Gescannte Produkte findet der
Import wie bisher über die EAN; einen Eintrag ohne EAN erkennt er an der
Kennung wieder und legt ihn drüben mit derselben an – so bleibt auch hier ein
zweiter Lauf ohne Doppelungen. Eine Kennung, die drüben einem Produkt mit EAN
gehört, wird übersprungen und gemeldet, ebenso ein Gericht mit EAN. Weil die
Kennung eines Produkts sein Verzeichnis unter `paths.uploads` benennt, nimmt
der Import nur das Format einer UUID an; alles andere lehnt er als ungültige
Datei ab. Eine von Hand geschriebene Datei ohne `id` legt Einträge ohne EAN bei
jedem Lauf neu an. Versionen 1 und 2 liest der Import weiter, ihre Einträge
sind alle Produkte. In `products.csv` steht die Art in der Spalte `kind`, die
EAN-Spalte bleibt bei Einträgen ohne leer.

Die Markierung als Preisbeobachtung reist als `priceWatch` mit, in
`products.csv` als Spalte `price_watch` mit `1` oder `0`. Wie beim Aktionspreis
braucht es dafür keine neue Version des Dateiformats. Dateien von davor kennen
das Feld nicht: Neue Einträge daraus sind unmarkiert, und `--update` lässt eine
hier gesetzte Markierung stehen, statt sie mit einer alten Datei zu löschen.

Bekommt ein zuvor ohne EAN importiertes Produkt später einen Barcode, erkennt
der nächste Import es auch mit EAN an seiner bisherigen Kennung wieder.
`--update` trägt die EAN nach; ohne diesen Schalter bleibt der Eintrag
unverändert, Bewertungen werden weiterhin demselben Eintrag zugeordnet.
Verweisen Kennung und EAN auf verschiedene vorhandene Einträge oder gehört die
Kennung zu einem Gericht bzw. zu einer anderen EAN, wird der Import dieser
Zeile mit einer Meldung übersprungen.

**CSV** ist RFC 4180 mit Byte Order Mark, damit ein Tabellenprogramm
„Getränke“ liest und nicht „GetrÃ¤nke“. Es ist ein reines Ausgabeformat;
eingelesen wird die JSON-Datei.

### 8.4 HTTP 403 bei Anmeldung oder Speichern

Bei `forbidden` die Rechte des Kontos prüfen. Bei `origin_rejected` hat die
Herkunftsprüfung die Anfrage abgelehnt. Schon die Anmeldung sendet einen
POST. Deshalb kann die Seite laden, während die Anmeldung scheitert.

Die Warnung `csrf.reject` nennt den Grund. Bei der Standardausgabe unter
systemd findet man sie mit `journalctl -u product-rating -g 'csrf\.'`.

- Bei `unknown_origin` die öffentliche Adresse der App mit `server.base_url`
  vergleichen. Schema, Hostname und Port müssen stimmen. Bei einer Installation
  unter einem Unterpfad gehört auch dieser in die URL, etwa
  `https://produkte.example.org/rating/`. Die Origin-Prüfung selbst vergleicht
  nur Schema, Hostname und Port.
- Bei `no_origin` fehlt bei einer Anfrage mit Sitzungscookie sowohl `Origin`
  als auch `Referer`. Prüfen, ob ein Proxy diese Header entfernt.

Das Debian-Paket liest standardmäßig `/etc/product-rating/config.toml`.
Nach einer Änderung mit `sudo systemctl restart product-rating` neu starten.
Die mitgelieferten Compose-Dateien übernehmen `PRODUCT_RATING_BASE_URL` als
`PR_SERVER__BASE_URL`. Nach einer Änderung den Container neu erstellen.

`csrf.ignored_origin` meldet beim Start einen Eintrag in
`server.trusted_origins` mit einem anderen Schema als HTTP oder HTTPS.
`position` zählt die Listeneinträge ab 1. Die URL bleibt aus dem Log.

`csrf.address_mismatch` meldet pro Prozess bis zu acht verschiedene unbekannte
Zieladressen. Die Angabe kann die interne Adresse eines Proxys oder einen
fremden Hostnamen enthalten. Vor einer Änderung die tatsächlich vorgesehene
Adresse prüfen. `server.trust_proxy` nur aktivieren, wenn die App ausschließlich
über einen vertrauenswürdigen Proxy erreichbar ist, der die weitergereichten
Header selbst setzt. Diese Diagnose erweitert die erlaubten Herkünfte nicht.

---

## 9. Entwicklung

Einmalig eine lokale Konfiguration und ein Secret anlegen (beides ist über
`.gitignore` ausgeschlossen):

```bash
cp config/config.example.toml config/config.toml
# in config/config.toml auf lokale Pfade zeigen, relativ zur Datei erlaubt:
#   [paths] database = "../data/db/app.db"
#           uploads  = "../data/uploads"
#           temp     = "../data/tmp"
#   [auth]  secret_file = "secret.env"
install -m 600 /dev/null config/secret.env
openssl rand -hex 32 > config/secret.env
```

Damit die Anmeldung aus dem Vite-Dev-Server heraus funktioniert, gehört dessen
Herkunft in die Konfiguration – der Proxy reicht den `Origin`-Header des
Browsers durch, und die Origin-Prüfung lehnt alles Unbekannte ab:

```toml
[server]
trusted_origins = ["http://localhost:5173"]
```

Den ersten Administrator legt der erste Start aus der Umgebung an:

```bash
BOOTSTRAP_ADMIN_USER=chef BOOTSTRAP_ADMIN_PASSWORD=... npm run dev
```

```bash
npm install                 # npm-Workspaces: server, web, shared
npm run dev                 # API auf :8080, Vite-Dev-Server auf :5173
npm run migrate             # Migrationen anwenden
npm run db:generate         # Migration aus geändertem Schema erzeugen
npm test                    # Vitest
npm run lint && npm run typecheck
npm run build               # Produktions-Bundle nach dist/
npm run package:deb         # Debian-Paket bauen
PRODUCT_RATING_BASE_PATH=/produkte npm run build   # Bau für einen Unterpfad (7.3)
docker build -f docker/Dockerfile -t product-rating .   # Image bauen

npm run icons  --workspace @product-rating/web   # Icons aus den SVG-Quellen
npm run preview --workspace @product-rating/web  # Bau auf :4173 ausliefern
```

`npm test` läuft in zwei Vitest-Projekten: `node` für `server/` und `shared/`,
`web` mit jsdom und Testing Library für die Oberfläche. Ein einzelnes Projekt
lässt sich mit `npx vitest run --project web` starten. Die Tests der Oberfläche
ersetzen nur `fetch` und laufen sonst durch den echten API-Client und den echten
Query-Cache, damit auch die Übersetzung der Fehler mit geprüft wird.

Der Service Worker existiert nur im gebauten Zustand – im Dev-Server ist er
abgeschaltet, sonst würde er genau die Dateien zwischenspeichern, die Vite bei
jeder Änderung austauscht. Wer ihn ausprobieren will, nimmt `npm run build` und
`npm run preview`; der Preview-Server hat denselben API-Proxy wie der
Dev-Server, und `http://localhost:4173` gilt dem Browser als sicherer Kontext,
sodass Service Worker und Kamera ohne TLS funktionieren. Die Herkunft gehört
dann zusätzlich in `server.trusted_origins`.

In der Entwicklung ist `server.static_dir` leer, der Server also reine API. Wer
den gebauten Gesamtstand ohne Container sehen will – Oberfläche und API auf
einer Herkunft, so wie im Betrieb –, baut einmal und startet den Server mit
gesetztem Verzeichnis:

```bash
npm run build
PR_SERVER__STATIC_DIR="${PWD}/web/dist" npm start
```

Schemaänderungen laufen immer über `server/src/db/schema.ts` plus
`npm run db:generate`; die erzeugte SQL-Datei unter
`server/src/db/migrations/` wird eingecheckt. Vor jeder Migration einer
bestehenden Datenbank legt der Runner selbständig einen Snapshot
`pre-migration-<zeitstempel>.db` neben der Datenbank an.

Repository-Struktur:

```
server/     Fastify-API, Drizzle-Schema und Migrationen, CLI
web/        React-PWA
shared/     gemeinsame Typen und Zod-Schemata
config/     config.example.toml
packaging/  build-deb.sh, debian/ (control, Maintainer-Skripte, Unit,
            logrotate, Konfiguration), examples/ (nginx, apache2, caddy,
            traefik, systemd, ufw, backup)
docker/     Dockerfile, Entrypoint, Container-Konfiguration, Compose-Dateien
            (einzeln und mit Caddy davor)
```

### 9.1 Versionen und Release

**Eine Version für das ganze Repository**, nach [SemVer](https://semver.org):
`MAJOR.MINOR.PATCH`. Für eine Haushalts-App bedeutet das konkret:

- **MAJOR** – ein Update braucht einen Handgriff: geänderte Konfigurations-
  schlüssel, ein anderer Pfad, ein Bruch in der API.
- **MINOR** – neue Funktionen, Migrationen, die von allein durchlaufen.
- **PATCH** – Fehlerbehebungen und Sicherheitskorrekturen ohne neue Funktion.

Bis zur ersten abgenommenen Installation bleibt die Reihe bei `0.x`; `1.0.0`
vergibt der Projektinhaber, wenn eine Installation produktiv läuft. In der
`0.x`-Reihe steht MINOR für alles, was sonst MAJOR wäre.

**Jeder Merge nach `main` erhöht die Version**, auch ohne Release. Sonst trägt
ein Paket, das jemand nach `git pull` selbst baut, dieselbe Nummer wie das
vorige, und weder `dpkg` noch `/healthz` können die beiden unterscheiden. Der
Branch hebt die Version deshalb vor dem Merge an – Schritt 1 und 2 unten,
ohne Tag:

```bash
npm version minor --workspaces --include-workspace-root --no-git-tag-version   # oder patch
# dazu ein neuer Eintrag oben in packaging/debian/changelog
```

Die CI prüft das bei jedem Pull Request auf `main` (Abschnitt 9.2). Ein
direkter Push auf `main` umgeht die Prüfung; verhindern lässt sich das nur
mit einem Branch-Schutz in den GitHub-Einstellungen des Repositorys.

**Quelle der Wahrheit sind die `package.json`-Dateien.** Daraus liest
`product-rating version` und `/healthz` (über `server/package.json`) und
`packaging/build-deb.sh` (über die Datei im Wurzelverzeichnis). Die Web-App
bekommt ihre Nummer beim Bau aus `web/package.json` und zeigt sie oben rechts
in den Einstellungen. Meldet `/healthz` eine andere, steht die Server-Version
darunter; ist sie neuer, mit dem Hinweis, dass die Aktualisierung der App noch
aussteht – das Telefon läuft dann noch auf dem alten, vom Service Worker
gecachten Bundle. Die
Änderungsgeschichte steht in [HISTORY.md](HISTORY.md) – ein eigenes `CHANGELOG`
gibt es bewusst nicht, es liefe daneben her. `packaging/debian/changelog` ist
kein zweites Verzeichnis der Änderungen, sondern der kurze Paketeintrag, den
`dpkg` erwartet. Dass alle Stellen dieselbe Nummer nennen, prüft
`server/src/version.test.ts` bei jedem Testlauf.

Ein Release besteht aus fünf Schritten:

```bash
# 1. Version in allen vier Manifesten setzen
npm version 0.2.0 --workspaces --include-workspace-root --no-git-tag-version

# 2. packaging/debian/changelog: neuen Eintrag oben ergänzen, Version gleich
# 3. HISTORY.md: Eintrag mit Datum und Umfang
# 4. Prüfen und committen
npm run lint && npm run typecheck && npm test
git commit -am "release: 0.2.0"

# 5. Tag schieben - der Release-Workflow baut Pakete und Images
git tag -a v0.2.0 -m "0.2.0"
git push origin main --follow-tags
```

Der Tag trägt ein `v` davor, die Version im Paket nicht: aus `v0.2.0` wird
`product-rating_0.2.0_amd64.deb`. Was der Workflow daraus baut, steht in
Abschnitt 9.2.

### 9.2 Continuous Integration

Zwei Workflows unter `.github/workflows/`:

- **`ci.yml`** läuft bei jedem Push und jedem Pull Request auf `main` und auf
  `claude/**`: `npm ci`, `format:check`, `lint`, `typecheck`, `test`, `build`.
  Für den Test der Bash-Vervollständigung installiert der Job vorher
  `bash-completion`.
  Dazu ein zweiter Job, der das Debian-Paket baut und mit `lintian` prüft, und
  ein dritter, der das Container-Image baut (ohne es zu veröffentlichen). Bei
  Pull Requests kommt der Job „Version raised“ hinzu: Er scheitert, wenn die
  Version nach dem Merge nicht höher wäre als die auf `main` (9.1). Damit
  ist genau das abgedeckt, was CLAUDE.md vor jedem Commit verlangt – nur eben
  auch dann, wenn es jemand vergisst.
- **`release.yml`** läuft auf einen Tag `v*`: baut das Debian-Paket für `amd64`
  und `arm64` – jeweils auf einem Runner der Architektur, weil
  `better-sqlite3`, `sharp` und `@node-rs/argon2` native Binärdateien mitbringen
  –, hängt beide `.deb` an ein GitHub-Release und schiebt ein Multi-Arch-Image
  nach `ghcr.io/<owner>/product-rating` (Tags: die Version, `MAJOR.MINOR`,
  `MAJOR` und `latest`).

Beide Workflows brauchen keine eingerichteten Secrets: `GITHUB_TOKEN` reicht
für Release und Registry.

## 10. Lizenz

Copyright 2026 roemer2201. product-rating steht unter der **GNU Affero General
Public License, Version 3 oder (nach Wahl) jeder späteren Version**
(SPDX: `AGPL-3.0-or-later`); der vollständige Text liegt in [LICENSE](LICENSE).

Die AGPL ist eine Copyleft-Lizenz mit einer Klausel für Netzwerkdienste
(Abschnitt 13): Wer eine **veränderte** Fassung so betreibt, dass andere über
ein Netzwerk mit ihr arbeiten, muss diesen Nutzern den Quellcode der
veränderten Fassung anbieten. Dafür steht in den Einstellungen neben der
Version der Link „Quellcode (AGPL-3.0)“. Sein Ziel kommt beim Bau aus
`repository` in `web/package.json` (`__APP_SOURCE_URL__`, wie die Version); ein
Fork trägt dort seine eigene Adresse ein und veröffentlicht seinen Code dort.

Dieselbe Angabe steht im Debian-Paket (`/usr/share/doc/product-rating/copyright`,
mit dem vollen Text, weil Debian die AGPL nicht unter
`/usr/share/common-licenses` mitliefert), im Label
`org.opencontainers.image.licenses` des Container-Images und als `LICENSE` im
Image unter `/app`. `server/src/license.test.ts` hält alle diese Stellen
beieinander.

Die mitgelieferten Abhängigkeiten behalten ihre eigenen Lizenzen; ihre Texte
liegen jeweils in `node_modules`. Fast alle sind freizügig (MIT, ISC, BSD,
Apache-2.0); `sharp` bringt `libvips` unter LGPL-3.0-or-later mit. Das
Debian-Paket entfernt aus `node_modules` Tests, Dokumentation und
Markdown-Dateien, lässt aber jeden Lizenzhinweis stehen: Dateien, deren Name
auf Lizenz, Notice, Copyright oder COPYING lautet, und die README eines
Pakets, das seine Lizenz nur dort nennt (etwa die Lizenztabelle der
libvips-Binärdateien). Der CI-Job des Pakets prüft das nach der Installation.

Weitere Dokumente: [CLAUDE.md](CLAUDE.md) (Arbeitsanweisungen und
Projektkonventionen), [TODO.md](TODO.md) (Umsetzungsschritte),
[HISTORY.md](HISTORY.md) (abgeschlossene Arbeiten).
