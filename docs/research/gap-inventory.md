# Gap-Inventory PROXMUX Manager v1.3.0

Stand der Untersuchung: lokaler Checkout `7c960fd` (Branch `main`, Manifest `1.3.0`). Primärquellen sind Code, Manifest, Locales, Popup/Options/Background/Lib, Tests und die Repo-Docs. README- und Architektur-Aussagen wurden gegen den Code geprüft.

Produktbegriffe in diesem Ticket: **Community Scripts Assist** ist der aktuelle Script-Helfer. **Assisted Install** heisst: Befehl kopieren und Shell öffnen; der Nutzer führt aus. Die laufende UI spricht zusätzlich von Auto-Paste; das ist der Ist-Zustand, nicht die Ticket-Definition.

## Summary

v1.3.0 liefert Side Panel / Floating Window, Mehrcluster, Snapshots, Pause/Resume, optionales Dashboard und Community Scripts Assist. Mehrere v1.3-Versprechen sind im Code nur teilweise oder gar nicht wirksam:

- Der Lazy-Details-Cache verwirft OS/IP/Disks bei Suche/Filter-Re-Render.
- Pausierte/suspendierte Gäste fallen bei Default-Filtern aus der Liste.
- Das TLS-/Self-Signed-Overlay greift im Ein-Cluster-Tab oft nicht, weil `getResources()`-Fehler intern geschluckt werden.
- Community Scripts Assist öffnet in All/Favorites die Shell über das globale `api`/`activeClusterId`, nicht über den gewählten Node-Cluster.
- Assisted Install ist in der UI «Copy + auto-paste + open shell», in README «copy command + open shell».
- Docs, Store-Texte, Security/Privacy und Tests beschreiben teilweise eine andere Extension als der Code.

Es wurden keine Fixes umgesetzt. Dieses Dokument ist ein Inventar, kein Implementierungsplan.

## Confirmed bugs

### B1. Lazy-Details-Cache lässt OS, IP und Disks nach Re-Render leer

`fetchAndRender` leert `detailsFetchedKeys` (`popup/popup.js` 2916–2919). Suche und Filter rufen aber `filterAndRender` → `renderResources` auf, ohne diesen Cache zu leeren (`popup/popup.js` 1143–1144, 1183, 4112–4147). `renderResources` baut die Karten neu (`popup/popup.js` 3100–3101). Beim erneuten Expand prüft `ensureDetailsLoaded` den Cache und kehrt ohne Fetch und ohne `renderResourceDetails` zurück (`popup/popup.js` 3385–3402). Die Details werden nicht auf `res` geschrieben; `renderResourceDetails` setzt nur DOM-Tags (`popup/popup.js` 3316–3338). Folge: nach Tippen in der Suche oder Filterwechsel fehlen IP, OS und Disk-Zeilen, bis ein voller Refresh läuft.

### B2. Statusfilter blendet `paused` und `suspended` aus

Die Power-UI behandelt `paused`/`suspended` mit Resume und Stop (`popup/popup.js` 3462–3465; Template `popup/popup.html` 641–644). Die Filter-Pills kennen nur `running` und `stopped` (`popup/popup.html` 84–85). `filterAndRender` lässt eine Ressource nur durch, wenn `normalizedStatus` in `activeFilters.statuses` liegt (`popup/popup.js` 4123–4128). Nodes werden `online`/`offline` auf `running`/`stopped` gemappt, Gäste nicht. Ein pausierter QEMU-Gast ist bei Default «Online + Offline» unsichtbar, obwohl Resume nur auf der Karte möglich wäre.

### B3. v1.3-Verbindungs-Overlay ist im Ein-Cluster-Tab oft unerreichbar

