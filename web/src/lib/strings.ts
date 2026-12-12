/**
 * Every piece of text the interface shows, in one place.
 *
 * The rule from CLAUDE.md is that code, identifiers and log output are English
 * while the interface speaks German. Keeping the German in a single module is
 * what makes a later i18n pass a matter of swapping this file, and it keeps
 * wording consistent between screens that were written weeks apart.
 *
 * Texts that need a value are functions rather than templates with
 * placeholders, so the type checker catches a missing argument.
 *
 * The star scale is spelled out from `RATING_MAX_STARS` rather than written
 * into the sentences: "7 von 10" has to follow the scale, not a number somebody
 * has to remember to change here too.
 */

import { RATING_MAX_STARS } from '@product-rating/shared';

export const pushTestMessage = {
  title: 'product-rating',
  body: 'Das ist eine Testmitteilung.',
};

export const strings = {
  app: {
    name: 'product-rating',
    tagline: 'Produkte scannen, fotografieren und bewerten',
  },

  nav: {
    label: 'Hauptnavigation',
    catalogue: 'Katalog',
    scan: 'Scannen',
    ratings: 'Bewertungen',
    settings: 'Einstellungen',
  },

  common: {
    loading: 'Wird geladen …',
    retry: 'Erneut versuchen',
    cancel: 'Abbrechen',
    save: 'Speichern',
    saving: 'Wird gespeichert …',
    saved: 'Gespeichert.',
    edit: 'Bearbeiten',
    delete: 'Löschen',
    deleting: 'Wird gelöscht …',
    confirmDelete: 'Wirklich löschen?',
    back: 'Zurück',
    close: 'Schließen',
    logout: 'Abmelden',
    optional: 'optional',
    toCatalogue: 'Zum Katalog',
    loadMore: 'Mehr laden',
    loadingMore: 'Wird nachgeladen …',
    copy: 'Kopieren',
    copied: 'Kopiert.',
    copyFailed: 'Kopieren hat nicht geklappt – bitte von Hand markieren.',
    never: 'nie',
  },

  /*
   * The pull-to-refresh gesture. The screen shows a symbol, not these words:
   * they are the running commentary for assistive technology, which has no
   * other way to tell that the list is about to be, or is being, reloaded.
   */
  pullRefresh: {
    idle: 'Zum Aktualisieren ziehen',
    ready: 'Loslassen zum Aktualisieren',
    refreshing: 'Wird aktualisiert …',
  },

  session: {
    checking: 'Anmeldung wird geprüft …',
    unreachable: 'Der Server ist gerade nicht erreichbar.',
    // Label and name are separate so the header can break the line between
    // them when it runs out of room, instead of cutting the name off.
    loggedInAsLabel: 'Angemeldet als',
    logoutFailed: 'Abmelden hat nicht geklappt.',
  },

  login: {
    title: 'Anmelden',
    intro: 'Melde dich mit deinem Konto an.',
    username: 'Benutzername',
    password: 'Passwort',
    submit: 'Anmelden',
    submitting: 'Wird angemeldet …',
    wrongCredentials: 'Benutzername oder Passwort ist falsch.',
    noAccount: 'Du hast einen Einladungscode?',
    toRegister: 'Konto anlegen',
  },

  register: {
    title: 'Registrieren',
    intro: 'Ein Konto entsteht nur mit einem Einladungscode.',
    username: 'Benutzername',
    usernameHint: '3 bis 32 Zeichen: Buchstaben, Ziffern, Punkt, Bindestrich, Unterstrich.',
    displayName: 'Anzeigename',
    displayNameHint:
      'So erscheinst du bei den Bewertungen. Lässt sich jederzeit in den Einstellungen ändern.',
    password: 'Passwort',
    email: 'E-Mail',
    emailHint: 'Wird nur für Hinweise genutzt und kann leer bleiben.',
    invite: 'Einladungscode',
    inviteHint: 'In der Form A1B2-C3D4-E5F6, von einer Administratorin oder einem Administrator.',
    submit: 'Konto anlegen',
    submitting: 'Konto wird angelegt …',
    haveAccount: 'Schon ein Konto?',
    toLogin: 'Anmelden',
  },

  reset: {
    title: 'Neues Passwort setzen',
    intro: 'Über diesen Link kannst du ein neues Passwort für dein Konto wählen.',
    forUser: (username: string) => `Konto: ${username}`,
    checking: 'Link wird geprüft …',
    password: 'Neues Passwort',
    passwordHint: 'Nach dem Speichern wirst du gleich angemeldet.',
    submit: 'Passwort setzen',
    submitting: 'Wird gesetzt …',
    invalid:
      'Dieser Link gilt nicht mehr. Er ist abgelaufen, wurde schon benutzt oder wurde durch einen neueren ersetzt – bitte einen neuen anfordern.',
    missing:
      'In der Adresse fehlt der Link-Code. Bitte den Link aus der Nachricht vollständig öffnen.',
    toLogin: 'Zur Anmeldung',
  },

  /** Field names, used in labels and in messages that have to name a field. */
  fields: {
    username: 'Benutzername',
    displayName: 'Anzeigename',
    password: 'Passwort',
    newPassword: 'Neues Passwort',
    currentPassword: 'Aktuelles Passwort',
    email: 'E-Mail',
    invite: 'Einladungscode',
    ean: 'EAN',
    name: 'Name',
    variant: 'Sorte',
    brand: 'Marke',
    /** The brand field of a dish: where the recipe comes from. */
    source: 'Quelle',
    category: 'Kategorie',
    categories: 'Kategorien',
    notes: 'Notizen',
    comment: 'Kommentar',
  },

  /**
   * What a failed client side check means, keyed by field. The server validates
   * everything a second time; these texts only save a round trip.
   */
  validation: {
    fallback: 'Diese Eingabe passt nicht.',
    username:
      'Der Benutzername braucht 3 bis 32 Zeichen: Buchstaben, Ziffern, Punkt, Bindestrich oder Unterstrich.',
    displayName: 'Der Anzeigename braucht 2 bis 40 Zeichen.',
    password: 'Bitte ein Passwort eingeben.',
    email: 'Bitte eine gültige E-Mail-Adresse eingeben oder das Feld leer lassen.',
    invite: 'Bitte den Einladungscode eingeben, zum Beispiel A1B2-C3D4-E5F6.',
    ean: 'Diese EAN stimmt nicht – bitte die Ziffern prüfen.',
    name: 'Bitte einen Namen eingeben.',
    comment: 'Der Kommentar ist zu lang.',
  },

  errors: {
    network: 'Keine Verbindung zum Server. Bitte die Netzwerkverbindung prüfen.',
    unauthorized: 'Die Anmeldung ist abgelaufen. Bitte erneut anmelden.',
    forbidden: 'Dafür fehlen die Rechte.',
    originRejected:
      'Der Server hat die Herkunft der Anfrage abgelehnt. Bitte die öffentliche Adresse der App mit server.base_url abgleichen lassen.',
    missingOrigin:
      'Die Herkunft der Anfrage fehlt. Bitte prüfen lassen, ob ein Proxy die Header Origin und Referer entfernt.',
    notFound: 'Das gibt es hier nicht (mehr).',
    conflict: 'Das gibt es schon.',
    invalidRequest: 'Die Eingabe passt nicht. Bitte prüfen.',
    tooLarge: 'Die Datei ist zu groß.',
    tooLargeMb: (megabytes: number) => `Das Bild ist größer als die erlaubten ${megabytes} MB.`,
    rateLimited: (seconds: number) =>
      `Zu viele Versuche. Bitte ${seconds} Sekunden warten und es dann noch einmal probieren.`,
    server: 'Der Server hat einen Fehler gemeldet. Bitte später erneut versuchen.',
    unknown: 'Unerwarteter Fehler.',
    passwordTooShort: (minimum: number) =>
      `Das Passwort muss mindestens ${minimum} Zeichen lang sein.`,
    usernameTaken: 'Dieser Benutzername ist schon vergeben.',
    inviteInvalid: 'Der Einladungscode ist ungültig, abgelaufen oder schon benutzt.',
    passwordResetRequired:
      'Für dieses Konto muss ein neues Passwort gesetzt werden. Bitte einen Passwort-Link von der Verwaltung anfordern.',
    resetLinkInvalid:
      'Dieser Link gilt nicht mehr. Er ist abgelaufen, wurde schon benutzt oder wurde ersetzt.',
    eanTaken: 'Zu dieser EAN gibt es schon ein Produkt.',
    categoryNameTaken: 'Eine Kategorie mit diesem Namen gibt es schon.',
    categoryUnknown:
      'Eine der gewählten Kategorien gibt es nicht mehr. Bitte die Auswahl prüfen und erneut speichern.',
    unsupportedImage: 'Dieses Bildformat wird nicht angenommen.',
    photoUnreadable: 'Diese Datei lässt sich nicht als Bild lesen.',
  },

  notFound: {
    title: 'Seite nicht gefunden',
    text: 'Diese Adresse gehört zu keiner Ansicht der App.',
  },

  /* ------------------------------------------------------- offline and PWA */

  offline: {
    /** The strip in the running app; short, it sits above the navigation. */
    banner: 'Offline – Änderungen lassen sich gerade nicht speichern.',
    title: 'Keine Verbindung',
    text: 'Dieses Gerät ist offline. Der Katalog liegt auf dem Server, deshalb geht es erst weiter, wenn die Verbindung zurück ist.',
    hint: 'Die App selbst ist geladen und startet auch ohne Netz.',
  },

  /** The offline queue: capturing at the shelf, and getting it up later. */
  offlineCapture: {
    unassignedTitle: 'Ohne Kontozuordnung',
    unassigned:
      'Diese Erfassungen haben noch kein zugeordnetes Konto. Übernimm nur deine eigenen Erfassungen; sie werden danach mit deinem angemeldeten Konto übertragen.',
    assign: 'Das ist meine Erfassung – meinem Konto zuordnen',
    offer:
      'Das ließ sich nicht speichern – das Gerät hat gerade keine Verbindung. Soll die Eingabe gemerkt und später übertragen werden?',
    unavailable:
      'Das ließ sich nicht speichern – das Gerät hat gerade keine Verbindung. Einträge ohne Barcode lassen sich noch nicht offline merken; bitte später noch einmal speichern.',
    keep: 'Offline merken',
    keeping: 'Wird gemerkt …',
    kept: 'Gemerkt. Wird übertragen, sobald wieder eine Verbindung besteht.',

    title: 'Offline erfasst',
    intro:
      'Was ohne Verbindung eingegeben wurde, wartet hier auf die Übertragung. Zugeordnet wird es über die EAN – ob daraus ein neues Produkt wird oder ein Zusatz zu einem vorhandenen, entscheidet sich erst bei der Übertragung.',
    empty: 'Nichts offen – alles ist übertragen.',
    waiting: (count: number) =>
      count === 1 ? '1 Erfassung wartet' : `${count} Erfassungen warten`,
    sync: 'Jetzt übertragen',
    syncing: 'Wird übertragen …',
    syncResult: (synced: number) =>
      synced === 1 ? '1 Erfassung übertragen.' : `${synced} Erfassungen übertragen.`,
    capturedAt: (date: string) => `Erfasst am ${date}`,
    contains: 'Enthält',
    partProduct: 'Produktdaten',
    partRating: (stars: number) => `Bewertung (${stars} von ${RATING_MAX_STARS})`,
    partPrice: (amount: string) => `Preis (${amount})`,
    partPhotos: (count: number) => (count === 1 ? '1 Foto' : `${count} Fotos`),
    statePending: 'Wartet',
    stateConflict: 'Rückfrage',
    stateFailed: 'Abgelehnt',
    conflictTitle: 'Diese Bewertung wurde inzwischen woanders geändert',
    conflictText: (mine: number, theirs: number, date: string) =>
      `Offline erfasst: ${mine} von ${RATING_MAX_STARS}. Auf dem Server steht seit ${date}: ` +
      `${theirs} von ${RATING_MAX_STARS}.`,
    keepMine: 'Meine Offline-Eingabe',
    keepServer: 'Fassung vom Server',
    retry: 'Erneut versuchen',
    discard: 'Verwerfen',
    discardConfirm: 'Wirklich verwerfen?',
    partPhotoReplace: 'Bearbeitetes Foto, ersetzt das bisherige',
    partPhotoAdd: 'Bearbeitetes Foto, kommt als neues Foto hinzu',
    photoAlt: (label: string) => `Bearbeitetes Foto von ${label}`,
    photoConflictTitle: 'Dieses Foto gibt es so nicht mehr',
    photoConflictText:
      'Es wurde inzwischen gelöscht oder auf einem anderen Gerät geändert. Das bearbeitete Bild kann als neues Foto zum Produkt hinzukommen.',
    addAsNew: 'Als neues Foto hinzufügen',
  },

  update: {
    title: 'Neue Version verfügbar',
    text: 'Sie wird beim nächsten Neuladen übernommen.',
    reload: 'Jetzt neu laden',
    later: 'Später',
  },

  /* --------------------------------------------------------------- scanner */

  scan: {
    title: 'Scannen',
    intro: 'Halte den Barcode in den Rahmen.',
    start: 'Kamera starten',
    starting: 'Kamera wird gestartet …',
    stop: 'Kamera anhalten',
    frameLabel: 'Suchbereich für den Barcode',
    videoLabel: 'Kamerabild',
    searching: 'Suche im Katalog …',
    found: (ean: string) => `Gefunden: ${ean}`,
    torchOn: 'Licht an',
    torchOff: 'Licht aus',
    torchFailed: 'Das Licht lässt sich an dieser Kamera nicht schalten.',
    cameraSelect: 'Kamera',
    manualTitle: 'EAN von Hand eingeben',
    manualIntro: 'Geht immer – auch ohne Kamera oder bei einem beschädigten Barcode.',
    manualSubmit: 'Suchen',
    manualHint: '8, 12 oder 13 Ziffern, Leerzeichen und Bindestriche dürfen mit.',
    withoutBarcodeTitle: 'Ohne Barcode erfassen',
    withoutBarcodeIntro: 'Für selbst Gekochtes und Ware ohne Strichcode.',
    newDish: 'Gericht/Rezept',
    newLooseProduct: 'Produkt ohne Barcode',

    /** One explanation per reason the camera is unavailable. */
    problem: {
      insecureContext:
        'Die Kamera braucht eine verschlüsselte Verbindung. Diese Seite läuft über HTTP – bitte die App über HTTPS aufrufen. Die Eingabe von Hand funktioniert weiterhin.',
      unsupported:
        'Dieser Browser kann keine Kamera öffnen. Bitte die EAN von Hand eingeben oder einen anderen Browser verwenden.',
      denied:
        'Der Zugriff auf die Kamera wurde abgelehnt. In den Einstellungen des Browsers lässt er sich für diese Seite wieder erlauben.',
      missing: 'Es wurde keine Kamera gefunden.',
      unavailable:
        'Die Kamera ist gerade belegt – vermutlich von einer anderen App oder einem anderen Tab.',
      unknown: 'Die Kamera lässt sich nicht öffnen.',
    },
  },

  /* -------------------------------------------------------------- products */

  product: {
    newTitle: 'Neues Produkt',
    newIntro: 'Diese EAN ist noch nicht im Katalog. Lege das Produkt an.',
    newLooseTitle: 'Neues Produkt ohne Barcode',
    newLooseIntro:
      'Für Ware ohne Strichcode, etwa vom Bäcker, von der Theke oder vom Markt. Einen Barcode kannst du später beim Bearbeiten nachtragen.',
    newDishTitle: 'Neues Gericht',
    newDishIntro:
      'Ein Gericht oder Rezept, das ihr selbst kocht. Bewertet wird das Gericht, nicht der einzelne Kochabend.',
    editTitle: 'Produkt bearbeiten',
    editDishTitle: 'Gericht bearbeiten',
    nameHint: 'So, wie du das Produkt im Katalog wiederfinden möchtest.',
    variantHint:
      'Die Geschmacksrichtung oder Ausführung, zum Beispiel „Spaghetti Bolognese“ zur „5 Minuten Terrine“.',
    brandHint: 'Der Hersteller oder die Handelsmarke auf der Verpackung.',
    dishNameHint: 'Zum Beispiel „Spaghetti“ oder „Gulasch“.',
    dishVariantHint: 'Die Ausführung, zum Beispiel „Bolognese“ oder „Tomatensoße“ zu „Spaghetti“.',
    sourceHint: 'Woher das Rezept stammt, zum Beispiel „nach Oma“, „Thermomix“ oder „Kochbuch XY“.',
    dishNotesHint: 'Platz für das Rezept oder alles, was du dir merken willst.',
    eanAddHint:
      'Hat das Produkt doch einen Barcode, trag ihn hier ein – danach findet es der Scanner. Ändern lässt er sich später nicht mehr.',
    similarTitle: 'Gibt es das schon?',
    similarIntro: 'Diese Einträge heißen ähnlich. Wenn einer davon passt, bewerte lieber dort.',
    categoriesHint:
      'Häufige Kategorien zum Ankreuzen, alle weiteren über die Auswahl darunter. Mehrere sind möglich.',
    categoriesFrequent: 'Häufig genutzt',
    categoryAdd: 'Weitere Kategorie',
    categoryAddPlaceholder: 'Kategorie auswählen',
    categoryRemove: (name: string) => `${name} entfernen`,
    categoriesLoading: 'Kategorien werden geladen …',
    categoriesUnavailable: 'Die Kategorien lassen sich gerade nicht laden.',
    categoriesNone:
      'Es gibt noch keine Kategorien. Angelegt werden sie von Administratoren in der Verwaltung.',
    categoriesToAdmin: 'Kategorien verwalten',
    notesHint: 'Platz für alles, was du dir merken willst.',
    priceWatch: 'Preisbeobachtung',
    priceWatchHint:
      'Nur wegen des Preises erfasst: Der Katalog zeigt den Eintrag dann erst bei einer Suche oder über den Filter.',
    create: 'Produkt anlegen',
    createDish: 'Gericht anlegen',
    creating: 'Wird angelegt …',
    createdBy: (name: string, date: string) => `Angelegt von ${name} am ${date}`,
    createdByYou: (date: string) => `Angelegt von dir am ${date}`,
    createdAt: (date: string) => `Angelegt am ${date}`,
    updatedAt: (date: string) => `Zuletzt geändert am ${date}`,
    eanLabel: 'EAN',
    noEan: 'Ohne Barcode',
    dishBadge: 'Gericht',
    existsAlready: 'Zu dieser EAN gibt es schon ein Produkt.',
    toExisting: 'Zum vorhandenen Produkt',
    created: 'Das Produkt ist angelegt. Jetzt fehlt nur noch das Foto.',
    toCreated: 'Ohne Foto zum Produkt',
    deleteTitle: 'Produkt löschen',
    deleteWarning:
      'Das Produkt wandert mit allen Bewertungen und Fotos in den Papierkorb. Eine Administratorin oder ein Administrator kann es von dort zurückholen, bis der Papierkorb geleert wird.',
    deleteConfirm: 'In den Papierkorb',
    deleted: 'Das Produkt liegt im Papierkorb.',
    adminOnlyDelete: 'Produkte löschen dürfen nur Administratoren.',
    noBrand: 'Ohne Marke',
    noSource: 'Ohne Quelle',
    noCategory: 'Ohne Kategorie',
    notes: 'Notizen',
  },

  /* ---------------------------------------------------------------- photos */

  photo: {
    title: 'Fotos',
    take: 'Foto aufnehmen',
    choose: 'Bild auswählen',
    sourceHint: 'Aufnehmen öffnet die Kamera, Auswählen die Fotomediathek des Geräts.',
    /** The photo on the form for a product that does not exist yet. */
    newTitle: 'Foto',
    newHint:
      'Optional. Aufnehmen öffnet die Kamera, Auswählen die Fotomediathek – hochgeladen wird das Bild, sobald das Produkt angelegt ist.',
    preview: 'Vorschau',
    previewAlt: 'Vorschau des ausgewählten Bildes',
    upload: 'Hochladen',
    uploading: 'Wird hochgeladen …',
    preparing: 'Bild wird verkleinert …',
    progress: (percent: number) => `${percent} %`,
    uploaded: 'Das Foto wurde hochgeladen.',
    retry: 'Upload wiederholen',
    discard: 'Verwerfen',
    empty: 'Noch kein Foto.',
    setPrimary: 'Als Hauptbild',
    isPrimary: 'Hauptbild',
    moveUp: 'Nach vorn',
    moveDown: 'Nach hinten',
    moveUpFor: (index: number) => `Foto ${index} nach vorn schieben`,
    moveDownFor: (index: number) => `Foto ${index} nach hinten schieben`,
    orderHint: 'Das erste Foto ist das Hauptbild und steht auf den Kacheln im Katalog.',
    remove: 'Foto löschen',
    removed: 'Das Foto wurde gelöscht.',
    foreign: 'Fotos anderer Nutzer lassen sich nicht löschen.',
    alt: (index: number) => `Produktfoto ${index}`,
    editor: {
      open: 'Bearbeiten',
      openFor: (index: number) => `Produktfoto ${index} bearbeiten`,
      title: 'Foto bearbeiten',
      loading: 'Bild wird geladen …',
      cannotOpen: 'Dieses Bild lässt sich im Browser nicht bearbeiten.',
      cannotSave: 'Das bearbeitete Bild konnte nicht erstellt werden.',
      left: '90° links',
      right: '90° rechts',
      crop: 'Zuschneiden',
      cropHint: 'Ziehe im Bild ein Rechteck um den gewünschten Ausschnitt.',
      cropKeys:
        'Mit der Tastatur verschieben die Pfeiltasten den Ausschnitt, mit gedrückter Umschalttaste ändern sie seine Größe.',
      portrait: 'Portrait-Effekt',
      focus: 'Fokus setzen',
      focusHint: 'Tippe auf das Motiv, das scharf bleiben soll.',
      focusKeys: 'Mit der Tastatur verschieben die Pfeiltasten den Fokus.',
      focusSize: 'Größe des scharfen Bereichs',
      apply: 'Übernehmen',
      replace: 'Foto ersetzen',
      replaceHint: 'Beim Speichern wird das bisherige Foto in der Galerie ersetzt.',
      /** On a gallery photo whose edited picture waits in the offline queue. */
      queued: 'Änderung vorgemerkt',
      saving: 'Wird gespeichert …',
      reset: 'Zurücksetzen',
    },
  },

  /* ---------------------------------------------------------------- prices */

  price: {
    title: 'Preise',
    intro: 'Was hat es zuletzt gekostet, und wo?',
    empty: 'Noch kein Preis erfasst.',
    add: 'Preis erfassen',
    adding: 'Wird gespeichert …',
    amount: 'Preis',
    amountInvalid: 'Bitte einen Betrag wie 1,99 eingeben.',
    shop: 'Einkaufsort',
    shopHint: 'Wo gekauft? Vorhandene Orte stehen zur Auswahl.',
    shopList: 'Bereits verwendete Einkaufsorte',
    noShop: 'Ohne Ort',
    note: 'Notiz',
    noteHint: 'Zum Beispiel „500-g-Packung“ oder „nur mit Kundenkarte“.',
    special: 'Aktionspreis',
    lowestSpecial: 'Günstigster Aktionspreis',
    date: 'Einkaufsdatum',
    dateHint: 'Standard ist heute; ein Kassenbon von letzter Woche darf zurückdatiert werden.',
    dateInvalid: 'Bitte ein gültiges Datum bis einschließlich heute eingeben.',
    lowest: 'Günstigster erfasster Preis',
    latest: 'Zuletzt bezahlt',
    remove: 'Preis löschen',
    removeFor: (amount: string) => `Eintrag über ${amount} löschen`,
    recordedBy: (username: string) => `erfasst von ${username}`,
    unknownUser: 'Gelöschtes Konto',
    capped: 'Es werden die 50 jüngsten Einträge gezeigt.',
    /* Beim Anlegen: das aufklappbare Feld für den ersten Preis. */
    entryHint: 'Wird zusammen mit dem Produkt gespeichert.',

    /* Bei einem Gericht steht hier, was eine Portion kostet. */
    dishTitle: 'Kosten pro Portion',
    dishEmpty: 'Noch keine Kosten erfasst.',
    dishAdd: 'Kosten erfassen',
    dishAmount: 'Kosten pro Portion',
    dishDate: 'Stand vom',
    dishDateHint: 'Standard ist heute; Zutaten werden mit der Zeit teurer oder günstiger.',
    dishNoteHint: 'Zum Beispiel „für vier Portionen gerechnet“.',
    dishLowest: 'Günstigste Berechnung',
    dishLatest: 'Zuletzt berechnet',
    dishEntryHint: 'Wird zusammen mit dem Gericht gespeichert.',
  },

  /* --------------------------------------------------------------- ratings */

  rating: {
    own: 'Deine Bewertung',
    rate: 'Bewerten',
    rateProduct: (name: string) => `„${name}“ bewerten`,
    ownNone: 'Noch nicht bewertet',
    average: 'Durchschnitt',
    averageNone: 'Noch keine Bewertung',
    count: (count: number) => (count === 1 ? '1 Bewertung' : `${count} Bewertungen`),
    starsLabel: 'Sterne',
    starLabel: (stars: number) => (stars === 1 ? '1 Stern' : `${stars} Sterne`),
    starsOf: (stars: number) => `${stars} von ${RATING_MAX_STARS} Sternen`,
    comment: 'Kommentar',
    commentHint: 'Was war gut, was nicht?',
    save: 'Bewertung speichern',
    remove: 'Bewertung entfernen',
    removed: 'Deine Bewertung wurde entfernt.',
    zeroHint: 'Null Sterne sind ein Urteil – wer nicht bewerten will, lässt es leer.',

    /* Die Bewertungen der anderen im Haushalt, auf der Produktseite. */
    householdTitle: 'Bewertungen im Haushalt',
    householdEmpty: 'Dieses Produkt hat noch niemand bewertet.',
    householdOnlyYours: 'Bisher hast nur du bewertet.',
    householdYou: 'Du',
    householdUnknownUser: 'Gelöschtes Konto',
    householdRatedAt: (date: string) => `Bewertet am ${date}`,
  },

  /* ------------------------------------------------------------- catalogue */

  catalogue: {
    title: 'Katalog',
    capture: 'Artikel erfassen',
    search: 'Suchen',
    clearSearch: 'Suche leeren',
    searchPlaceholder: 'Suchen …',
    // Not "Scannen": that is the screen in the navigation, which creates a
    // product. This one only fills the search field, and a screen reader
    // announces both one after the other.
    scanSearch: 'Barcode suchen',
    filters: 'Filter',
    category: 'Kategorie',
    allCategories: 'Alle Kategorien',
    kind: 'Art',
    allKinds: 'Alle',
    kindProduct: 'Produkte',
    kindDish: 'Gerichte',
    minStars: 'Mindestens',
    anyStars: 'Egal',
    createdByMe: 'von mir erstellt',
    ratedByMe: 'von mir bewertet',
    hasPrice: 'Enthält Preis',
    priceWatch: 'Preisbeobachtungen',
    priceWatchSearch: 'nur bei Suche',
    priceWatchInclude: 'immer anzeigen',
    priceWatchOnly: 'nur diese',
    moreFilters: 'Zusätzliche Filter',
    activeFilters: 'Aktive Filter',
    removeFilter: (label: string) => `Filter „${label}“ entfernen`,
    atLeastStars: (stars: string) => `Ab ${stars} ${stars === '1' ? 'Stern' : 'Sternen'}`,
    onlyPriceWatch: 'Nur Preisbeobachtungen',
    includePriceWatch: 'Mit Preisbeobachtungen',
    // The count keeps a folded panel from hiding that the list is filtered.
    moreFiltersActive: (count: number) => `Zusätzliche Filter (${count})`,
    sort: 'Sortierung',
    order: 'Richtung',
    sortName: 'Name',
    sortCreated: 'Anlagedatum',
    sortUpdated: 'Zuletzt geändert',
    sortRating: 'Bewertung',
    orderAsc: 'aufsteigend',
    orderDesc: 'absteigend',
    resetFilters: 'Filter zurücksetzen',
    // "Einträge", not "Produkte": the catalogue holds dishes as well.
    total: (count: number) => (count === 1 ? '1 Eintrag' : `${count} Einträge`),
    empty:
      'Der Katalog ist noch leer. Über „Artikel erfassen“ legst du dein erstes Produkt oder Gericht an.',
    emptyFiltered: 'Zu dieser Suche gibt es nichts. Vielleicht mit weniger Filtern?',
    // A search for a valid EAN that found nothing: an EAN is unique, so this
    // means the product has not been entered yet - unless a filter hides it.
    eanUnknown: (ean: string) => `Die EAN ${ean} ist noch nicht erfasst.`,
    eanHidden: (ean: string) =>
      `Die EAN ${ean} ist erfasst, wird aber von den Filtern ausgeblendet.`,
    eanCreate: 'Neuen Artikel erfassen',
    eanOpen: 'Artikel öffnen',
    photoAlt: (name: string) => `Foto von ${name}`,
    noPhoto: 'Kein Foto',
  },

  /* ---------------------------------------------------------- own ratings */

  myRatings: {
    title: 'Meine Bewertungen',
    sortRated: 'Bewertungsdatum',
    sortStars: 'Sterne',
    sortName: 'Name',
    empty: 'Du hast noch nichts bewertet.',
    ratedAt: (date: string) => `Bewertet am ${date}`,
  },

  /* -------------------------------------------------------------- settings */

  settings: {
    title: 'Einstellungen',
    account: 'Konto',
    role: 'Rolle',
    roleAdmin: 'Administrator',
    roleUser: 'Nutzer',
    memberSince: (date: string) => `Dabei seit ${date}`,
    /* Top right of the screen: the app on this device, and the server if it differs. */
    version: (version: string) => `Version ${version}`,
    /** Link to the published source; the program is under the GNU AGPL 3.0 or later. */
    source: 'Quellcode (AGPL-3.0)',
    serverVersion: (version: string) => `Server ${version}`,
    serverVersionNewer: (version: string) => `Server ${version} – Aktualisierung ausstehend`,

    displayNameTitle: 'Anzeigename',
    displayNameIntro:
      'Unter diesem Namen sehen dich die anderen im Haushalt bei Bewertungen und Preisen. ' +
      'Ohne Anzeigename steht dort dein Benutzername.',
    displayNameLabel: 'Anzeigename',
    displayNameHint: '2 bis 40 Zeichen, Leerzeichen und Umlaute erlaubt. Leer lassen entfernt ihn.',
    displayNameSubmit: 'Anzeigename speichern',
    displayNameSaved: (name: string | null) =>
      name === null
        ? 'Der Anzeigename wurde entfernt. Du erscheinst wieder als dein Benutzername.'
        : `Du erscheinst jetzt als ${name}.`,
    displayNameNone: 'Nicht gesetzt',

    appearanceTitle: 'Darstellung',
    appearanceIntro:
      'Gilt für dein Konto und damit auf jedem Gerät, auf dem du angemeldet bist. ' +
      'An den Funktionen ändert sich nichts.',
    layout: 'Layout',
    layouts: {
      classic: {
        name: 'Klassisch',
        hint: 'Produktkarten mit Foto, Sternen und Link zum Bewerten.',
      },
      compact: { name: 'Kompakt', hint: 'Dichte Liste, mehr Einträge auf einem Bildschirm.' },
      gallery: { name: 'Galerie', hint: 'Kacheln mit großen Fotos, schwebende Navigation.' },
    },
    scheme: 'Modus',
    schemes: {
      system: 'System',
      light: 'Hell',
      dark: 'Dunkel',
    },
    palette: 'Farbpalette',
    palettes: {
      blue: 'Blau',
      forest: 'Wald',
      berry: 'Beere',
      graphite: 'Graphit',
    },

    passwordTitle: 'Passwort ändern',
    passwordIntro: 'Nach der Änderung werden alle anderen Sitzungen abgemeldet.',
    passwordSubmit: 'Passwort ändern',
    passwordChanged: (revoked: number) =>
      revoked === 0
        ? 'Das Passwort wurde geändert.'
        : revoked === 1
          ? 'Das Passwort wurde geändert. Eine weitere Sitzung wurde abgemeldet.'
          : `Das Passwort wurde geändert. ${revoked} weitere Sitzungen wurden abgemeldet.`,
    passwordWrong: 'Das aktuelle Passwort stimmt nicht.',

    sessionsTitle: 'Angemeldete Geräte',
    sessionsIntro: 'Hier siehst du, wo dein Konto gerade angemeldet ist.',
    sessionCurrent: 'Dieses Gerät',
    sessionLastSeen: (date: string) => `Zuletzt aktiv ${date}`,
    sessionExpires: (date: string) => `Läuft ab am ${date}`,
    sessionRevoke: 'Gerät abmelden',
    /** Names the device, so a list of them does not read as five identical buttons. */
    sessionRevokeFor: (device: string) => `${device} abmelden`,
    sessionsEmpty: 'Keine weiteren Sitzungen.',
    unknownDevice: 'Unbekanntes Gerät',

    logoutTitle: 'Abmelden',
    logoutIntro: 'Meldet dieses Gerät ab. Andere Sitzungen bleiben bestehen.',

    adminTitle: 'Verwaltung',
    adminIntro: 'Kategorien, Einladungen, Nutzer und Papierkorb verwalten.',
    toAdmin: 'Zur Verwaltung',
  },

  /* --------------------------------------------------------------- admin */

  push: {
    title: 'Benachrichtigungen',
    adminSummary: 'Push-Mitteilungen für diese Instanz freigeben',
    adminIntro: 'Nach der Freigabe kann jedes Konto Mitteilungen pro Gerät aktivieren.',
    adminNotConfigured: 'Web Push ist in der Serverkonfiguration noch deaktiviert.',
    adminEnable: 'Web Push freigeben',
    adminDisable: 'Web Push sperren',
    disabled: 'Web Push ist für diese Instanz gesperrt.',
    enabledOnDevice: 'Mitteilungen sind auf diesem Gerät aktiviert.',
    disabledOnDevice: 'Mitteilungen sind auf diesem Gerät deaktiviert.',
    unsupported:
      'Hier sind Push-Mitteilungen nicht verfügbar. Öffne product-rating auf dem iPhone oder iPad als Web-App über den Home-Bildschirm.',
    workerUnavailable:
      'Die Web-App ist noch nicht für Mitteilungen bereit. Versuche es erneut oder lade die Seite neu.',
    subscriptionChanged: 'Das Push-Abo hat sich inzwischen geändert. Prüfe den aktuellen Status.',
    loadingWorker: 'Die Web-App wird für Benachrichtigungen vorbereitet.',
    permissionDenied: 'Erlaube Mitteilungen für product-rating in den Systemeinstellungen.',
    replaceSubscription:
      'Die Push-Schlüssel haben sich geändert. Deaktiviere das Abo und aktiviere es erneut.',
    activate: 'Mitteilungen aktivieren',
    deactivate: 'Mitteilungen deaktivieren',
    removeLocal: 'Lokales Abo entfernen',
    subscriptionInUse:
      'Das Abo gehört zu einer anderen Sitzung. Entferne das lokale Abo und aktiviere Mitteilungen erneut.',
    sendTest: 'Testmitteilung senden',
    testAccepted: 'Der Push-Dienst hat die Testmitteilung angenommen.',
    expired: 'Das Push-Abo ist abgelaufen. Aktiviere Mitteilungen erneut.',
    deliveryError: 'Die Testmitteilung konnte nicht an den Push-Dienst übergeben werden.',
  },

  admin: {
    title: 'Verwaltung',
    intro: 'Was nur Administratoren dürfen. Alles hier gilt für den ganzen Haushalt.',
    back: 'Zur Verwaltung',
    /** One line per entry of the overview, under its title. */
    categoriesSummary: 'Die Liste, aus der Produkte ihre Kategorien wählen.',
    invitesSummary: 'Codes für neue Konten erzeugen und weitergeben.',
    usersSummary: 'Rollen, Sperren und Passwörter der Konten.',
    trashSummary: 'Gelöschte Produkte zurückholen oder endgültig entfernen.',

    categoriesTitle: 'Kategorien',
    categoriesIntro:
      'Beim Anlegen und Bearbeiten eines Produkts wird aus dieser Liste gewählt, mehrere je Produkt sind möglich. Häufig genutzte stehen dort immer zum Ankreuzen, alle anderen in einer Auswahlliste.',
    categoryName: 'Name',
    categoryNew: 'Neue Kategorie',
    categoryFrequent: 'Häufig genutzt',
    categoryFrequentFor: (name: string) => `${name} häufig genutzt`,
    categoryCreate: 'Kategorie anlegen',
    categoryCreating: 'Wird angelegt …',
    categoriesEmpty: 'Es gibt noch keine Kategorien.',
    categoryProducts: (count: number) => (count === 1 ? '1 Produkt' : `${count} Produkte`),
    categoryRename: 'Umbenennen',
    categoryRenameFor: (name: string) => `${name} umbenennen`,
    categoryRenameSubmit: 'Namen speichern',
    categoryDelete: 'Löschen',
    categoryDeleteFor: (name: string) => `${name} löschen`,
    categoryDeleteConfirm: (count: number) =>
      count === 0
        ? 'Wirklich löschen?'
        : `Von ${count === 1 ? '1 Produkt' : `${count} Produkten`} entfernen und löschen?`,
    categoryDeleted: (name: string, count: number) =>
      count === 0
        ? `„${name}“ ist gelöscht.`
        : `„${name}“ ist gelöscht und von ${count === 1 ? '1 Produkt' : `${count} Produkten`} entfernt.`,

    usersTitle: 'Nutzer',
    usersEmpty: 'Es gibt noch keine weiteren Nutzer.',
    userDisabled: 'Deaktiviert',
    userDisable: 'Deaktivieren',
    userEnable: 'Aktivieren',
    userMakeAdmin: 'Zum Administrator machen',
    userMakeUser: 'Zum Nutzer machen',
    userSelf: 'Du',
    userResetPassword: 'Passwort zurücksetzen',
    userResetSubmit: 'Neues Passwort setzen',
    userResetDone: 'Das Passwort wurde gesetzt und alle Sitzungen des Kontos beendet.',

    invitesTitle: 'Einladungen',
    invitesIntro: 'Ein Code gilt für genau eine Registrierung.',
    inviteCreate: 'Einladung erzeugen',
    inviteCreating: 'Wird erzeugt …',
    inviteNote: 'Notiz',
    inviteNoteHint: 'Für wen ist der Code? Nur für dich sichtbar.',
    inviteCopyLink: 'Link kopieren',
    inviteRevoke: 'Zurückziehen',
    invitesEmpty: 'Es gibt gerade keine Einladungen.',
    inviteExpires: (date: string) => `Gültig bis ${date}`,
    inviteUsedBy: (username: string) => `Eingelöst von ${username}`,
    inviteStatusOpen: 'Offen',
    inviteStatusUsed: 'Eingelöst',
    inviteStatusExpired: 'Abgelaufen',

    userNeedsPassword: 'Passwort fehlt',
    userResetLink: 'Passwort-Link erzeugen',
    userResetLinkPending: 'Wird erzeugt …',
    userResetLinkHint:
      'Der Link wird nur einmal angezeigt – gespeichert wird nur seine Prüfsumme. Diese App verschickt keine E-Mails, gib ihn also selbst weiter.',
    userResetLinkFor: (username: string) => `Passwort-Link für ${username}`,
    userResetLinkExpires: (date: string) => `Gültig bis ${date}`,
    userResetLinkCopy: 'Link kopieren',
    userLock: 'Passwort entziehen',
    userLockHint:
      'Das Konto lässt sich danach nur noch über einen Passwort-Link betreten. Alle Sitzungen werden beendet.',
    userLockConfirm: 'Wirklich entziehen?',

    trashTitle: 'Papierkorb',
    trashIntro:
      'Gelöschte Produkte liegen hier, bis sie zurückgeholt oder endgültig entfernt werden.',
    trashEmpty: 'Der Papierkorb ist leer.',
    trashDeletedAt: (date: string) => `Gelöscht am ${date}`,
    trashDeletedBy: (username: string) => `von ${username}`,
    trashContents: (ratings: number, photos: number) =>
      `${ratings === 1 ? '1 Bewertung' : `${ratings} Bewertungen`}, ` +
      `${photos === 1 ? '1 Foto' : `${photos} Fotos`}`,
    trashRestore: 'Zurückholen',
    trashPurge: 'Endgültig löschen',
    trashPurgeConfirm: 'Wirklich endgültig löschen?',
  },
} as const;

