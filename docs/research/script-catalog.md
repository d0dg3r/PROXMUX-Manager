# Community-Scripts-Katalog: Metadaten für einen Script Store

Stand der Erhebung: 29.12.2026, ca. 19:40 Uhr Europe/Zurich.  
Frage: Welche Metadaten, Kategorien, Medien und Grenzen liefert der Community-Scripts- bzw. ProxmoxVE-Katalog, auf denen ein Script Store aufbauen kann?  
Umfang: nur Recherche. Kein Store, keine Produktänderung.

Die Quellen sind am Ende nummeriert. Jede Aussage verweist auf die Quelle, die den Sachverhalt besitzt.

## Kurzantwort

Ein Store kann sichere Installationspfade und eine vollständige Dateiliste aus dem öffentlichen GitHub-Baum von `community-scripts/ProxmoxVE` beziehen. [S1] [S8] Reiche Katalogfelder — Anzeigename, Beschreibung, Kategorie, Logo, Tags der Website, Screenshots, Ressourcen, Website-URL, Version, Pin und Update-Hinweise — liegen nach der Freigabe nicht in diesem Repository. Das README sagt ausdrücklich, dass Name, Beschreibung, Logo und Tags auf der Website gepflegt werden. [S1]

Die Website `community-scripts.org` ist first-party: das ProxmoxVE-README verweist für fertige Befehle und Script-Seiten dorthin. [S1] [S12] Sie zeigt die reichen Felder, veröffentlicht aber keinen Bulk-Katalog als JSON. Dokumentierte Maschinen-Endpunkte sind der Statusabruf pro Slug, zwei RSS-Feeds und Telemetrie. [S20] [S21] [S22] `robots.txt` untersagt `/api/`. [S14]

PROXMUX baut den Katalog heute allein aus dem GitHub-Baum, erfindet Name und Beschreibung aus dem Dateinamen und scrapt die Script-Seite nur für den Guide. [S2] [S4] Ein Store, der echte Namen, Kategorien, Icons, Screenshots, Ressourcen oder Update-Notizen zeigen soll, braucht entweder eine freigegebene Katalog-API, Scraping der Website oder erfundene Daten. Die ersten beiden Wege sind mit dem heutigen öffentlichen Angebot nicht als stabiler, vollständiger Katalogvertrag belegt.

## 1. Wo der Katalog wirklich liegt

### 1.1 ProxmoxVE-Repository

Das Repository `community-scripts/ProxmoxVE` enthält die freigegebenen Anwendungsskripte. [S1] Der rekursive Git-Baum vom 29.12.2026 war nicht abgeschnitten (`truncated: false`), SHA `dab55164a4ba19377567328051b5de35cc7e0600`, 1746 Einträge. [S8] [S32]

Beobachtete `.sh`-Mengen in diesem Baum: [S8]

| Pfad | Anzahl `.sh` |
| --- | ---: |
| `ct/` | 753 |
| `install/` | 739 |
| `vm/` | 24 |
| `tools/addon/` | 37 |
| `tools/pve/` | 36 |
| `tools/copy-data/` | 9 |
| `turnkey/` | 1 |

`install/` ist die Gast-Hälfte eines Container-Skripts, nicht der Befehl, den der Benutzer auf dem Host einfügt. [S17] [S1] Im Baum gibt es kein `json/`-Verzeichnis und keine Katalog-JSON. Die einzigen `.json`-Blobs sind GitHub-/Editor-Konfiguration. [S8] Medien im Repository beschränken sich auf Projektlogos unter `.github/assets/` und `misc/images/`. [S8]

Das README nennt die Ordner `ct/`, `install/`, `vm/`, `tools/pve/` und `turnkey/`. [S1] `tools/addon/` und `tools/copy-data/` sind im README-Layout nicht aufgeführt, existieren aber im Baum und in der Tools-Dokumentation. [S1] [S8] [S18] Die Tools-Dokumentation nennt 35 Skripte unter `tools/pve/`; der Baum vom selben Tag enthält 36. [S18] [S8] Für einen Store gilt der Baum, nicht die gerundete Doku-Zahl.

Lizenz des Repositories: MIT. [S1] [S7]

### 1.2 DevScripts-JSON, nur während der Entwicklung

Neue Skripte entstehen in `community-scripts/DevScripts`, inklusive `json/<slug>.json`. [S5] [S16] Die JSON-Vorlage dokumentiert, dass diese Datei nur in DevScripts existiert. Ein Workflow kopiert sie in die Website-Datenbank. Nach der Promotion nach ProxmoxVE wird der Datensatz als freigegeben markiert und die JSON-Datei aus DevScripts gelöscht. Danach ändert man Metadaten in der Datenbank, über «Report Issue» oder als Organisationsmitglied mit `/pocketbase`. [S16]

Am 29.12.2026 lagen unter DevScripts `json/` 90 Slug-Dateien plus `metadata.json`, `versions.json` und ein Ordner `bak`. [S6] Das ist der Entwicklungskatalog, nicht der freigegebene Store-Katalog. Die von der Vorlage als Beispiel genannte Datei `json/temporal.json` war unter `main` nicht abrufbar (HTTP 404). [S16] [S33] Ein vorhandenes Beispiel ist `json/4gaboards.json`. [S10]

`json/versions.json` in DevScripts ist eine Liste von Upstream-`owner/repo`, Version und Datum. Die jüngsten Einträge der abgerufenen Datei datieren auf Juli 2025. Das ist kein aktueller Versionskatalog für freigegebene Skripte. [S11]