Der Overlay-Pfad mit `categorizeConnectionError`, Self-Signed-Hinweis und «Open Proxmox URL» liegt im äusseren `catch` von `fetchAndRender` und nur bei `showLoading` (`popup/popup.js` 3018–3068). Im Ein-Cluster-Zweig fängt `client.getResources()` den Fehler intern, schreibt `clusterLoadErrors` und wirft nicht weiter (`popup/popup.js` 2970–2987). `updateClusterFetchBanner` zeigt Fehler nur in All/Favorites (`popup/popup.js` 2782–2787). Beim ersten Laden (`setActiveClusterTab` → `fetchAndRender(true)`, `popup/popup.js` 2507, 3097) bleibt der Nutzer bei einem TLS-/Netzfehler ohne Overlay und ohne Banner; `renderEmptyState` fällt auf «No resources to display» (`popup/popup.js` 4097–4104). Header-Refresh ruft `fetchAndRender()` ohne Loading auf (`popup/popup.js` 1238–1241), Overlay wäre dann ohnehin aus.

`categorizeConnectionError` mappt `certificate`/`ssl`/`tls` auf `'network'`, nie auf `selfsigned` oder `tls` (`lib/proxmox-api.js` 16–35). Die UI hat dafür auch keinen eigenen Kind-Hinweis (`popup/popup.js` 3027–3036).

### B4. Factory-Reset hinterlässt ein Skeleton und überspringt das Onboarding beim nächsten Öffnen

`resetToFactoryDefaults` legt `createClusterSkeleton` an und speichert es (`lib/settings-reset.js` 40–43; `lib/cluster-store.js` 161–174). Das Skeleton ist `isEnabled: true` ohne URL/Token. Die aktuelle Reset-Session zeigt `no-auth` (`popup/popup.js` 1865–1870). Beim nächsten Start gilt `getEnabledClusters()` als nicht leer (`lib/cluster-store.js` 119–120; `popup/popup.js` 980–981), deshalb greift der frühe Return mit Onboarding nicht (`popup/popup.js` 2580–2586). Stattdessen startet `setActiveClusterTab` (`popup/popup.js` 3097). `hasConfiguredCluster()` bleibt falsch, Cluster-Tabs bleiben versteckt (`popup/popup.js` 868–873, 984–985).

### B5. Community Scripts Assist: Shell und API hängen in All/Favorites am globalen Cluster

Install kopiert den Befehl und öffnet die Node-Shell mit dem globalen `api` und `activeClusterId` (`popup/popup.js` 2698–2699). `setActiveClusterTab` setzt `activeClusterId` in All/Favorites nicht um (`popup/popup.js` 2483–2488); `api` bleibt der zuletzt gewählte Einzelcluster. `renderScriptNodeOptions` listet nur Node-Namen, ohne Cluster (`popup/popup.js` 1984–2002). `getTargetNodeName` nimmt Select, Default oder den ersten Node aus `allResources` (`popup/popup.js` 2330–2334). In All/Favorites kann die Shell auf dem falschen Cluster oder am falschen Host desselben Namens aufgehen.

### B6. Session-Banner-Dismiss in Mehrcluster-Sicht kann weitere fehlende Logins verstecken

Beim Dismiss wird nur `lastSessionBannerLoginUrl` des primären fehlenden Clusters gemerkt (`popup/popup.js` 2849–2854, 2885, 2900–2906). `evaluateSessionBanner` blendet das Banner aus, sobald diese Primär-URL dismissed ist, auch wenn `missing` weitere Cluster enthält (`popup/popup.js` 2842–2853). `primaryCluster` ist `missing[0]`, nicht eine stabile Nutzerwahl.

### B7. Dashboard-Storage zählt QEMU-Kapazität, aber nicht QEMU-Belegung

`computeClusterDashboardSummary` addiert `maxdisk` für QEMU und LXC, `diskUsed` aber nur bei LXC (`popup/popup.js` 4458–4464). Storage-Ressourcen zählen used+max (`popup/popup.js` 4466–4470), Nodes nicht. QEMU-VMs erhöhen den Nenner, nicht den Zähler. Die Kachel «Storage usage» ist dadurch systematisch zu niedrig, besonders in VM-lastigen Clustern. Die Detailkarte behandelt QEMU-Disks ohnehin als allocated 100 % (`popup/popup.js` 3347–3348, 3366–3368).

### B8. Konsolen-URL und Session-Check ignorieren Failover-`currentUrl`