/**
 * Turns the machine readable part of an error response into a sentence.
 *
 * The server answers in English and writes for a log, not for a phone screen —
 * so nothing it says is shown as is. What is used is the status, the error code
 * and the `details` it carries: `field` says which input was at fault, and a few
 * errors add the number the user actually needs (the minimum password length,
 * the seconds until the next try).
 */
export function apiErrorText(
  status: number,
  code: string,
  details?: Record<string, unknown>,
): string {
  const field = typeof details?.field === 'string' ? details.field : undefined;

  if (code === 'network_error') return strings.errors.network;
  if (code === 'push_subscription_in_use') return strings.push.subscriptionInUse;
  if (code === 'push_subscription_changed') return strings.push.subscriptionChanged;
  if (code === 'push_subscription_expired') return strings.push.expired;
  if (code === 'push_delivery_failed') return strings.push.deliveryError;

  if (status === 400) {
    if (field === 'password' && typeof details?.minimum === 'number') {
      return strings.errors.passwordTooShort(details.minimum);
    }
    if (field === 'invite') return strings.errors.inviteInvalid;
    if (field === 'token') return strings.errors.resetLinkInvalid;
    if (field === 'ean') return strings.validation.ean;
    if (field === 'categoryIds') return strings.errors.categoryUnknown;
    if (field === 'purchasedAt') return strings.price.dateInvalid;
    if (field === 'photo') {
      // Three ways an upload is refused, and each one has a different remedy:
      // take a smaller picture, use another format, or pick a file that really
      // is an image.
      if (typeof details?.maxFileSizeMb === 'number') {
        return strings.errors.tooLargeMb(details.maxFileSizeMb);
      }
      if (typeof details?.detected === 'string') return strings.errors.unsupportedImage;
      return strings.errors.photoUnreadable;
    }
    return strings.errors.invalidRequest;
  }

  if (status === 401) {
    // The one specific 401 the login route produces: an account that has no
    // password any more says so, because "wrong password" would be a dead end.
    if (details?.reason === 'password_reset_required') return strings.errors.passwordResetRequired;
    return strings.errors.unauthorized;
  }
  if (status === 403 && code === 'origin_rejected') {
    return details?.reason === 'no_origin'
      ? strings.errors.missingOrigin
      : strings.errors.originRejected;
  }
  if (status === 403) return strings.errors.forbidden;
  if (status === 404) return strings.errors.notFound;

  if (status === 409) {
    if (field === 'username') return strings.errors.usernameTaken;
    if (field === 'ean') return strings.errors.eanTaken;
    if (field === 'name') return strings.errors.categoryNameTaken;
    return strings.errors.conflict;
  }

  if (status === 413) return strings.errors.tooLarge;

  if (status === 429) {
    const seconds =
      typeof details?.retryAfterSeconds === 'number' ? Math.ceil(details.retryAfterSeconds) : 60;
    return strings.errors.rateLimited(seconds);
  }

  if (status >= 500) return strings.errors.server;

  return strings.errors.unknown;
}