`CONTRIBUTING.md` in ProxmoxVE wiederholt: Website-Metadaten (Name, Beschreibung, Logo, Tags) werden über die Website geändert, nicht über Repository-Dateien. [S34]

### 1.3 Website und Datenbank

Die Startseite von `community-scripts.org` nannte am Erhebungstag «885 scripts». [S12] Die Sitemap enthielt 900 Script-Detailseiten und 28 Kategorie-URLs. [S13] Diese Zahlen messen verschiedene Mengen: die Startseite eine angezeigte Gesamtzahl, die Sitemap öffentliche Seiten inklusive Entwicklungsskripten.

Beispiel: `https://community-scripts.org/scripts/argilla` antwortete mit HTTP 200 und zeigte einen Entwicklungs-/Test-Hinweis; im ProxmoxVE-Baum gab es kein `argilla.sh`. [S8] [S13] [S35]

Die öffentliche PocketBase unter `https://db.community-scripts.org` antwortete auf `/api/health` mit HTTP 200. Unauthentifiziert lieferte die Collection `script_scripts` eine leere Liste (`totalItems: 0`). `/api/collections` antwortete mit HTTP 401. [S29] Ein Store kann diesen Host nicht als offenen Katalog lesen, ohne eine nicht öffentliche Autorisierung zu verwenden. Diese Recherche hat keine Anmeldung versucht.

Die Screenshots auf der Immich-Seite werden von `db.community-scripts.org/api/files/...` geladen. [S23] Das belegt den Ablageort der Dateien, nicht einen öffentlichen Listen-Endpunkt.

### 1.4 Was nicht Katalog ist

Das Repository `community-scripts/services` betreibt Telemetrie und einen Discord-Bot. Die dokumentierten JSON-Endpunkte zählen Installationsläufe, Fehler und Skriptnamen-Statistik. Sie sind kein Metadatenkatalog für Name, Kategorie, Logo oder Installationsbefehl. [S31] Die Telemetrie-Typen dort sind `lxc`, `vm`, `turnkey`, `pve`, `addon`, `tool`. [S31]

Das alte Ziel `https://community-scripts.github.io/ProxmoxVE/api/categories` leitete auf `https://community-scripts.org/api/categories` um und endete mit HTTP 404. [S36]

## 2. Verfügbare Felder

Die Tabelle sagt, wo ein Feld first-party vorkommt. «GitHub-Baum» meint nur Pfad und Dateiname aus `git/trees`. «Skriptkopf» meint die `APP`- und `var_*`-Zeilen einer einzelnen `.sh`-Datei, also 860 Einzelabrufe für den heutigen PROXMUX-Zuschnitt, nicht den Baum. [S2] [S8]

| Feld | GitHub-Baum | Skriptkopf | DevScripts-JSON (nur Entwicklung) | Website-Seite / JSON-LD | `/api/update-info` | PROXMUX heute |
| --- | --- | --- | --- | --- | --- | --- |
| Name | nein, nur Slug aus Dateiname | `APP` | `name` | ja, Anzeigename | `name` | aus Slug title-case [S2] |
| Beschreibung | nein | nein | `description` | About / JSON-LD `description` | nein | erfundener Satz [S2] |
| Typ | aus Ordner ableitbar | nein | `ct`, `vm`, `addon`, `pve` | Badges u. a. Container, VM, Addon, PVE, PBS, PMG, PDM, Turnkey | `lxc`, `vm`, `addon`, `pve`, `turnkey` | `ct`, `vm`, `addon`, `turnkey` plus UI `alpine` [S2] [S4] |
| Kategorie | nein | nein; `var_tags` ist etwas anderes | `categories` als IDs | Kategoriename, JSON-LD `keywords` | nein | nein [S2] |
| OS | nein | `var_os`, `var_version` | `install_methods[].resources.os/version` | auf der abgerufenen Immich-HTML nicht als sichtbare «Install methods»-Überschrift | nein | Guide-Parser erwartet «Install methods» [S2] |
| Tags | nein | `var_tags`, Proxmox-Gast-Tags | nicht als Website-Kategorie | JSON-LD `keywords` war bei Immich der Kategoriename | nein | nein |
| Icon / Logo | nur Projektlogo | nein | `logo` | ja, JSON-LD `image` | nein | nein |
| Screenshots | nein | nein | laut Vorlage von der Website aus dem Upstream gefüllt, nicht vom DevScripts-Sync als Pflicht | ja, Dateien auf `db.community-scripts.org` | nein | nein |
| Website-URL der App | nein | oft `# Source:` | `website` | App Details «Website» | nein | Guide-Parser sucht Label «Website» unter Überschrift «Details» [S2] |
| Install-URL | aus Pfad bildbar | der Dateipfad selbst | `install_methods[].script` | JSON-LD `installUrl` zeigte bei Immich auf die Script-Seite, nicht auf `raw.githubusercontent.com` | `install_command`, `script_path` | raw-URL aus Baum [S2] [S23] [S20] |
| Update-Hinweise | nein | `update_script` im Code, kein Katalogtext | `updateable` | «What's new», Pin-Hinweis, Breaking-Banner | `updateable`, `breaking_changes`, `state` | nein, ausser Guide-Notes per Scrape [S2] [S20] |
| Ressourcen CPU/RAM/HDD | nein | `var_cpu`, `var_ram`, `var_disk` | `resources` | im RSC-Payload der Immich-Seite vorhanden (`cpu`, `ram`, `hdd`, `os`, `version`); sichtbare Überschrift «Install methods» fehlte | nein | Guide-Parser [S2] [S23] |
| Architektur | nein | `var_arm64` | `architectures` | Badge z. B. «x86-64 · ARM64» | nein | nein |
| Port | nein | nein | `interface_port` | nicht als eigenes sichtbares Feld auf der Immich-Seite bestätigt; Payload enthielt `port` | nein | Guide-Parser [S2] |
| Lizenz der App | Repo-Lizenz ist MIT, nicht die App-Lizenz | nein | Sync liest `license` nicht; Maintainer setzen sie in der DB | App Details | nein | nein |
| Version / Pin | nein | nein | `version` gehört der Website | «v4.0.1 Pinned» bei Immich | nein | nein |
| Anlagedatum | nein | nein | `date_created` | «Added» | nein | nein |
| Status disabled/deleted/dev | nein | nein | `is_dev` setzt der Sync | Payload-Schlüssel `is_dev`, `is_deleted`, `is_disabled` | `found`, `state` | nein |