`fetch` aktualisiert `this.currentUrl` nach Failover (`lib/proxmox-api.js` 99–103). `getConsoleUrl` baut URLs aus `this.baseUrl` (`lib/proxmox-api.js` 158–166). `checkSession` prüft Cookie und Ticket gegen `this.baseUrl` (`lib/proxmox-api.js` 405–414). Nach erfolgreichem API-Failover können Konsole und Session-Check weiter den toten Primärhost treffen. `openConsole` nutzt `getConsoleUrl` (`popup/popup.js` 3929).

### B9. SPICE-Erkennung behandelt jedes `virtio`-VGA als SPICE-fähig

`isSpiceEnabled` gibt true zurück, wenn `vga` `qxl`, `spice` oder `virtio` enthält (`lib/proxmox-api.js` 181–189). Der Kommentar erwähnt `virtio-vga` als SPICE-fähig; der Check ist ein Substring auf `virtio`. Die Karte fragt das bei jedem Render laufender QEMU-Gäste ab (`popup/popup.js` 3596–3604). SPICE-Button kann bei Display-Typen ohne SPICE erscheinen.

### B10. IO-Werte sind als Rate (`/s`) beschriftet

`updateUsageStats` schreibt `R: …/s W: …/s` und `IN: …/s OUT: …/s` (`popup/popup.js` 4221–4230). Die Quelle ist zuerst `/cluster/resources` bzw. nach Expand `status/current` (`lib/proxmox-api.js` 323–334). RRD-Raten werden nur für Nodes geholt, und nur wenn `netin`/`netout` fehlen oder 0 sind (`lib/proxmox-api.js` 276–290). Die UI kennzeichnet die angezeigten Zahlen durchgängig als Rate.

### B11. LXC-IP nur von `eth0`; Disk-Keys verlangen Ziffern inkl. `rootfs`

`getResourceDetails` nimmt bei LXC nur Interface `eth0` (`lib/proxmox-api.js` 372–376). Disk-Keys müssen auf `(ide|sata|scsi|virtio|rootfs|unused)` plus Ziffer enden (`lib/proxmox-api.js` 339–341). Der übliche LXC-Key `rootfs` ohne Ziffer fällt durch; Mount-Points `mp0` ebenso. Fehlen `details.disks`, fällt die Karte auf `res.maxdisk` zurück (`popup/popup.js` 3363–3378). SSH-Export überspringt Hosts ohne IP (`lib/ssh-config-export.js` 293–295).

### B12. Suche nach IP greift erst, wenn `res.ip` gesetzt ist — das passiert nicht

Placeholder verspricht Suche nach IPs (`popup/popup.html` 64). Filter liest `res.ip` (`popup/popup.js` 4135, 4144–4145). `getResourceDetails` liefert `details.ip` an die Karte, schreibt es nicht auf `res`. Cluster-Resources enthalten typischerweise kein `ip`. IP-Suche trifft daher praktisch nie, ausser ein anderes Feld zufällig die Query enthält.

### B13. Script-Slug-Kollision und Guide-URL

Bei doppeltem Dateinamen wird der zweite Slug `${baseSlug}-${root}` (`lib/community-scripts.js` 126–134). Die Guide-Seite ist `https://community-scripts.org/scripts/${slug}` (`lib/community-scripts.js` 450; `popup/popup.js` 2140). Öffentliche Community-Scripts-Slugs entsprechen in der Regel dem Dateinamen ohne Root-Suffix. Kollidierende Katalogeinträge zeigen generische Guides oder leere Guides (Catch in `getCommunityScriptGuide`, `lib/community-scripts.js` 473–494).

### B14. `getCommunityScriptDetails` lädt keine Page-Metadaten

Die Funktion merged nur Katalogfelder und cached sie (`lib/community-scripts.js` 408–439). About, Version, Install-Methods kommen erst über `getCommunityScriptGuide` (`lib/community-scripts.js` 442–471). Architektur 4.5 sagt «fetches detail data on demand (About text + install URL)» (`docs/architecture.md` 113–114).

### B15. SSH-Export-Format wird nirgends persistiert

