# Web Push für product-rating

- Web Push bleibt im Server standardmäßig deaktiviert. Für aktiviertes Web Push liest der Server einen VAPID-Schlüssel aus einer geschützten Datei. Der Versand geht per HTTPS an die unterstützten Push-Dienste.
- Ein Administrator schaltet Benachrichtigungen für die Instanz in der Verwaltung frei. Angemeldete Nutzer aktivieren sie anschließend in ihren Einstellungen je Web-App-Installation.
- Die API speichert die Abonnements in SQLite. Sie ordnet jedes Abo der angemeldeten Sitzung zu und entfernt es beim Abmelden oder Widerrufen der Sitzung. Die Push-Endpunkte werden vor dem Versand auf bekannte Anbieter eingeschränkt.
- Der bestehende Service Worker zeigt die Mitteilung an und öffnet beim Antippen product-rating. Offline-Start, manuelle Update-Freigabe und Installationen unter einem URL-Unterpfad werden bei der Umsetzung geprüft.
- Eine Testmitteilung in den persönlichen Einstellungen prüft den Versand an das eigene Gerät. Fachliche Auslöser werden nach Bedarf ergänzt.
- Die Betriebsanleitung beschreibt die Einrichtung für Docker und Debian. Automatisierte Tests prüfen Freischaltung, Rechte und Abo-Verwaltung. Der Zustelltest mit geschlossener PWA erfolgt auf dem iPhone.
