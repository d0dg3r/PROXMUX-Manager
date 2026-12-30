# Datenschutzerklärung für PROXMUX Manager

Stand: 30.12.2026

PROXMUX Manager überwacht und bedient Proxmox-VE-Cluster im Browser. Das Produkt läuft als Chrome-Extension und als Add-on für Firefox Desktop. Diese Erklärung beschreibt, welche Daten die Extension speichert und welche Server sie kontaktiert. Der Entwickler erhält keine Clusterdaten, Tokens oder Settings.

## 1. Lokale Daten
PROXMUX Manager speichert Cluster-URLs, API-Tokens, Darstellung, SSH-Export, Favoriten und Script-Store-Caches im Browserprofil über `chrome.storage.local`. Tokens und Settings bleiben auf dem lokalen Rechner. Sie gehen nicht an einen PROXMUX-Server. Der laufende Token-Speicher ist der lokale Browser-Speicher, kein verschlüsselter Tresor. Eine Settings-Backup-Datei ist mit dem beim Export gewählten Passwort verschlüsselt. Settings-Backup und SSH-Export bleiben auf dem lokalen Rechner. Sie sind keine Übertragung an den Entwickler.

Chrome und Firefox teilen keinen Speicher. Settings-Backup ist der Weg, ein Setup von einem Browser in den anderen zu nehmen. Eine importierte Chrome-Fenster-Id gilt nicht als Firefox-Fenster. Script-Cache-Inhalt, die Floating-Window-Id und SSH-Schlüsseldateien wandern nicht mit.

## 2. Proxmox-Hosts
API-Anfragen gehen nur an die vom Nutzer konfigurierten Proxmox-Hosts. Diese Anfragen senden den API-Token und erhalten Cluster-Antworten. Konsolen- und Shell-Tabs öffnen dieselben Hosts. Die Session-Prüfung liest das Proxmox-Anmelde-Cookie und bestätigt die Session für den konfigurierten Host.

## 3. Anfragen an Dritte
Die Extension kontaktiert diese Server:
- `api.github.com` und `raw.githubusercontent.com` für die Script-Store-Liste und den Installationsbefehl aus dem Baum von community-scripts/ProxmoxVE.
- `community-scripts.org`, wenn ein Script geöffnet wird, um die Detailbühne zu füllen.
- `fonts.googleapis.com` und `fonts.gstatic.com` für die Schrift Outfit in Side Panel, Firefox-Sidebar und Floating Window.

Es wird kein Katalog über eine community-scripts.org-API geladen. Startzugänge einer geöffneten Script-Seite bleiben verdeckt, bis sie aufgedeckt werden, und erscheinen nicht auf der Listenzeile.

## 4. Berechtigungen
Beide Pakete nutzen:
- `storage`: lokale Settings, Tokens und Caches.
- `tabs` und `scripting`: Konsolen-Tabs und Assisted Install, das den Befehl in die Node-Shell einfügt.
- `downloads` und `downloads.open`: SPICE-Dateien `.vv`. Firefox speichert die Datei und öffnet sie erst nach dem Klick auf Öffnen.
- `cookies`: Proxmox-Session-Prüfung für Konsolen.
- `host_permissions` (`https://*/*`): konfigurierte Proxmox-Hosts und die genannten Script-Store-Quellen.

Chrome nutzt zusätzlich `sidePanel` für das Side Panel und `system.display` für die Lage des Floating Window auf einem sichtbaren Bildschirm.

Firefox nutzt die Firefox-Sidebar auf derselben Oberflächenseite. Das Firefox-Paket nennt als erforderliche Datenerhebung Authentifizierungsdaten und Website-Inhalt. Es erklärt nicht, dass keine Daten erhoben werden.

## 5. Änderungen
Änderungen an dieser Erklärung stehen in diesem Dokument.

## 6. Kontakt
Fragen gehen über das GitHub-Repository: https://github.com/d0dg3r/PROXMUX-Manager