Selects existieren in Popup und Options (`popup/popup.html` 395–399; `options/options.html` 237–241). Weder Inline-Save (`popup/popup.js` 1619–1636, 1688–1696) noch Export-Klick (`popup/popup.js` 1383–1391) noch Options-Save (`options/options.js` 1019–1033) noch `persistSshSettingsFromInputs` (`options/options.js` 464–482) schreiben `sshExportFormat`. `BACKUP_STORAGE_KEYS` enthält den Key nicht (`lib/settings-backup.js` 5–37). Architektur 3.4 behauptet «selected export format» als gespeicherte Präferenz (`docs/architecture.md` 67).

### B16. LXC-`rootfs` und sequentieller SSH-Detail-Fetch

`collectSshExportTargets` holt Details nacheinander pro Ressource (`lib/ssh-config-export.js` 288–305). Zusammen mit B11 fehlen LXC-Hosts ohne `eth0`-IPv4 im Export. README verspricht «all detected Linux hosts with IP addresses» (`README.md` 78).

### B17. Side-Panel- und Floating-Header schliessen immer mit `window.close()`

Side-Panel-Klick öffnet das Panel und ruft `window.close()` (`popup/popup.js` 1187–1204). Floating-Klick ruft nach dem Öffnen immer `window.close()` (`popup/popup.js` 1206–1217). Im Side Panel und im Floating Window ist `window.close()` nicht dasselbe wie ein klassisches Action-Popup; die aktuelle Fläche kann stehen bleiben oder unerwartet schliessen. `background.js` schreibt `lastBrowserWindowId` nicht (`background.js` 29–41); der Popup-Button liest den Key nur beim Wechsel aus einem Popup-Fenster (`popup/popup.js` 1191–1198). Öffnet der Nutzer zuerst per Toolbar das Side Panel, fehlt die gespeicherte Browser-Window-ID.

### B18. Factory-Reset räumt Script-Caches und `floatingWindowId` nicht auf

Reset schreibt Defaults und entfernt nur `lastBrowserWindowId` (`lib/settings-reset.js` 79–80). Katalog-/Details-/Guide-Caches (`lib/community-scripts.js` 1–3) und `floatingWindowId` (`lib/window-launcher.js` 1, 18–28) bleiben. Nach Reset kann ein altes Floating Window wiederverwendet und ein alter Script-Katalog aus dem Cache gezeigt werden.

## UX / product gaps

### U1. Assisted Install vs. Auto-Paste in der UI

Ticket-Sprache: Assisted Install = Befehl kopieren + Shell öffnen, Nutzer führt aus. README 1.3-nah: «copy command + open shell; no automatic remote execution» (`README.md` 114). Popup-Hint und Button: Auto-Paste (`popup/popup.html` 193, 212; `_locales/en/messages.json` 225, 240). `scriptsInstallBtn` kopiert, öffnet die Shell und versucht Best-Effort-Paste ohne Enter (`popup/popup.js` 2689–2720; Paste-Logik 3766–3881). Docs `community-scripts-integration.md` 57–64 beschreiben Auto-Paste. Das ist ein Produktbruch zwischen Ticket/README und der ausgelieferten Fläche, kein automatisches Remote-Ausführen.

### U2. Auto-Paste-Timeout 1.5 s, neuer Tab 650 ms

`AUTO_PASTE_TIMEOUT_MS = 1500`, `NEW_TAB_READY_TIMEOUT_MS = 650`, Settle 250 ms (`popup/popup.js` 441–443). `tryAutoPasteIntoConsoleTab` bricht ab, wenn Tab oder Terminal in diesem Budget nicht bereit ist (`popup/popup.js` 3856–3881). Langsame Konsolen fallen auf manuelles Paste zurück; die Erfolgsmeldung «auto-pasted» ist Best-Effort.

### U3. Zahnrad heisst Display Settings, öffnet aber die vollen Inline-Settings

