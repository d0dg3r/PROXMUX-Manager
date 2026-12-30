# PROXMUX Manager - Firefox-Listing

Dieses Dokument hält den Firefox-Listing-Text für PROXMUX Manager. Es ist ein eigenes Firefox-Listing, nicht das Chrome-Web-Store-Listing. Upload und Review bleiben ausserhalb dieses Schritts.

## 1. Listing-Metadaten

- **Produktname**: PROXMUX Manager
- **Kurzbeschreibung**: Proxmox-VE-Cluster in Firefox: Firefox-Sidebar, Floating Window und Script Store.
- **Beschreibung**: `store/AMO_DESCRIPTION_DE.txt`
- **Kategorie**: web-development
- **Lizenz**: MIT
- **Support**: https://github.com/d0dg3r/PROXMUX-Manager
- **Datenschutz**: `PRIVACY_DE.md`, Englisch `PRIVACY.md`
- **Einzwecksatz**: Überwachen und Bedienen von Proxmox-VE-Clustern im Browser.
- **Icon**: `store/proxmux_icon_128.png`, quadratisch, 128×128, aus dem Produktlogo.
- **Experimentell**: nein
- **Zahlung**: nein
- **Android**: nicht angeboten

Die Kurzbeschreibung nennt Firefox-Sidebar, Floating Window und Script Store. Die Live-Länge von AMO wird beim Upload geprüft. Dieser Text lädt nichts hoch.

## 2. Listing-Text

Deutsche Quelle: [`AMO_DESCRIPTION_DE.txt`](AMO_DESCRIPTION_DE.txt)

Englische Quelle: [`AMO_DESCRIPTION_EN.txt`](AMO_DESCRIPTION_EN.txt)

Der deutsche Text folgt der Schweizer Schreibweise.

Das Listing beschreibt:
- Firefox Desktop ab 140.0
- Firefox-Sidebar als Standardfläche
- Floating Window
- Zeilenkonsole mit CPU, RAM und Disk
- Script Store mit Assisted Install ohne stilles Ausführen
- Settings-Backup als Weg, ein Chrome-Setup nach Firefox zu nehmen
- Übertragungen an den konfigurierten Proxmox-Host, GitHub und community-scripts.org (die UI-Schrift Inter ist lokal im Paket enthalten)

Das Listing behauptet keine verschlüsselten Live-Tokens und nicht, dass die Extension keine Dritt-Server kontaktiert.

## 3. Berechtigungen neben dem Listing

- `storage`, `tabs`, `scripting`, `downloads`, `downloads.open`, `cookies`
- Host-Zugriff `https://*/*`
- Erforderliche Datenerhebung: Authentifizierungsdaten und Website-Inhalt

## 4. Screenshots

Fünf Bilder der echten Firefox-Oberfläche, Englisch, Light und Dark nebeneinander, Zugänge verdeckt:

- `store/firefox_screenshot_01_zeilenkonsole_1280x800.png`
- `store/firefox_screenshot_02_guest_backup_jobs_1280x800.png`
- `store/firefox_screenshot_03_script_store_1280x800.png`
- `store/firefox_screenshot_04_onboarding_1280x800.png`
- `store/firefox_screenshot_05_floating_window_1280x800.png`

Mindestens das Bild der Zeilenkonsole zeigt die Firefox-Sidebar. Chrome-Screenshots werden nicht übernommen. Nimmt AMO 1280×800 an, gilt dieses Mass.

## 5. Hinweise für Reviewer

- Dasselbe Produkt wie die Chrome-Extension. Firefox-Paket: `npm run build`, dann `dist/firefox`.
- Gecko-Id: `proxmux-manager@proxmux.devops-geek`
- Mindestversion Firefox Desktop: 140.0
- Kein Remote-Ausführen. Assisted Install fügt den Befehl ein und sendet kein Enter.
- Für Clusterdaten braucht es einen Proxmox-Host und einen API-Token. Konsolen brauchen zusätzlich eine Browser-Anmeldung an diesem Host.