Quellen der Vorlagenfelder: [S16] [S10]. Quellen der Immich-Seite: [S23]. Quellen von `update-info`: [S20]. Quellen des Skriptkopfs: [S17] [S27] [S28].

### 2.1 JSON-Vorlage, vollständig genug für die Store-Entscheidung

Die dokumentierten Top-Level-Felder sind: `name`, `slug`, `categories`, `date_created`, `type`, `updateable`, `privileged`, `interface_port`, `documentation`, `website`, `repository`, `architectures`, `platforms`, `logo`, `description`, `install_methods`, `default_credentials`, `notes`, optional `app_vars`. [S16]

`install_methods[]` trägt `type` (`default`, optional `alpine`), `script`, `config_path` und `resources` mit `cpu`, `ram`, `hdd`, `os`, `version`. [S16] `notes[].type` ist `info`, `warning` oder `error`. [S16]

Nicht vom Beitragenden zu setzen, weil Sync oder Maintainer sie besitzen: `is_dev`, `execute_in`, letztes Update, `oidc_url`, `version`, `changelog`, `screenshots`, `pin_reason`, `license`. [S16] Ältere Dateien können noch `has_arm`, `script_created`, `port`, `default_user`, `default_passwd` oder `github` enthalten. [S16]

`default_credentials` kann Benutzername und Passwort enthalten. [S16] Die Immich-Seite enthielt im ausgelieferten HTML die Schlüssel `default_user` und `default_passwd`. [S23] Ein Store darf diese Werte nicht als Kataloginhalt anzeigen. Diese Notiz zitiert keine Werte.

### 2.2 Was die Live-Seite Immich tatsächlich zeigte

Sichtbar bzw. in JSON-LD: Name Immich, Badge Container, Updateable, x86-64 und ARM64, Kategorie Media & Streaming, 2 Screenshots, About, Notes, App Details mit Version `v4.0.1 Pinned`, Lizenz AGPL-3.0, OIDC, Website, Docs, GitHub-Sterne, Script Details mit Added, Install- und Update-Quellcode, Runs in `pve`, Last change, Abschnitt «What's new» mit Upstream-Releases und dem Hinweis, dass die installierte Version gepinnt sein kann. [S23]

JSON-LD `@type` war `SoftwareApplication` mit `name`, `description`, `image`, `applicationCategory`, `operatingSystem`, `softwareVersion`, `codeRepository`, `dateModified`, `keywords`. `installUrl` und `downloadUrl` zeigten auf `https://community-scripts.org/scripts/immich`, nicht auf das Raw-Skript. [S23]

Im HTML fehlten eine Überschrift `Details`, der Text «Install methods» und ein `curl`-Befehl auf `raw.githubusercontent.com`. [S23] About und Notes waren als `h2` vorhanden. [S23] Ressourcenwerte wie `"cpu":4`, `"ram":6144`, `"hdd":20`, `"os":"Debian"` standen im Payload, nicht als die Überschriften, die der PROXMUX-Parser sucht. [S23] [S2]

### 2.3 Skriptkopf als Teilquelle

Die Container-Dokumentation sagt: Kopfkommentar und `var_*`-Zeilen sind das, worum Script-Seite und Command-Generator gebaut sind. [S17] Beobachtete Felder in `ct/immich.sh`: `APP`, `var_tags`, `var_disk`, `var_cpu`, `var_ram`, `var_os`, `var_version`, `var_arm64`, `var_unprivileged`, `var_gpu`, plus `# Source:` und `# Github:`. [S27] `ct/alpine-nextcloud.sh` setzt `APP="Alpine-Nextcloud"`, `var_tags` auf `alpine;cloud`, `var_os` auf `alpine`. [S28]

`var_tags` sind Proxmox-Gast-Tags, keine Website-Kategorien. [S17] [S27] [S28] Ein Store, der Kategorien aus `var_tags` ableitet, erfindet die Zuordnung.

## 3. Typen: CT, ALPINE, VM, TURNKEY

### 3.1 Ordner im Repository