Button-Titel `displaySettings` / «Display Settings» (`popup/popup.html` 27; `_locales/en/messages.json` 95–97). Klick öffnet `openInlineSettingsView` (`popup/popup.js` 1269–1275). README und Onboarding sprechen vom Settings-/Gear-Icon für Advanced Settings (`README.md` 61; `store/ONBOARDING.md` 99). Die Anzeige-Chips (Uptime, Dashboard, …) liegen separat in der Filterzeile (`popup/popup.html` 89–140).

### U4. Settings sind auf Inline und Options-Seite gespalten

Nur die Options-Seite hat Script-Cache-TTL und Default-Script-Node (`options/options.html` 139–152; `options/options.js` 786–810, 984–1024). Popup lädt diese Keys (`popup/popup.js` 2525–2526), Inline-HTML hat keine Felder dafür. v1.3-Toggles (Dashboard, Group-by-Node, Skip-Confirm, Auto-Refresh) liegen nur in der Popup-Filterzeile (`popup/popup.html` 118–139); `options/` enthält diese Keys nicht. Options-Save schreibt weder Dashboard-Flags noch SSH-Export-Format (`options/options.js` 1019–1033).

### U5. Katalog-Cap 180, kein TOOLS-Typfilter, nur ein Script wählbar

Liste schneidet auf 180 Einträge (`popup/popup.js` 2175). Typ-Pills: ALL, CT, ALPINE, VM, TURNKEY (`popup/popup.html` 204–208). TOOLS erscheinen nur unter ALL, gruppiert (`popup/popup.js` 2176–2195). Checkbox-Handler setzt `selectedScriptSlugs = new Set([script.slug])` (`popup/popup.js` 2218–2220). Hint sagt «Select one script» (`popup/popup.html` 193). `docs/community-scripts-integration.md` 59 und Architektur 4.5 (`docs/architecture.md` 113) sagen «one or more scripts». `buildInstallCommandForScripts` kann mehrere Befehle (`lib/install-command.js` 22–29), die UI wählt das nicht.

### U6. Tasks-Panel nur mit Dashboard, in All/Favorites ein Cluster

Tasks rendern nur wenn `showClusterDashboardEnabled` (`popup/popup.js` 4582–4587). `getDashboardTaskApi` nimmt globales `api` oder den ersten Client (`popup/popup.js` 4545–4551). In All/Favorites ist `api` der letzte Einzelcluster (B5). Das Panel kennzeichnet den Cluster nicht.

### U7. i18n-Reste in der Hauptfläche

«Favorites» und «All Clusters» sind hart Englisch (`popup/popup.js` 2430, 2444). Group-Header baut `guest`/`guests` Englisch (`popup/popup.js` 4426). Inline-Subtabs «Cluster» und «Backup & Restore» ohne `data-i18n` (`popup/popup.html` 238–239). Options-Tabs General/Help/About ohne `data-i18n` (`options/options.html` 19–22). Architektur 3.2: «Fully localized» (`docs/architecture.md` 53).

### U8. Debug-Status und Google Fonts in der Extension-UI

`#debug-status` existiert im Popup (`popup/popup.html` 153); `openConsole` blendet ihn ein (`popup/popup.js` 3893–3894, 3953–3954). Popup lädt Outfit von Google Fonts (`popup/popup.html` 6–8). `host_permissions` ist `https://*/*` (`manifest.json` 17–19). Privacy sagt, es gebe keine Dritt-Server (`PRIVACY.md` 7–8, 17–18).

### U9. SSH-Keys sind Pfad-Annahmen, keine Dateisystem-Erkennung

`detectCommonSshKeys` liefert fest `~/.ssh/id_ed25519` usw. (`lib/ssh-config-export.js` 68–77). README: «common `~/.ssh` key paths are auto-added» (`README.md` 74) — der Code prüft nicht, ob die Dateien existieren. PuTTY übernimmt Port nur aus Host-Defaults, sonst 22 (`lib/ssh-config-export.js` 415–423, 452–463); andere OpenSSH-Defaults wie ProxyJump landen nicht in der `.reg`.

### U10. `isLinuxResource` akzeptiert jedes OS, das mit `l` beginnt

Neben bekannten Linux-Hinweisen gilt `os.startsWith('l')` (`lib/ssh-config-export.js` 231–234). Das fängt `l26`, kann aber auch unerwartete Strings mitnehmen. QEMU ohne Agent-OS fällt durch, weil `details.os` leer bleibt.

