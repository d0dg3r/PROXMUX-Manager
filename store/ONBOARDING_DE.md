# PROXMUX Manager – Store-Onboarding-Leitfaden (Deutsch)

> Deutsche Fassung von [`store/ONBOARDING.md`](ONBOARDING.md). Die englische Datei bleibt die Quelle für die Store-Einreichung. Deutsch folgt Schweizer Schreibweise.

Der Listing-Text beschreibt die überarbeitete Extension. Der Store-Upload bleibt ausserhalb dieser Umsetzung, bis die überarbeitete Oberfläche steht. Das Issue Store Listing bleibt offen, bis der Store-Text wirklich angepasst ist.

## 1. Store-Metadaten

- **Produktname**: PROXMUX Manager
- **Kurzname**: PROXMUX
- **Detaillierte Beschreibung**: [`store/CWS_DESCRIPTION_DE.txt`](CWS_DESCRIPTION_DE.txt)
- **Kurzbeschreibung**: Proxmox-VE-Cluster im Browser: Side Panel, Floating Window und Script Store.
- **Kategorie**: Entwicklertools
- **Zusätzliche Kategorie**: Produktivität
- **Verifizierte Website**: https://github.com/d0dg3r/PROXMUX-Manager
- **Single-Purpose-Statement**: Überwachung und Bedienung von Proxmox-VE-Clustern im Browser.

Die Kurzbeschreibung hat höchstens 132 Zeichen und nennt Side Panel, Floating Window und Script Store. Es gibt keine zweite deutsche Bildserie.

## 2. Store-Beschreibung

Der fertige deutsche Text steht in [`store/CWS_DESCRIPTION_DE.txt`](CWS_DESCRIPTION_DE.txt).

Das Listing beschreibt:
- Side Panel als Standardfläche
- Floating Window
- Zeilenkonsole mit CPU, RAM und Disk
- Script Store mit Assisted Install ohne stilles Ausführen
- Backup-Jobs zum Ansehen und einen bestätigten manuellen Backup
- Settings, Onboarding, SSH-Export und Settings-Backup

community-scripts.org ist die Seite des geöffneten Scripts, nicht die Katalogquelle. Das Listing behauptet keine verschlüsselten Live-Tokens, keinen selbstsignierten Spezialhinweis und keine Abwesenheit von Dritt-Servern.

## 3. Datenschutz- und Berechtigungsbegründungen

Siehe auch [`PRIVACY.md`](../PRIVACY.md).

1. **`storage`**: Speichert Cluster-URLs, API-Tokens und Settings lokal in `chrome.storage.local`. Live-Tokens sind durch die Extension nicht verschlüsselt.
2. **`sidePanel`**: Öffnet das Side Panel, die Standardfläche.
3. **`tabs`**: Öffnet Proxmox-Konsolen, Shells und die Seite des geöffneten Scripts.
4. **`scripting`**: Fügt den Befehl von Assisted Install ohne Enter in die Node-Shell ein.
5. **`downloads` & `downloads.open`**: Schreibt und öffnet SPICE-Dateien `.vv`.
6. **`cookies`**: Prüft das Proxmox-Login-Cookie, bevor eine Konsole öffnet.
7. **`system.display`**: Setzt ein gemerktes Floating Window auf einen sichtbaren Bildschirm.
8. **Host-Permissions (`https://*/*`)**: Erreicht die konfigurierten Proxmox-Hosts, GitHub für Liste und Installationsbefehl sowie community-scripts.org für die geöffnete Script-Seite. Die UI-Schrift (Inter) ist lokal im Paket enthalten.

### Nutzerdaten

- **Datenerhebung**: Der Entwickler erhebt keine personenbezogenen Daten.
- **Datennutzung**: API-Tokens authentifizieren nur gegenüber den Proxmox-Hosts des Nutzers.
- **Datenspeicherung**: Tokens und Settings bleiben im lokalen Browser-Speicher. Eine Settings-Backup-Datei ist mit dem beim Export gewählten Passwort verschlüsselt.
- **Dritte**: GitHub und community-scripts.org werden wie in der Datenschutzerklärung genannt. Externe Font-Server werden nicht kontaktiert.

## 4. Anweisungen für Reviewer

1. Extension installieren.
2. Toolbar-Klick: das Side Panel öffnet standardmässig. Wenn das Side Panel nicht öffnen kann, öffnet stattdessen das Floating Window.
3. Floating Window öffnen: eigenes Arbeitsfenster, nicht dauerhaft im Vordergrund.
4. Ohne gespeicherten Cluster zeigt das Onboarding Configure, Token-Hilfe und Settings-Backup-Import.
5. URL, User, Token-ID und Secret speichern. Das erste Save legt den Cluster erst nach erfolgreicher Verbindung ab.
6. Die Zeilenkonsole zeigt Name, Typ, CPU, RAM und Disk.
7. Einen Gast aufklappen und die Backup-Jobs zum Ansehen prüfen.
8. Im Script Store ein Script öffnen. Assisted Install kopiert den Befehl und führt ihn nicht aus.
9. Settings über das Zahnrad öffnen. Save, Test Connection und Reset bleiben auf jedem Tab.

## 5. Visuelle Assets

- `store/screenshot_01_zeilenkonsole_1280x800.png`
- `store/screenshot_02_guest_backup_jobs_1280x800.png`
- `store/screenshot_03_script_store_1280x800.png`
- `store/screenshot_04_onboarding_1280x800.png`
- `store/screenshot_05_floating_window_1280x800.png`

Startzugänge bleiben verdeckt. Settings und Settings-Backup gehören nicht in die Store-Bilder.