| Repository-Ort | Bedeutung laut Doku |
| --- | --- |
| `ct/` | Anwendungsskript, erzeugt einen Container; derselbe Befehl läuft auf Proxmox VE und Incus [S1] [S17] |
| `vm/` | erzeugt eine VM; kein eingebauter Updater [S1] [S19] |
| `tools/addon/` | Add-on in einem bestehenden Gast [S18] |
| `tools/pve/` | Host-Werkzeug; einzelne Skripte gelten für PBS, PMG oder PDM [S18] |
| `tools/copy-data/` | kopiert Daten zwischen Containern [S18] |
| `turnkey/` | ein Helper für TurnKey-LXC-Appliances [S1] |

`turnkey/turnkey.sh` setzt `APP="TurnKey LXC"`. [S30] Die Website-Seite `turnkey` beschreibt ein Skript, das eines von vielen TurnKey-Templates anlegt, und vermerkt die `*.creds`-Datei. [S26] TURNKEY ist im Katalog ein Eintrag, kein Katalog der einzelnen Appliances. [S1] [S8] [S26]

### 3.2 Alpine ist kein eigener JSON-Typ

Die JSON-Vorlage kennt die Typen `ct`, `vm`, `addon` und `pve`. Eine Alpine-Variante steht als zweites `install_methods`-Element mit `type: alpine`, oder als eigenes Skript. [S16] Im freigegebenen Baum sind Alpine-Anwendungen eigene Dateien `ct/alpine-*.sh`. Am 29.12.2026 waren es sieben: `alpine-borgbackup-server`, `alpine-cinny`, `alpine-it-tools`, `alpine-komodo`, `alpine-nextcloud`, `alpine-redlib`, `alpine-wakapi`. [S8]

`update-info?slug=alpine-nextcloud` lieferte `type: lxc` und `script_path: ct/alpine-nextcloud.sh`. [S37] Die Seite trägt das Badge Container, nicht ein Alpine-Badge. [S24] Die Install-Dokumentation erwähnt eine Alpine-Variante der Install-Skripte. [S19]

PROXMUX setzt `uiGroup: lxc-alpine` nur, wenn der Pfad `ct/` ist und der Dateiname auf `alpine-….sh` passt. Der Record-Typ bleibt `ct`. [S2] Die Pille ALPINE filtert über `uiGroup`. Die Pille CT filtert über `uiType === 'ct'` und schliesst Alpine-Einträge nicht aus. [S4] Alpine-Einträge erscheinen zusätzlich unter der Gruppenüberschrift «Alpine-LXC». [S4]

### 3.3 Abbildung der heutigen PROXMUX-Typen

| PROXMUX | Herkunft im Code | Passt zu |
| --- | --- | --- |
| CT | `pathType`: alles ausser `vm`, `tools`, `turnkey` wird `ct` [S2] | Website-Typ `lxc`, Badge Container [S20] [S23] |
| ALPINE | Dateiname `ct/alpine-*.sh` [S2] | kein Website-Typ; `update-info` sagt `lxc` [S37] |
| VM | Ordner `vm/` [S2] | `update-info` `vm`; Seite `ubuntu-vm` Badge VM, Runs in `vm` [S25] [S37] |
| TURNKEY | Ordner `turnkey/` [S2] | `update-info` `turnkey`; Seite Badge Turnkey [S26] [S37] |
| Tools-Gruppe, kein eigener Pillenwert | `toolsGroup` `addon`, `pve` oder `copy-data`; UI-Typ `tools-group` [S2] [S4] | Website unterscheidet Addon und PVE; PBS/PMG/PDM sind zusätzliche Badges [S38] [S20] |

`update-info` für PBS-, PMG- und PDM-Post-Install sowie PBS 4 Upgrade lieferte einheitlich `type: pve`. [S37] Die Kategorie-Seite Host Management zeigt dieselben Skripte mit den Badges PBS, PMG, PDM und PVE. [S38] Ein Store, der nur `update-info.type` liest, sieht PBS/PMG/PDM nicht.

Die Typ-Pillen der Popup-UI sind ALL, CT, ALPINE, VM, TURNKEY. [S39] Tools erscheinen bei ALL unter `TOOLS / ADDON`, `TOOLS / PVE`, `TOOLS / COPY-DATA`. [S4] Andere Typ-Pillen blenden `tools-group` aus. [S4]

`normalizeType` in `community-scripts.js` würde JSON-Typen `vm`, `pve`, `addon`, `turnkey` erkennen und alles andere als `ct` lesen. `lxc` fiele damit auf `ct`. [S2] Der Live-Katalogpfad ruft `parseJsonCatalog` nicht auf. [S2]

### 3.4 Slug-Kollisionen

Vier Basenamen kommen je einmal in `ct/` und einmal in `tools/addon/` vor: `dockge`, `dokploy`, `komodo`, `runtipi`. [S8] Der GitHub-Baum ist pfadsortiert, `ct/` kommt vor `tools/`. [S8] PROXMUX vergibt den ersten Slug unverändert und hängt beim zweiten Treffer `-${root}` an, hier `-tools`. [S2] Damit wird `dockge` das Container-Skript und `dockge-tools` das Add-on.

Die Website und `update-info?slug=dockge` zeigen das Add-on: Typ `addon`, Pfad `tools/addon/dockge.sh`. [S37] [S40] Dasselbe gilt für `komodo`. [S37] Die Updates-Dokumentation sagt, `ct/dockge.sh` schreibt den Update-Einstieg so um, dass `update` danach `tools/addon/dockge.sh` ausführt. [S20]