### U11. Header-Refresh ohne Loading, Suche bleibt

Refresh löscht die expandierte Ressource, nicht die Suche (`popup/popup.js` 1238–1241). Zusammen mit B1 kann ein Refresh die Details neu laden, ein anschliessender Filter sie wieder verlieren.

### U12. Options-Hilfe zu Scripts ist fachlich falsch

`scriptsSettingsHelp`: «API/JSON is preferred and website fallback is used automatically if needed.» (`options/options.html` 152). Laufzeitquelle ist die GitHub-Tree-API mit Cache-Fallback (`lib/community-scripts.js` 6–7, 321–330, 359–382).

### U13. Inline-Save auf Cluster-Tab; Extras ohne eigenen Save ausser Export

`inlineSettingsActions` ist nur auf dem Cluster-Subtab sichtbar (`popup/popup.js` 888). SSH-Felder werden beim Download/Copy gespeichert (`popup/popup.js` 1383–1391), nicht beim Verlassen von Extras. Wer User/Keys ändert und nicht exportiert, verliert die Änderung.

### U14. `openClassicPopupPageAsTab` ist tot

Die Funktion existiert in `lib/window-launcher.js` 81–92. `popup/popup.js` importiert nur `openOrFocusFloatingWindow` (`popup/popup.js` 10). Es gibt kein klassisches Action-Popup (`manifest.json` 20–32, kein `default_popup`).

## Docs / code contradictions

| Claim | Quelle | Code |
| --- | --- | --- |
| Catalog API/JSON first, website fallback | `README.md` 112; `docs/architecture.md` 112 | GitHub Tree `lib/community-scripts.js` 6, 321–330; JSON-Parser nur in Tests/`parseJsonCatalog` 58–84, 385–397 |
| Descriptions from metadata/page content | `README.md` 113 | Katalog setzt `defaultDescription` (`lib/community-scripts.js` 102–105, 145); Guide scrapt erst on demand |
| Install: copy + open shell | `README.md` 114 | UI Auto-Paste `popup/popup.html` 212; `popup/popup.js` 2708–2714 |
| Command example with `# Script Name` and single quotes | `docs/community-scripts-integration.md` 50–53 | `bash -c "$(curl -fsSL …)"` ohne Titelzeile (`lib/install-command.js` 14–19) |
| Multi-select scripts | `docs/community-scripts-integration.md` 59; `docs/architecture.md` 113 | Single-Set `popup/popup.js` 2220 |
| `categorizeConnectionError` → `selfsigned`, `tls` | `docs/architecture.md` 35; `CHANGELOG.md` 20; `README.md` 139 | Nur `network`/`timeout`/`auth`/`https-only`/`permission`/`unknown` (`lib/proxmox-api.js` 16–35) |
| Suspend in Confirmations und API-UI | `README.md` 136; `CHANGELOG.md` 17; `docs/architecture.md` 34, 48 | `vmAction` erlaubt suspend (`lib/proxmox-api.js` 200–202); UI hat Pause/Resume, kein Suspend-Button (`popup/popup.html` 641–644); `POWER_DESTRUCTIVE_ACTIONS` ohne suspend (`popup/popup.js` 4322) |
| Gear = Settings | `README.md` 61; `docs/architecture.md` 126 | Button-Titel Display Settings (`popup/popup.html` 27) |
| Least privilege ohne `scripting` | `docs/architecture.md` 160 | Manifest enthält `scripting`, `downloads.open`, `cookies` (`manifest.json` 8–16) |
| Side Panel on last known browser window | `docs/architecture.md` 122 | `background.js` 36–38 nutzt `tab.windowId` |
| Factory reset → no-config | `docs/architecture.md` 141 | Skeleton bleibt enabled (`lib/settings-reset.js` 41–43) |
| SSH export format stored | `docs/architecture.md` 67 | siehe B15 |
| Sensitive data encrypted in local storage | `SECURITY.md` 23; `store/ONBOARDING.md` 83 | Token liegt in `chrome.storage.local` (`popup/popup.js` 1619–1625); Crypto nur für Backup-Export (`lib/settings-crypto.js` 1–8; `lib/settings-backup.js` 67–76) |
| Supported version 1.0.x | `SECURITY.md` 5–10 | Manifest/package 1.3.0 (`manifest.json` 5; `package.json` 3) |
| Placeholder security email | `SECURITY.md` 16 | unverändert |
| Privacy repo URL `PROXMUX` ohne `-Manager` | `PRIVACY.md` 31 | übrige Docs: `PROXMUX-Manager` |
| Privacy ohne `scripting`/`cookies`; leftover Russisch | `PRIVACY.md` 15, 20–24 | Manifest-Permissions; «We никогда (never)» |
| Copilot version 1.1.4, API ~221 lines, nur e2e.spec | `.github/copilot-instructions.md` 9, 33, 46 | v1.3.0; `lib/proxmox-api.js` 461 Zeilen; weitere Specs unter `tests/` |
| CWS DE ohne v1.3-Features | `store/CWS_DESCRIPTION_DE.txt` 1–16 | `store/ONBOARDING_DE.md` 26–46 Vorlage enthält Dashboard, Snapshots, Auto-Refresh, Tasks, SSH-Formate |
| Roadmap v1.2.0 Confirmation Dialogs | `docs/roadmap.md` 6–9 | Changelog legt Power Confirmations unter 1.3.0 (`CHANGELOG.md` 17) |
| Community-scripts doc: GitHub tree (korrekt) vs README API/JSON | `docs/community-scripts-integration.md` 5–16 | README widerspricht der spezielleren Doc |