`https://community-scripts.org/scripts/dockge-tools` antwortete mit HTTP 404. [S41] Der Guide in PROXMUX öffnet `https://community-scripts.org/scripts/${slug}`. [S2] [S4] Für den von PROXMUX erzeugten Slug `dockge-tools` gibt es keine Script-Seite.

Weitere Abweichungen am Erhebungstag:

- Kein `ct/nextcloud.sh`. Website-Slugs mit «nextcloud»: `alpine-nextcloud`, `nextcloud-exporter`, `nextcloud-vm`, `nextcloudpi`. `/scripts/nextcloud` war HTTP 404. [S8] [S13] [S42]
- `ct/jellyseerr.sh`, `ct/alpine-komodo.sh`, `tools/pve/pbs3-upgrade.sh` und `tools/pve/usb-passthrough.sh` lagen im Baum. `update-info` meldete `found: false` / `unknown` mit dem Text, das Skript sei aus dem Repository entfernt. Die Sitemap führte `jellyseerr` und `alpine-komodo` nicht. [S8] [S13] [S37]
- `update-info` für `plex-copy-data-plex` war `unknown`, die Script-Seite HTTP 404, die Datei lag im Baum. [S8] [S37] [S41]
- `SCRIPT_SLUG_OVERRIDES` in PROXMUX ist leer. [S2]

Ein Store darf Dateiname, PROXMUX-Slug und Website-Slug nicht gleichsetzen.

## 4. Kategorien

Zwei first-party Listen existieren, und sie sind nicht deckungsgleich.

DevScripts `json/metadata.json` und die JSON-Vorlage nennen 26 IDs: [S9] [S16]

| ID | Name in `metadata.json` |
| ---: | --- |
| 0 | Miscellaneous |
| 1 | Proxmox & Virtualization |
| 2 | Operating Systems |
| 3 | Containers & Docker |
| 4 | Network & Firewall |
| 5 | Adblock & DNS |
| 6 | Authentication & Security |
| 7 | Backup & Recovery |
| 8 | Databases |
| 9 | Monitoring & Analytics |
| 10 | Dashboards & Frontends |
| 11 | Files & Downloads |
| 12 | Documents & Notes |
| 13 | Media & Streaming |
| 14 | *Arr Suite |
| 15 | NVR & Cameras |
| 16 | IoT & Smart Home |
| 17 | ZigBee, Z-Wave & Matter |
| 18 | MQTT & Messaging |
| 19 | Automation & Scheduling |
| 20 | AI / Coding & Dev-Tools |
| 21 | Webservers & Proxies |
| 22 | Bots & ChatOps |
| 23 | Finance & Budgeting |
| 24 | Gaming & Leisure |
| 25 | Business & ERP |

Die Live-Website verlinkt 28 Kategorie-Slugs. [S12] [S13] Gegenüber `metadata.json` fehlen dort die Namen «Proxmox & Virtualization», «Operating Systems», «MQTT & Messaging» und «Bots & ChatOps». Neu bzw. umbenannt sichtbar sind unter anderem `host-management`, `operating-systems-and-appliances`, `remote-access-and-vpn`, `productivity-and-workflows`, `communication-and-community`, `messaging-and-queues`. [S9] [S13]

Die Kategorie-Übersicht gruppiert Karten mit Badges wie Addon, Container, PVE, PBS, PMG, PDM. [S38] Immich stand in Media & Streaming. [S23] Alpine-Nextcloud stand in Files & Downloads. [S24] Ubuntu-VM und TurnKey standen in Operating Systems & Appliances. [S25] [S26] Dockge zeigte auf der abgerufenen Seite kein Kategorie-Badge in der Kopfzeile. [S40]

PROXMUX speichert keine Kategorie. Die Suche vergleicht Name, Slug und die erfundene Beschreibung. [S4] Die Liste zeigt höchstens 180 gefilterte Einträge. [S4]

Ein Store kann die 28 Live-Kategorien nur von der Website beziehen. `metadata.json` ist die Entwicklungsliste und beschreibt den Live-Stand nicht mehr vollständig. [S9] [S13] [S16]

## 5. Medien

Logos und Screenshots freigegebener Skripte liegen nicht im ProxmoxVE-Baum. [S1] [S8] Die JSON-Vorlage verlangt eine Logo-URL und empfiehlt das selfh.st-Icon-Set. [S16] Immich JSON-LD `image` war `https://cdn.jsdelivr.net/gh/selfhst/icons@main/webp/immich.webp`. [S23] Screenshots der Immich-Seite lagen als PNG und WebP unter `https://db.community-scripts.org/api/files/...`. [S23]

Die Seite zeigte «Screenshots 2» für Immich, «Screenshots 1» für Alpine-Nextcloud und «Screenshots 5» für Dockge. [S23] [S24] [S40] Ubuntu-VM und TurnKey zeigten in den abgerufenen Seitenköpfen keinen Screenshot-Zähler. [S25] [S26]

Es gibt keinen dokumentierten Bulk-Export für Logos oder Screenshots. [S16] [S20] Die CI-Organisation nennt ein Repository `community-scripts/ci` mit einem Orphan-Branch `screenshots` für PR-Test-Screenshots. [S43] Das ist Test-Evidenz, nicht der Website-Katalog.

PROXMUX zeigt in der Script-Liste Name und Typ-Badge, kein Icon und keinen Screenshot. [S4]

## 6. Install-URL, Update-Stand, Frische, Limits

### 6.1 Installationsquelle

Der kanonische Einfüge-Befehl ist `bash -c "$(curl -fsSL https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/<pfad>.sh)"`. [S1] [S17] `update-info` liefert denselben Befehl in `install_command` und den Pfad in `script_path`, aber nur pro Slug und nur wenn der Website-Datensatz das Skript als vorhanden führt. [S20] [S37]

PROXMUX akzeptiert ausschliesslich `https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/` plus `[a-z0-9/_-]+.sh`. [S3] Der Befehl wird aus der Katalog-URL gebaut, nicht aus der gescrapten Guide-Seite. [S3] [S4]

### 6.2 Dokumentierte Website-Schnittstellen

`/api/update-info?slug=` ist in der Update-Dokumentation beschrieben. Der Helper `misc/update.sh` liest `state`: `active`, `disabled`, `unknown`, `deleted`. [S20] Die beobachtete Immich-Antwort enthielt `slug`, `found`, `state`, `name`, `type`, `updateable`, `install_command`, `script_path`, `breaking_changes`. [S20] Cache: `public, max-age=120, s-maxage=120`. [S20]

Das ist ein Status- und Update-Endpunkt für einen bekannten Slug. Er ist kein Listen-Endpunkt. Mehrere im Baum vorhandene Skripte lieferten `unknown`. [S8] [S37] Die Fehlermeldung «removed from the repository» trifft in diesen Fällen nicht auf den Baum zu. [S8] [S37] VM- und TurnKey-Antworten setzten `updateable: false`. [S37] Das deckt sich mit dem README: VM-Skripte haben keinen eingebauten Updater. [S1]

RSS «New Scripts» (`/api/rss/scripts`) lieferte 30 Items mit `title`, `link`, `guid`, `pubDate`, `description`. Cache: `s-maxage=600`, `stale-while-revalidate=1200`. [S21] RSS «Breaking changes» lieferte 40 Items mit Titel, Pull-Request-Link, `category` und Beschreibung. Gleicher Cache. [S22] Beide Feeds sind Zuwachs- bzw. Hinweisfeeds, kein Vollkatalog.

`robots.txt` setzt für `User-Agent: *` `Disallow: /api/`, `/json-generator`, `/analytics` und `/disabled-deleted`. Sitemap ist erlaubt. [S14] Content-Signal: `search=yes`, `ai-train=no`, `use=reference`. [S14] Ein automatischer Store-Crawler auf `/api/` widerspricht dieser robots-Regel.

### 6.3 GitHub-Frische und Rate Limits

Unauthentifizierte REST-Aufrufe: 60 Anfragen pro Stunde und IP. [S44] Die Tree-Antwort trug `x-ratelimit-limit: 60` und `cache-control: public, max-age=60, s-maxage=60`. [S8] `GET /rate_limit` bestätigte `limit: 60` für `core`. [S45] Ein Katalog-Refresh in PROXMUX ist ein Tree-Aufruf. [S2] Details holt keinen zweiten Katalog vom Netz, sondern liest den lokalen Katalog. [S2]

Die Tree-API darf rekursiv höchstens 100'000 Einträge und 7 MB liefern; `truncated: true` heisst, die Antwort ist unvollständig. [S32] Der erhobene Baum lag mit 1746 Einträgen und rund 522 KB darunter und war nicht abgeschnitten. [S8]

`raw.githubusercontent.com` für `ct/immich.sh` antwortete mit `cache-control: max-age=300`. [S46] Die GitHub-REST-Rate-Limit-Dokumentation nennt kein eigenes Zahlenlimit für `raw.githubusercontent.com`. [S44] Diese Notiz behauptet keines.

PROXMUX cached Katalog, Details und Guide standardmässig 12 Stunden. Die Optionen begrenzen die TTL auf 1 bis 168 Stunden. Schlägt der GitHub-Abruf fehl, liefert der Code den alten Cache mit `cache-fallback`. [S2] [S47] Der Guide-Cache `communityScriptsGuideCacheV1` ist in `docs/community-scripts-integration.md` nicht genannt. [S2] [S48]

Die Script-Seite Immich trug `cache-control: no-cache`. [S23] Die Startseite trug `x-nextjs-stale-time: 300`. [S12] Das sind beobachtete Header, keine zugesagte Katalog-SLA.

## 7. Vertrauensgrenzen, die PROXMUX schon setzt

1. Katalogquelle ist der GitHub-Baum `main`, nicht die Website und nicht DevScripts. [S2] [S48]
2. Installations-URLs müssen auf `raw.githubusercontent.com/community-scripts/ProxmoxVE/main/…/*.sh` passen. Andere Hosts und Schemas werden verworfen. [S3]
3. Ausführung ist assistiert: Befehl in die Zwischenablage, Node-Shell öffnen, Best-Effort-Einfügen per Paste- und Input-Event. Der Einfügepfad setzt kein Enter. [S4] [S49] Die Integrationsdoku sagt dasselbe: keine entfernte Auto-Ausführung. [S48]
4. Die Website wird nur für den optionalen Guide geladen. Schlägt das fehl, bleibt der Guide leer oder stale; der Installationsbefehl hängt nicht daran. [S2]
5. Guide-HTML wird als Text gerendert (`escapeHtml`), nicht als HTML eingefügt. [S4]
6. Host-Permission der Extension ist `https://*/*`. [S50] Das erlaubt den Abruf, ersetzt aber nicht die URL-Allowlist in `install-command.js`. [S3]