`docs/community-scripts-integration.md` ist näher am Code als README und Architektur, widerspricht aber beim Command-Beispiel und bei Multi-Select.

## Test gaps

- Default-E2E lädt `store/mock/mock.html` (`tests/e2e.spec.js` 7–12). Mock-Version intern `1.2.0` (`store/mock/mock.html` 752). Mock-Install-Feedback und Auto-Paste-Texte (`store/mock/mock.html` 105, 201, 742) prüfen nicht `popup.js`.
- Einige Fälle laden echtes `popup/popup.html` mit Chrome-Mock (`tests/e2e.spec.js` 259, 398, 1215), decken aber weder Details-Cache noch Paused-Filter noch Failover noch Side Panel.
- v1.3-«E2E» liest Quellstrings (`tests/e2e.spec.js` 1219–1321): `categorizeConnectionError`, `connectionFailedSelfSignedHint`, Snapshot-Namen. Das Overlay-Verhalten aus B3 und die Kind-Zuordnung aus B3/Docs bleiben ungetestet.
- `tests/proxmox-api.spec.mjs` 24–32 erwartet bei Fetch-Fehlern `network`, prüft `certificate`/`ssl`/`tls` nicht gegen die Architektur-Kinds, prüft `getConsoleUrl`/`currentUrl`/`isSpiceEnabled`/`eth0`/`rootfs` nicht.
- Auto-Paste-Tests sind Source-String-Checks (`tests/e2e.spec.js` 90–99) plus Mock-Klick (`tests/e2e.spec.js` 572–588).
- Keine Specs für `lib/window-launcher.js`, `background.js`, `lib/cluster-store.js`, `lib/settings-crypto.js`, `lib/settings-reset.js`. Backup nur als Source-Contains (`tests/e2e.spec.js` 624, 1226–1288).
- `tests/community-scripts-parser.spec.mjs` 21–47 prüft Tree-Normalisierung, nicht Slug-Kollision gegen Guide-URLs und nicht `getCommunityScriptDetails`.
- `tests/ssh-config-export.spec.mjs` enthält keine Checks für `eth0`, `isLinuxResource`-Prefix oder Format-Persistenz (Grep ohne `eth0`/`startsWith('l')`).
- Playwright-Config und `package.json` 4–5 starten die Suite; es gibt keine Unit-Tests für Popup-Filter/Dashboard-Mathe.

## What is NOT a bug