`docs/architecture.md` beschreibt noch eine Hybrid-Strategie «API/JSON first, website fallback» und Mehrfachauswahl. [S51] Der Code lädt den Katalog nur vom GitHub-Baum und die Liste setzt bei Auswahl genau einen Slug. [S2] [S4] `docs/community-scripts-integration.md` beschreibt den GitHub-Baum korrekt als Primärquelle, lässt aber Guide-Scrape, Alpine-Gruppe und die 180er-Kappe weg. [S48] [S2] [S4] Für die Store-Entscheidung gilt der Code.

Der Guide-Parser sucht `h2` About/Notes, eine Überschrift Details, eine Überschrift Install methods und einen curl-Befehl im HTML. [S2] Die Live-Immich-Seite erfüllte About/Notes, nicht Details, nicht Install methods und nicht den curl-Befehl. [S23] Der Parser und die Tests erwarten noch das ältere Markup. [S2] [S52] Ein Store, der denselben Scrape wiederverwendet, übernimmt diese Lücke.

## 8. Was ein Store ohne Scraping oder Erfindung nicht zeigen kann

Ohne Scraping der Website, ohne undokumentierten Datenbankzugriff und ohne Datei-für-Datei-Lesen der Skripte fehlen für den freigegebenen Katalog:

- echte Anzeigenamen und Beschreibungen (heute aus dem Dateinamen erfunden) [S1] [S2]
- Website-Kategorien und Kategorie-Beschreibungen [S1] [S13]
- Logos und Screenshots [S1] [S16] [S23]
- App-Website, Dokumentation, Upstream-Repository, App-Lizenz, Port, OIDC-Hinweis [S16] [S23]
- Default-Ressourcen, OS und Version als Katalogfelder, sofern man nicht jedes Skript einzeln lädt [S16] [S17] [S27]
- Architekturen als Katalogfeld, ausser über `var_arm64` im Skriptkopf [S16] [S27]
- Update-Fähigkeit, Pin-Grund, Pin-Version, Breaking-Change-Text, «What's new» [S20] [S23]
- Status disabled, deleted, development [S16] [S20]
- die Live-Typ-Badges PBS, PMG, PDM [S38]
- eine stabile Slug-Abbildung zwischen Dateiname, Website und `update-info` [S8] [S37] [S41]

Was auch mit der Website nur eingeschränkt geht:

- Kein öffentlicher Bulk-JSON-Katalog. [S16] [S20] [S36]
- `/api/update-info` braucht den Website-Slug und ist kein Verzeichnis. [S20] [S37]
- `/api/` ist in `robots.txt` gesperrt. [S14]
- PocketBase-Listen waren unauthentifiziert leer bzw. 401. [S29]
- Sitemap und Startseite enthalten Entwicklungsskripte, die nicht im ProxmoxVE-Baum liegen, und lassen Baum-Dateien aus, die die Website nicht mehr führt. [S8] [S13] [S35]
- JSON-LD `installUrl` ist die Script-Seite, nicht die Raw-URL. Die Raw-URL muss aus dem Baum oder aus `update-info.script_path` kommen. [S23] [S20]
- Copy-data-Skripte sind im Baum und in PROXMUX, aber der geprüfte Slug hatte keine Script-Seite und kein `update-info`. [S8] [S37] [S41]
- DevScripts-JSON deckt nur Skripte in Entwicklung. [S6] [S16]
- Telemetrie-Zahlen sind Installationsstatistik, keine Store-Metadaten, und die Lese-API ist ratenbegrenzt. [S31]
- `default_credentials` und vergleichbare Payload-Felder sind Geheimnisse bzw. Startpasswörter und gehören nicht in eine Store-Kachel. [S16] [S23]

Was der GitHub-Baum allein zuverlässig liefert: Vorhandensein der `.sh`-Datei, Pfad, daraus ableitbarer Typ-Ordner, Raw-Install-URL, und über den Dateinamen eine Alpine-Heuristik. [S2] [S8] Das reicht für die heutige Installationsliste. Es reicht nicht für einen Store mit Katalogoptik.

## 9. Bestand, den eine Store-Entscheidung nicht glätten darf

Am 29.12.2026: [S8] [S13]

- PROXMUX-fähige `.sh`-Dateien (`ct`, `vm`, `turnkey`, `tools/addon`, `tools/pve`, `tools/copy-data`): 860.
- Eindeutige Basenamen in dieser Menge: 856, wegen vier Kollisionen.
- Sitemap-Script-Seiten: 900.
- Sitemap-Slugs ohne gleichen Basenamen im PROXMUX-Zuschnitt: 84, darunter Entwicklungseinträge wie `argilla` und VM-Namen, die im ProxmoxVE-`vm/`-Ordner fehlen oder anders heissen.
- Basenamen im PROXMUX-Zuschnitt ohne Sitemap-Seite: 40, darunter Copy-data-Skripte und Dateien, deren Website-Datensatz fehlt oder entfernt meldet.

Die VM-Dokumentation listet freigegebene und noch in DevScripts liegende VM-Skripte getrennt. Der Baum enthielt unter `vm/` unter anderem `blissos-vm.sh`, `kalilinux-vm.sh`, `netbird-server.sh` und `waydroid-vm.sh`, während die Doku-Tabelle «Proxmox VE scripts» diese vier nicht in derselben Liste führte und sie teils unter «Scripts in testing» nannte. [S8] [S19] Ein Store soll die Zugehörigkeit zum freigegebenen Baum am Baum festmachen, nicht an einer Doku-Tabelle.

## Quellen

- [S1] ProxmoxVE README, `main`: https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/README.md
- [S2] PROXMUX `lib/community-scripts.js` im Worktree `research/script-catalog`, Commit-Basis `7c960fd`
- [S3] PROXMUX `lib/install-command.js`, dieselbe Basis
- [S4] PROXMUX `popup/popup.js`, Abschnitte Katalogfilter, Liste, Guide, Install und Auto-Paste, dieselbe Basis
- [S5] DevScripts README: https://raw.githubusercontent.com/community-scripts/DevScripts/main/README.md
- [S6] DevScripts `json/` Listing: https://api.github.com/repos/community-scripts/DevScripts/contents/json
- [S7] ProxmoxVE LICENSE: https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/LICENSE
- [S8] GitHub Tree `GET /repos/community-scripts/ProxmoxVE/git/trees/main?recursive=1`, abgerufen 29.12.2026
- [S9] DevScripts `json/metadata.json`: https://raw.githubusercontent.com/community-scripts/DevScripts/main/json/metadata.json
- [S10] DevScripts `json/4gaboards.json`: https://raw.githubusercontent.com/community-scripts/DevScripts/main/json/4gaboards.json
- [S11] DevScripts `json/versions.json`: https://raw.githubusercontent.com/community-scripts/DevScripts/main/json/versions.json
- [S12] https://community-scripts.org/ und Antwort-Header, 29.12.2026
- [S13] https://community-scripts.org/sitemap.xml
- [S14] https://community-scripts.org/robots.txt
- [S16] JSON metadata template: https://community-scripts.org/docs/contribution/templates_json/appname
- [S17] Container scripts: https://community-scripts.org/docs/ct/readme
- [S18] Tools and add-ons: https://community-scripts.org/docs/tools/readme
- [S19] Virtual machine scripts: https://community-scripts.org/docs/vm/readme
- [S20] Updating a container, inkl. `/api/update-info`: https://community-scripts.org/docs/misc/updates ; Live-Antwort https://community-scripts.org/api/update-info?slug=immich
- [S21] https://community-scripts.org/api/rss/scripts
- [S22] https://community-scripts.org/api/breaking-changes/rss
- [S23] https://community-scripts.org/scripts/immich , HTML, JSON-LD und Header
- [S24] https://community-scripts.org/scripts/alpine-nextcloud
- [S25] https://community-scripts.org/scripts/ubuntu-vm
- [S26] https://community-scripts.org/scripts/turnkey
- [S27] https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/immich.sh
- [S28] https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/alpine-nextcloud.sh
- [S29] https://db.community-scripts.org/api/health , `/api/collections/script_scripts/records?perPage=1` , `/api/collections`
- [S30] https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/turnkey/turnkey.sh
- [S31] services README: https://raw.githubusercontent.com/community-scripts/services/main/README.md
- [S32] GitHub Docs, Get a tree: https://docs.github.com/en/rest/git/trees?apiVersion=2022-11-28
- [S33] https://raw.githubusercontent.com/community-scripts/DevScripts/main/json/temporal.json (HTTP 404 am 29.12.2026)
- [S34] ProxmoxVE CONTRIBUTING.md: https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/CONTRIBUTING.md
- [S35] https://community-scripts.org/scripts/argilla
- [S36] `https://community-scripts.github.io/ProxmoxVE/api/categories` → `https://community-scripts.org/api/categories` (HTTP 404)
- [S37] Live-Abrufe `https://community-scripts.org/api/update-info?slug=` für `alpine-nextcloud`, `dockge`, `komodo`, `ubuntu-vm`, `turnkey`, `pbs4-upgrade`, `post-pve-install`, `post-pbs-install`, `post-pmg-install`, `post-pdm-install`, `jellyseerr`, `alpine-komodo`, `pbs3-upgrade`, `usb-passthrough`, `plex-copy-data-plex`, `dockge-tools`
- [S38] https://community-scripts.org/categories
- [S39] PROXMUX `popup/popup.html`, Typ-Pillen, Basis `7c960fd`
- [S40] https://community-scripts.org/scripts/dockge
- [S41] HTTP-Status von `/scripts/dockge-tools`, `/scripts/plex-copy-data-plex`, `/scripts/alpine-komodo`
- [S42] HTTP 404 von https://community-scripts.org/scripts/nextcloud
- [S43] Organisationsliste: https://api.github.com/orgs/community-scripts/repos?per_page=100 , Eintrag `ci`
- [S44] GitHub REST rate limits: https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api?apiVersion=2022-11-28
- [S45] https://api.github.com/rate_limit , abgerufen 29.12.2026
- [S46] Header von https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/immich.sh
- [S47] PROXMUX `options/options.js`, TTL-Klemmung 1–168, Default 12, Basis `7c960fd`
- [S48] PROXMUX `docs/community-scripts-integration.md`, Basis `7c960fd`
- [S49] PROXMUX `popup/popup.js`, `tryAutoPasteIntoConsoleTab` und Paste-Events ohne Enter, Basis `7c960fd`
- [S50] PROXMUX `manifest.json`, Basis `7c960fd`
- [S51] PROXMUX `docs/architecture.md`, Abschnitte 2 und 4.5, Basis `7c960fd`
- [S52] PROXMUX `tests/community-scripts-parser.spec.mjs`, Guide-Fixtures, Basis `7c960fd`