- Assisted Install führt den Befehl nicht aus. Paste dispatcht kein Enter (`popup/popup.js` 3766–3846; `docs/community-scripts-integration.md` 62–64). Auto-Paste ohne Ausführen ist implementiert; das Ticket definiert Assisted Install enger.
- `start` ohne Zwei-Klick-Confirm: `POWER_DESTRUCTIVE_ACTIONS` enthält start nicht (`popup/popup.js` 4322); README listet start nicht bei Confirmations (`README.md` 136).
- Dashboard, Group-by-Node und Auto-Refresh sind Default aus (`lib/settings-reset.js` 34–37; `lib/auto-refresh.js` 10–12; Checkboxes ohne `checked`, `popup/popup.html` 118–124).
- Cluster-URLs müssen HTTPS sein (`popup/popup.js` 919–920; Categorizer `https-only`, `lib/proxmox-api.js` 22).
- Single-Script-Auswahl passt zum sichtbaren Hint «Select one script» (`popup/popup.html` 193). Der Widerspruch liegt bei den Docs, nicht bei der aktuellen Hint-Copy.
- Node-Status `online`/`offline` wird für Filter auf `running`/`stopped` gemappt (`popup/popup.js` 4124–4126); das entspricht Changelog 1.2.1 (`CHANGELOG.md` 53).
- Backup/Reset enthalten die v1.3-Flags `autoRefreshIntervalSeconds`, `skipPowerConfirmations`, `groupByNode`, `showClusterDashboard` (`lib/settings-backup.js` 32–35; `lib/settings-reset.js` 73–76). Changelog 1.3.0 Changed (`CHANGELOG.md` 25) stimmt hier.
- QEMU-Gast-IP braucht den Guest Agent; Fehler werden geschluckt (`lib/proxmox-api.js` 378–392). Das ist eine bekannte Proxmox-Grenze, keine Regression der Liste selbst.
- HTTPS-only `host_permissions` und Token nur an konfigurierte Hosts: Manifest und API-Header (`manifest.json` 17–19; `lib/proxmox-api.js` 58–59). Die Breite `https://*/*` ist eine Store-/Privacy-Begründung, kein Laufzeit-Bug der API-Calls.
- Verschlüsselung des Backup-Files (PBKDF2 + AES-GCM) ist real (`lib/settings-crypto.js` 1–8). Falsch ist nur die Behauptung, Live-Storage sei verschlüsselt.
- `parseJsonCatalog` und JSON-ähnliche Testhelfer existieren (`lib/community-scripts.js` 58–84, 385–397), sind aber nicht der Laufzeit-Katalogpfad. Toter Code, kein Nutzer-Bug für sich.
- Community Scripts Assist kopiert und öffnet die Shell; fehlgeschlagenes Auto-Paste hat einen manuellen Fallback-Text (`popup/popup.js` 2716–2720).

## Surfaces kurz

| Fläche | Wichtigste Lücken |
| --- | --- |
| Resource list / Dashboard | B1, B2, B7, B10, B12; Tasks an Dashboard und ein Cluster (U6) |
| Power / Snapshots | B2 Resume unerreichbar wenn pausiert; Suspend nur in Docs |
| Consoles | B8 Failover-URL; Session-Banner B6; SPICE B9 |
| Community Scripts Assist | B5, B13, B14; U1, U2, U5 |
| Settings / Onboarding | B4, U3, U4, U13 |
| SSH export | B11, B15, B16; U9, U10 |
| Side panel / Floating | B17, B18; Background speichert keine Window-ID |

## Nicht verifiziert (bewusst nicht als Bug geführt)

- Ob `chrome.tabs.query({ url: \`${clusterUrl}/*\` })` bei URLs mit Port in allen Chrome-Versionen Konsolen-Tabs findet (`popup/popup.js` 3937, 3958). Ohne Lauf gegen Chrome nicht als Bug gewertet.
- Ob Proxmox `status/current` `diskread`/`diskwrite` je nach Version Rate oder Zähler liefert. Die `/s`-Beschriftung ohne Umrechnung bleibt unabhängig davon eine UI-Lücke (B10).
