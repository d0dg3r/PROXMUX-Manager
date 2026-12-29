# Chrome-APIs, die Firefox Desktop nicht trägt oder anders trägt

Stand der Erhebung: 29.12.2026, Europe/Zurich.  
Frage: Welche Browser-APIs, die PROXMUX Manager heute in Chrome nutzt, unterstützt Firefox Desktop nicht oder nur anders?  
Umfang: nur Recherche. Keine Produktanforderung, keine Manifest-Änderung, keine Portierungsentscheidung.

Produktbasis ist der Worktree `research/firefox-apis`, Commit `7c960fd`. Die Quellen stehen am Ende. Jede Aussage verweist auf die Quelle, die den Sachverhalt besitzt. Blogartikel und Stack Overflow sind keine Autorität. Wo eine MDN-Seite mit HTTP 404 antwortete, ist das vermerkt; danach gilt die Seite, die den Sachverhalt trägt.

Die Kompatibilitätstabellen auf MDN werden aus `browser-compat-data` erzeugt. [S11] Die Versionsangaben unten stammen aus diesen JSON-Dateien, Paketstand `@mdn/browser-compat-data` 8.1.14, Commit `ce49519efbe89cd13594acc5bef59bec2e48a550` vom 29.12.2026. [S12] [S48]

## Kurzantwort

Firefox Desktop trägt die Chrome-API `sidePanel` und den Manifest-Schlüssel `side_panel` nicht. Die Berechtigung `sidePanel` fehlt in der Firefox-Berechtigungsliste. Firefox Desktop hat dafür `sidebar_action` und `sidebarAction`; diese API ist mit `sidePanel` nicht kompatibel. Auf Firefox für Android fehlen `sidebarAction` und `sidebar_action`. [S7] [S8] [S9] [S13] [S14] [S15] [S16] [S42] [S43] [S55]

Firefox Desktop trägt `background.service_worker` nicht. Das heutige Manifest nennt nur diesen Hintergrund und kein `background.scripts`. In der Firefox-Quelle ist `extensions.backgroundServiceWorker.enabled` standardmässig `false`; fehlt `scripts` und `page`, bricht die Manifest-Prüfung mit dem Hinweis ab, `background.scripts` zu ergänzen. [S1] [S17] [S18] [S44] [S45] [S46] [S47]

Die übrigen heute genutzten APIs — `scripting.executeScript`, `tabs`, `cookies`, `downloads` einschliesslich `downloads.open`, `storage.local`, `windows`, `options_page`, `action.onClicked` und `host_permissions` — sind in Firefox Desktop vorhanden. Mehrere davon verhalten sich anders: Host-Berechtigungen in Manifest V3, Ports in Match-Patterns, Cookie-Partitionierung und First-Party-Isolation, `downloads.open` nur nach Nutzeraktion, Optionsseite erst ab Firefox 126, Event-Page statt Service Worker. [S17] [S19] [S20] [S21] [S22] [S23] [S24] [S25] [S26] [S27] [S28] [S29] [S36] [S49] [S64] [S85]

Die Quellen nennen keinen gemeinsamen Firefox-Boden für das heutige Chrome-Manifest. Die höchsten genannten Desktop-Böden unter den vorhandenen APIs sind `options_page` ab Firefox 126, `background.type` ab Firefox 112 und Manifest V3 samt `host_permissions` ab Firefox 109. `sidePanel` und `background.service_worker` haben in den Kompatibilitätsdaten keinen Firefox-Boden, weil sie dort als nicht unterstützt stehen. [S14] [S18] [S30] [S31]

## 1. Was das Produkt heute in Chrome aufruft

Das Manifest ist Manifest V3. Es verlangt die Berechtigungen `storage`, `tabs`, `scripting`, `downloads`, `downloads.open`, `sidePanel` und `cookies`, die Host-Berechtigung `https://*/*`, den Schlüssel `side_panel.default_path` auf `popup/popup.html`, den Hintergrund `background.service_worker` = `background.js` mit `type: module` und `options_page` = `options/options.html`. `browser_specific_settings` fehlt. [S1]

Der Toolbar-Klick hat kein `default_popup`. `background.js` hört auf `chrome.action.onClicked` und öffnet bei Modus Side Panel `chrome.sidePanel.open({ windowId })`. [S1] [S2] Dieselbe Öffnung ruft die Oberfläche aus einem Klick in `popup/popup.js` auf. [S3]

Die Session-Prüfung liest `PVEAuthCookie` mit `chrome.cookies.get` und danach `chrome.cookies.getAll`. Schlägt das fehl, folgt ein `fetch` mit `credentials: 'include'`. [S4]

Assisted Install kopiert den Befehl, öffnet die Node-Shell über `chrome.tabs` und schreibt danach mit `chrome.scripting.executeScript` in den bereits geöffneten Tab. Die Einfügung nutzt `func` und `args`, liest das xterm-Textfeld und das Bildschirmtextstück und setzt den Fokuszustand. Vorher wartet der Ablauf auf `chrome.tabs.get` und `chrome.tabs.onUpdated`. [S3] [S5]

Downloads entstehen als Blob-URL über `chrome.downloads.download`. SSH-Export und Settings-Backup setzen `saveAs: true`. Die SPICE-Datei setzt `saveAs: false` und ruft nach `state: complete` in `chrome.downloads.onChanged` `chrome.downloads.open(downloadId)` auf. [S3] [S6p]

Einstellungen liegen in `chrome.storage.local`; `chrome.storage.onChanged` wird gehört. Fenster laufen über `chrome.windows.getCurrent`, `get`, `update` und `create` mit `type: 'popup'`. Die Optionsseite schliesst sich über `chrome.tabs.getCurrent` und `chrome.tabs.remove`. [S3] [S7p] [S8p]

Zusätzlich prüft und fordert das Produkt Host-Zugriffe zur Laufzeit mit `chrome.permissions.contains` und `chrome.permissions.request` für ein Origin-Muster `${parsed.origin}/*`. Das Manifest enthält kein `optional_host_permissions`. Die eingegebene Cluster-URL muss `https:` sein; das Beispiel im Code nennt Port 8006. [S1] [S3] [S9p]

## 2. Side Panel und Sidebar

### 2.1 Chrome-Schlüssel fehlen in Firefox

Die MDN-Seiten `API/sidePanel` und `manifest.json/side_panel` antworteten am 29.12.2026 mit HTTP 404. [S50] [S51] Die Kompatibilitätsdaten, die MDN für solche Tabellen nennt, führen `sidePanel`, `sidePanel.open`, `side_panel` und `side_panel.default_path` für Firefox und Firefox für Android mit `version_added: false`. Chrome trägt `sidePanel` ab 114 und `sidePanel.open` ab 116. [S11] [S13] [S14]

Die MDN-Seite «Chrome incompatibilities» sagt: Firefox und Chrome haben inkompatible Sidebar-APIs. In Firefox und Opera wird die Sidebar mit `sidebar_action` festgelegt und mit `sidebarAction` gesteuert. In Chrome legt `side_panel` eine erste Sidebar fest; `sidePanel` steuert die Panels. [S7]

Die MDN-Schlüsselliste von `manifest.json` nennt `sidebar_action` und nennt `side_panel` nicht. [S10] Die Firefox-Berechtigungsliste auf MDN nennt `sidePanel` nicht. [S16] In der Firefox-Quelle `mozilla-central` `cc7ae5449d188b37a4df5a109165553d996e8bc5` gibt es `schemas/sidebar_action.json` und kein Schema `side_panel.json`. Die Schema-Verzeichnisse von Toolkit und Browser enthalten kein `side_panel`. [S42] [S43] [S52]

Das heutige Manifest verlangt `sidePanel` und `side_panel`. In Firefox ist `permissions` in Manifest V3 eine Liste von `Permission` mit `onError: warn`. Unbekannte Eigenschaften nutzen `UnrecognizedProperty`. Ob Firefox `sidePanel` und `side_panel` beim Laden nur warnt oder das Paket ablehnt, sagt die gelesene Schema-Stelle nicht als Laufzeitversuch. [S1] [S44]

### 2.2 Firefox-Sidebar auf dem Desktop

Eine Sidebar ist ein Bereich neben der Webseite. Der Browser bietet eine Oberfläche, die vorhandenen Sidebars zu sehen und eine davon zu zeigen. `sidebar_action` braucht `default_panel`. `open_at_install` ist optional und standardmässig `true`. [S9]

Die API-Übersicht sagt, die Sidebar liege links oder rechts der Seite. Die Schlüsselseite sagt, sie liege links. Beide Sätze stehen so in den abgerufenen MDN-Seiten. [S8] [S9]

`sidebarAction.open()` öffnet die Sidebar im aktiven Fenster, ohne `windowId`, und nur aus dem Handler einer Nutzeraktion. `sidebarAction.toggle()` gilt ebenso nur nach Nutzeraktion und nur, wenn die Sidebar der Erweiterung gehört. [S53] [S54]

Firefox Desktop trägt `sidebarAction` ab 54, `open` ab 57 und `toggle` ab 73. `sidebar_action` gilt ab Firefox 54, `open_at_install` ab 62. Chrome trägt `sidebarAction` und `sidebar_action` nicht. [S15] [S55]

Das Produkt öffnet `chrome.sidePanel.open` mit einer `windowId`, auch für ein zuvor gemerktes Browserfenster, und schliesst danach die Popup-Ansicht. [S3] Die Firefox-Methode `sidebarAction.open()` nimmt keine Fenster-ID. [S53] Ob das gemerkte Fenster damit dasselbe Ziel bleibt, ist in den Quellen nicht als Abbildung von `sidePanel.open` beschrieben.

Der Toolbar-Klick des Produkts hat kein Popup, deshalb feuert `action.onClicked`. MDN sagt: ohne Popup geht der Klick an die Hintergrundskripte; mit Popup öffnet sich das Popup und `onClicked` feuert nicht. [S2] [S32] [S33] `action` und `action.onClicked` gelten in Firefox ab 109. [S34]

### 2.3 Android

Die Kompatibilitätsdaten setzen `sidebarAction`, `sidebarAction.open` und `sidebar_action` für Firefox für Android auf `version_added: false`. [S15] [S55] Dieselbe Quelle setzt `sidePanel` für Firefox für Android ebenfalls auf nicht unterstützt. [S13]

Die Extension-Workshop-Seite zu Firefox für Android sagt, Android habe keine volle Parität mit Desktop, und empfiehlt für Android Manifest V2. Die dortige Tabelle nennt fehlende Background Service Worker, nicht die Sidebar. [S35] Die Android-Abwesenheit der Sidebar steht in den Kompatibilitätsdaten, nicht in dieser Workshop-Tabelle.

## 3. Scripting, Tabs und Einfügen in eine schon offene Seite

`scripting.executeScript()` fügt ein Skript in ein Ziel ein. Standard ist `document_idle`. Nötig sind die Berechtigung `scripting` und eine Host-Berechtigung für die Ziel-URL oder `activeTab`. `func` und `files` schliessen sich aus. `args` gilt nur zusammen mit `func` und muss JSON-serialisierbar sein. `target.tabId` bezeichnet den Tab. Erweiterungsseiten sind kein gültiges Ziel. [S19] [S20] [S78]

Firefox und Safari tragen `scripting` in Manifest V2 und V3. Chrome beschränkt die API auf Manifest V3. [S19] Firefox Desktop trägt `scripting`, die Berechtigung `scripting` und `executeScript` ab Firefox 102. Firefox für Android spiegelt den Desktop-Eintrag. [S16] [S21] [S31]

Assisted Install braucht genau dieses Einfügen in einen schon offenen Proxmox-Tab: Konsolen-URL mit `xtermjs=1`, Warten auf `tabs.get` und `onUpdated` mit `status: complete`, danach mehrere `executeScript`-Aufrufe mit `target: { tabId }`, `func` und beim Einfügen `args`. [S3] [S5] Die gelesenen MDN-Seiten beschreiben dieses Muster als unterstützt, sobald Tab-ID, Berechtigung und Host-Zugriff stimmen. Einen Firefox-Ausschluss für schon geladene Seiten nennen sie nicht.

Unterschiede, die MDN für dieses Einfügen nennt:

- Fehlt ein Teil der Host-Berechtigung, kann Firefox trotzdem ein Ergebnis liefern; Chrome führt dann nichts aus. [S20]
- Das Ergebnis muss in Firefox structured-cloneable sein, in Chrome JSON-serialisierbar. DOM-Knoten sind keines von beidem. Das Produkt gibt Booleans, Strings und einfache Objekte zurück. [S7] [S20]
- Ein Methoden-Kurzform-`func` scheitert; Firefox legt den Fehler in `InjectionResult.error`, Chrome nur in der Konsole des Ziel-Tabs. Das Produkt übergibt Funktionsausdrücke bzw. Arrow-Funktionen. [S3] [S20]
- Im Content-Script-Umfeld ist der globale Geltungsbereich in Firefox nicht strikt `window`. Getrennte Event-Handler je Welt fehlen; der zuletzt gesetzte `element.onclick` überschreibt Seite und andere Erweiterungen. MDN rät zu `addEventListener`. [S7]

Ob das synthetische `ClipboardEvent` und die `InputEvent`-Folge des Produkts die xterm-Seite in Firefox erreicht, haben die API-Quellen nicht geprüft. Das bleibt offen. [S3] [S7]

`tabs.query({ url })` braucht die Berechtigung `tabs` oder eine passende Host-Berechtigung. Das Produkt hat `tabs` und fragt Tabs mit `${clusterUrl}/*` ab. [S1] [S3] [S22] Firefox Desktop trägt `tabs`, `query`, `get`, `create`, `update` und `onUpdated` ab 45; die Berechtigung `tabs` ab 48. Ab Firefox 86 kann eine passende Host-Berechtigung die Berechtigung `tabs` für URL, Titel und Favicon ersetzen; in Firefox 85 und früher war `tabs` für `url` in `tabs.query()` nötig. [S16] [S23] [S31]

`tabs.remove()` erfüllt das Promise in Firefox nach `beforeunload`, in Chrome ohne dieses Warten. Die Optionsseite nutzt `tabs.getCurrent` und `tabs.remove`. [S7] [S7p]

## 4. Cookies und Host-Berechtigungen für die Session-Prüfung

`cookies.get()` und `cookies.getAll()` brauchen die Berechtigung `cookies` und Host-Berechtigungen für die betroffenen Sites. Fehlt die Host-Berechtigung für die URL, schlägt `cookies.get()` fehl. [S24] [S25] [S26]

Firefox Desktop trägt die Cookies-API ab 45, `get` und `getAll` ab 45, die Berechtigung `cookies` ab 48. [S16] [S27]

Firefox partitioniert Cookies. Ab Firefox 103 ist Dynamic Partitioning der Standard. `cookies.get()` und `cookies.getAll()` lesen ohne `partitionKey` unpartitionierten Speicher. First-Party-Isolation kann der Nutzer einschalten; dann müssen `get`, `set` und `remove` `firstPartyDomain` übergeben, sonst wird das Promise abgelehnt. Das Produkt übergibt weder `partitionKey` noch `firstPartyDomain`. [S4] [S24] [S25]

Ob `PVEAuthCookie` in Firefox im unpartitionierten Speicher der Top-Level-Seite liegt, sagen die gelesenen Quellen nicht. Die Session-Prüfung hat einen `fetch`-Fallback. [S4]

`host_permissions` gilt in Firefox ab Manifest V3, Kompatibilitätsboden Firefox 109. Bis Firefox 126 zeigte der Installationsdialog die Host-Berechtigungen einer Manifest-V3-Erweiterung nicht. Ab Firefox 127 erscheinen `host_permissions` und `content_scripts` im Dialog. Neue Host-Berechtigungen bei einem Update zeigt Firefox nicht; Bug 1893232 ist offen. Nutzer können Host-Berechtigungen nachträglich geben oder entziehen. [S28] [S29] [S56]

Chrome zeigt die Berechtigungen im Installationsdialog. [S28]

`https://*/*` ist ein Match-Pattern mit Schema `https`, Host `*` und Pfad `/*`. Firefox unterstützt in Match-Patterns keine Portnummer; MDN nennt Bug 1362809 und Bug 1468162. Bug 1362809 ist offen. Bug 1468162 ist unbestätigt und sagt, Ports in Match-Patterns träfen keine URLs. [S36] [S57] [S58] Das Produkt fordert zur Laufzeit `${parsed.origin}/*` an. `URL.origin` enthält einen Nicht-Standardport. Ob Firefox ein solches Muster mit Port 8006 als Host-Berechtigung annimmt, ist mit den gelesenen Seiten nicht entschieden. Das Manifest-Muster `https://*/*` selbst enthält keinen Port. [S1] [S3]

`permissions.request()` verlangt laut MDN, dass Origins in `optional_permissions` stehen, und nur aus einer Nutzeraktion. Die Manifest-V3-Seite `optional_host_permissions` beschreibt denselben Laufzeitweg für Host-Muster. `permissions.contains()` darf Host-Muster prüfen; ein breiteres gewährtes Muster deckt ein engeres. [S37] [S38] [S39] [S80] Das Manifest hat `host_permissions`, aber kein `optional_host_permissions`. [S1] Ob `permissions.request` für ein Origin unter dem bereits deklarierten `https://*/*` in Firefox zulässig ist, wenn der Nutzer die Host-Berechtigung entzogen hat, sagen die beiden MDN-Seiten nicht in einem Satz. Die Host-Seite sagt, die Erweiterung könne fehlende Host-Berechtigungen mit `permissions.request` nachfordern. Die Request-Seite bindet Origins an die Optional-Schlüssel. [S28] [S38]

## 5. Downloads und `downloads.open`

`downloads.download()` lädt eine URL. Eine Blob-URL aus `URL.createObjectURL()` ist auf der MDN-Seite als Download-Weg genannt; `revokeObjectURL` soll erst nach Abschluss des Downloads laufen. `saveAs: true` zeigt einen Dateidialog. `conflictAction` steuert Namenskonflikte. [S40]

Firefox Desktop trägt `downloads` und `download` ab 47, `downloads.open` ab 48, die Berechtigung `downloads` ab 48 und `downloads.open` ab 48. Firefox für Android trug `downloads` von 48 bis 79 und trägt sie laut Kompatibilitätsdaten danach nicht mehr. Safari trägt `downloads` nicht. [S16] [S41]

`downloads.open()` öffnet die Datei mit der zugeordneten Anwendung. MDN verlangt `downloads` und `downloads.open` und erlaubt den Aufruf nur im Handler einer Nutzeraktion. [S85] Die Firefox-Quelle setzt an `downloads.open` `requireUserInput: true` und die Berechtigung `downloads.open`. [S49]

Das Produkt ruft `chrome.downloads.open` im Listener von `chrome.downloads.onChanged` auf, nachdem der Download `complete` ist, nicht unmittelbar im Klick-Handler. [S3] Ob Firefox diesen späteren Listener noch als Nutzeraktion wertet, sagen MDN und die Schema-Stelle nicht. Das ist offen.

## 6. Storage, Windows, Optionsseite, Hintergrund, Add-on-ID

### 6.1 Storage

`storage.local` speichert JSON-fähige Werte asynchron und braucht die Berechtigung `storage`. Firefox Desktop trägt `storage`, `storage.local` und `storage.onChanged` ab 45. Die Berechtigung `storage` gilt ab 48. Das Produkt nutzt `storage.local` und `storage.onChanged`, nicht `storage.sync` und nicht `storage.session`. [S1] [S2] [S3] [S16] [S59] [S60]

Chrome begrenzt `storage.local` ohne `unlimitedStorage` auf 5 MB. Firefox unterwirft `storage.local` denselben Grenzen wie IndexedDB. [S61] Ob die gespeicherten Cluster- und Einstellungsdaten diese Grenzen erreichen, wurde nicht gemessen.

### 6.2 Windows

Firefox Desktop trägt `windows`, `get`, `getCurrent`, `create` und `update` ab 45. Firefox für Android trägt die Windows-API nicht. [S62] `windows.create` mit `type: "popup"` öffnet ein Fenster ohne normale Browser-UI. `left` und `top` galten für `popup` in Firefox 108 und früher nicht; ab Firefox 109 bestimmen sie die Lage. Das Produkt setzt `type: 'popup'`, `focused`, `width` und `height`, nicht `left` oder `top`. [S8p] [S63]

`windows.getCurrent()` liefert das Fenster des laufenden Skripts. Das Produkt unterscheidet `popup` und `normal`. [S3] [S62]

### 6.3 Optionsseite

`options_page` öffnet die Einstellungsseite in einem neuen Tab. Ist `options_ui` gesetzt, wird `options_page` ignoriert. Die Firefox-Quelle beschreibt `options_page` als Alias für `options_ui.page` und sagt, mit diesem Schlüssel öffne die Seite immer in einem neuen Tab. [S30] [S44]

Die Kompatibilitätsdaten setzen `options_page` für Firefox auf 126. Chrome steht dort mit `≤65`. [S64] Die MDN-Seite `options_page` enthält den Satz, in Firefox öffne sich die Seite beim Klick auf das Erweiterungssymbol. Derselbe Absatz sagt, die Art des Öffnens sei browserabhängig. Die Action-Seite sagt, ohne `default_popup` gehe der Klick an den Hintergrund. Das Produkt hat kein `default_popup` und öffnet die Optionsseite nicht über den Toolbar-Klick. Der Satz zum Symbolklick widerspricht der Action-Seite; massgeblich für den Toolbar-Klick ist die Action-Seite. [S30] [S32] [S1] [S2]

`runtime.openOptionsPage()` öffnet eine definierte Optionsseite. Firefox Desktop trägt die Methode ab 48. [S65] Im Produktcode der App-Dateien kommt `openOptionsPage` nicht vor. [S66]

### 6.4 Hintergrund: Service Worker und Event-Page

MDN: Chrome unterstützt `background.service_worker`. Firefox unterstützt `background.service_worker` nicht und verweist auf Bug 1573659. Firefox unterstützt `background.scripts` oder `background.page`, wenn `service_worker` fehlt oder das Service-Worker-Merkmal aus ist. Vor Firefox 120 startete die Hintergrundseite nicht, wenn `service_worker` gesetzt war. Ab Firefox 121 startet die Hintergrundseite, auch wenn `service_worker` zusätzlich gesetzt ist. Für beide Browser nennt MDN, `scripts` und `service_worker` gemeinsam zu setzen. [S17]

Die Extension-Workshop-Seite sagt: Manifest V3 ist in Firefox 109 allgemein verfügbar, nach einer Entwicklervorschau ab Firefox 101. Firefox nutzt Event-Pages, Chromium Service Worker. Nicht-persistente Hintergründe gibt es ab Firefox 106. [S18]

Bug 1573659 ist am 29.12.2026 offen, Status NEW, ohne Lösung. Bug 1860304 ist behoben in Firefox 121. [S67] [S68]

In `mozilla-central` ist `extensions.backgroundServiceWorker.enabled` in `StaticPrefList.yaml` `false`. `all.js` sperrt die Pref auf `false`, wenn `MOZ_WEBEXT_WEBIDL_ENABLED` nicht gesetzt ist. [S46] [S47] `Extension.sys.mjs` behandelt den Hintergrund nur dann als Worker, wenn `service_worker` gesetzt und die Pref an ist. [S45] `Schemas.sys.mjs` wirft, wenn Service Worker aus sind und `service_worker` die einzige Umgebung ist: «background.service_worker is currently disabled. Add background.scripts.» [S69] Das Schema beschreibt `background.type` als nur für `page` und `scripts`, nicht für `service_worker`. [S44]

Das Produktmanifest hat `service_worker` und `type: module`, aber kein `scripts` und kein `page`. [S1] Unter der Standard-Pref lädt dieser Hintergrund in Firefox deshalb nicht. Ob ein bestimmter Release-Build die Pref abweichend setzt, wurde nicht an einem installierten Firefox gemessen. MDN und die Kompatibilitätsdaten sagen unabhängig davon, Firefox trage `background.service_worker` nicht. [S17] [S31]

`background.type: module` gilt in Firefox ab 112. [S31] `background.js` importiert `lib/window-launcher.js`. [S2] Ohne startenden Hintergrund läuft dieser Import nicht.

Listener einer Event-Page müssen synchron auf oberster Ebene stehen. Das Produkt registriert `storage.onChanged` und `action.onClicked` auf oberster Ebene von `background.js`. Der Klickmodus wird asynchron aus `storage.local` gelesen; bis dahin gilt der Startwert `sidepanel`. [S2] [S70] Das ist eine beobachtete Eigenschaft des heutigen Hintergrunds, keine Firefox-Entscheidung.

### 6.5 `browser_specific_settings.gecko.id` und `strict_min_version`

Chrome ignoriert `browser_specific_settings`. [S71] Firefox braucht für signierte Manifest-V3-Erweiterungen eine ID in `browser_specific_settings.gecko.id`. AMO vergibt für Manifest V3 keine ID. Erlaubt sind eine E-Mail-ähnliche Zeichenkette oder eine GUID. [S71] [S72] Signierte Erweiterungen brauchen diese ID auch für die Installation aus einer XPI-Datei. Temporäres Laden über `about:debugging` kann ohne ID eine temporäre ID erzeugen. [S72]

`strict_min_version` verhindert Installation und Lauf unterhalb der genannten Gecko-Version. Fehlt der Schlüssel, gelten alle Versionen unter `strict_max_version`. MDN nennt als unterste Version, die noch Updates empfangen kann, 115.0 ESR oder 128.0 ohne ESR, wegen des abgelaufenen Wurzelzertifikats im März 2025. Das ist eine Signaturgrenze, kein API-Boden. [S71]

Für neue AMO-Einreichungen ab 3. November 2025 verlangt MDN zusätzlich `browser_specific_settings.gecko.data_collection_permissions`. Die Kompatibilitätsdaten setzen dieses Feld für Firefox auf 140. [S71] [S73] Das heutige Manifest enthält den ganzen Schlüssel `browser_specific_settings` nicht. [S1]

Ohne `gecko_android` ist die Erweiterung laut MDN nur für Desktop-Firefox verfügbar. [S71]

## 7. Genannte Firefox-Böden

Aktuelle Versionszeiger von Mozilla am 29.12.2026: Release 162.0.2, ESR 153.9.0esr, zusätzlich noch ESR 115 mit 115.47.0esr. [S74] Die Kompatibilitätsdaten unterscheiden ESR nicht als eigene Spalte. MDN unterscheidet ESR nur bei der Signaturgrenze 115.0. [S12] [S71]

| Merkmal | Firefox Desktop | Firefox für Android, falls die Quelle es trennt | ESR in der Quelle |
| --- | --- | --- | --- |
| Manifest V3 allgemein verfügbar | 109, Vorschau ab 101 [S18] | Workshop empfiehlt für Android MV2 [S35] | nicht getrennt |
| `host_permissions` | 109 [S29] | Spiegel [S29] | nicht getrennt |
| Host-Rechte im Installationsdialog | ab 127; bis 126 nicht angezeigt [S28] | nicht getrennt | nicht getrennt |
| `action` / `action.onClicked` | 109 [S34] | Spiegel [S34] | nicht getrennt |
| `scripting` / `executeScript` | 102 [S21] | Spiegel [S21] | nicht getrennt |
| `background.scripts` | 48 [S31] | Spiegel [S31] | nicht getrennt |
| `background.type` | 112 [S31] | Spiegel [S31] | nicht getrennt |
| `background.service_worker` | nicht unterstützt [S17] [S31] | Workshop: nicht unterstützt [S35] | nicht getrennt |
| Event-Pages | ab 106 [S18] | nicht getrennt | nicht getrennt |
| Hintergrund trotz gesetztem `service_worker`, wenn `scripts` existiert | ab 121 [S17] [S68] | nicht getrennt | nicht getrennt |
| `sidePanel` / `side_panel` | nicht unterstützt [S13] [S14] | nicht unterstützt [S13] [S14] | nicht getrennt |
| `sidebarAction` | 54, `open` ab 57 [S15] | nicht unterstützt [S15] | nicht getrennt |
| `sidebar_action` | 54 [S55] | nicht unterstützt [S55] | nicht getrennt |
| `cookies` / `cookies.get` | API 45, Berechtigung 48 [S16] [S27] | API 48 [S27] | nicht getrennt |
| Dynamic Partitioning Standard | ab 103 [S24] | nicht getrennt | nicht getrennt |
| `downloads` / `download` | 47 [S41] | 48 bis 79, danach entfernt [S41] | nicht getrennt |
| `downloads.open` | 48 [S41] | 48 bis 79 [S41] | nicht getrennt |
| `storage` / `storage.local` | 45 [S60] | 48 [S60] | nicht getrennt |
| `tabs` | 45, Berechtigung 48 [S16] [S23] | 54 [S23] | nicht getrennt |
| `windows` | 45 [S62] | nicht unterstützt [S62] | nicht getrennt |
| `options_page` | 126 [S64] | Spiegel [S64] | nicht getrennt |
| `browser_specific_settings` | 42 [S73] | Spiegel [S73] | Signaturgrenze MDN: 115.0 ESR [S71] |
| `data_collection_permissions` | 140 [S73] | 142 [S73] | nicht getrennt |
| Updates nur mit gültiger Signatur | — | — | 115.0 ESR oder 128.0 ohne ESR [S71] |

Ein Boden, ab dem das unveränderte Chrome-Manifest in Firefox Desktop liefe, folgt aus diesen Zahlen nicht. `sidePanel` und der alleinige Service-Worker-Hintergrund haben keinen Firefox-Boden. [S13] [S17] [S31]

## 8. Offene Unsicherheiten

- Ob Firefox ein Manifest mit unbekannter Berechtigung `sidePanel` und unbekanntem Schlüssel `side_panel` lädt und nur warnt. Die Schema-Stelle setzt `onError: warn`; ein Installationsversuch wurde nicht gemacht. [S44]
- Ob `https://*/*` in Firefox Hosts mit Port 8006 einschliesst. Belegt ist nur, dass Firefox eine Portnummer im Muster nicht unterstützt. [S36] [S58]
- Ob `permissions.request` ein Origin unter bereits deklariertem `host_permissions` ohne `optional_host_permissions` annimmt. [S28] [S38]
- Ob `PVEAuthCookie` für die heutige `cookies.get`-Abfrage in Firefox sichtbar ist, ohne `partitionKey` und `firstPartyDomain`. [S4] [S24]
- Ob das Einfügen per `ClipboardEvent` und `InputEvent` die Proxmox-xterm-Seite in Firefox erreicht. [S3] [S7]
- Ob `downloads.open` aus `downloads.onChanged` die Nutzeraktions-Pflicht erfüllt. [S3] [S49] [S85]
- Ob ein konkreter Firefox-Release-Build `extensions.backgroundServiceWorker.enabled` abweichend vom Quellstandard setzt. Gemessen wurde die Quelle, nicht ein installierter Browser. [S46] [S47]
- Die MDN-Seite `Browser_support_for_JavaScript_APIs` lieferte beim Abruf keine Tabellenzeilen im Text. Die Versionszahlen stammen deshalb aus den JSON-Dateien, die MDN als Quelle der Tabellen nennt. [S11] [S75]
- Searchfox lieferte für `sidePanel` unter `toolkit/components/extensions` eine HTML-Hülle ohne Trefferliste. Die Abwesenheit stützt sich auf BCD, die MDN-Schlüsselliste und die Schema-Dateien, nicht auf Searchfox. [S76]
- Die MDN-Unterseite `manifest.json/browser_specific_settings/gecko` antwortete mit HTTP 404. Die Angaben zu `id` und `strict_min_version` stammen von der Elternseite. [S71] [S77]
- Die beiden Sidebar-Seiten widersprechen sich bei der Seite: links oder rechts gegenüber links. [S8] [S9]

## Quellen

Abrufdatum aller URLs: 29.12.2026.

- [S1] Produktmanifest: `manifest.json` im Worktree `research/firefox-apis`, Commit `7c960fd`
- [S2] Produkthintergrund: `background.js`, derselbe Commit
- [S3] Produktoberfläche: `popup/popup.js`, derselbe Commit, Abschnitte Side-Panel-Knopf, Assisted Install, `openConsole`, `downloadSpiceFile`, `downloadTextFile`, `ensureHostPermission`
- [S4] Session-Prüfung: `lib/proxmox-api.js`, `checkSession`, derselbe Commit
- [S5] Konsolen-URL: `lib/proxmox-api.js`, `getConsoleUrl`, derselbe Commit
- [S6p] Settings-Backup-Download: `lib/settings-backup.js`, derselbe Commit
- [S7] MDN Chrome incompatibilities: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Chrome_incompatibilities
- [S7p] Optionsseite schliessen: `options/options.js`, `closeSettingsPage`, derselbe Commit
- [S8] MDN `sidebarAction`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/sidebarAction
- [S8p] Floating Window: `lib/window-launcher.js`, derselbe Commit
- [S9] MDN `sidebar_action`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/sidebar_action
- [S9p] Host-Berechtigung zur Laufzeit: `popup/popup.js` und `options/options.js`, `normalizeAndValidateHttpsUrl` und `ensureHostPermission`
- [S10] MDN `manifest.json` Schlüsselliste: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json
- [S11] MDN-Hinweis, Tabellen stammen aus browser-compat-data: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Chrome_incompatibilities
- [S12] browser-compat-data Paket: https://raw.githubusercontent.com/mdn/browser-compat-data/main/package.json und Commit https://api.github.com/repos/mdn/browser-compat-data/commits/main
- [S13] BCD `sidePanel`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/api/sidePanel.json
- [S14] BCD `side_panel`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/manifest/side_panel.json
- [S15] BCD `sidebarAction`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/api/sidebarAction.json
- [S16] MDN `permissions`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/permissions und BCD https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/manifest/permissions.json
- [S17] MDN `background`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background
- [S18] Firefox Extension Workshop, Manifest V3 migration guide: https://extensionworkshop.com/documentation/develop/manifest-v3-migration-guide/
- [S19] MDN `scripting`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting
- [S20] MDN `scripting.executeScript`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/executeScript
- [S21] BCD `scripting`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/api/scripting.json
- [S22] MDN `tabs.query`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs/query
- [S23] MDN `tabs`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs und BCD https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/api/tabs.json
- [S24] MDN `cookies`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/cookies
- [S25] MDN `cookies.get`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/cookies/get
- [S26] MDN `cookies.getAll`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/cookies/getAll
- [S27] BCD `cookies`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/api/cookies.json
- [S28] MDN `host_permissions`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/host_permissions
- [S29] BCD `host_permissions`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/manifest/host_permissions.json
- [S30] MDN `options_page`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/options_page
- [S31] BCD `background`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/manifest/background.json
- [S32] MDN `action`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/action
- [S33] MDN `action.onClicked`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/action/onClicked
- [S34] BCD `action`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/api/action.json
- [S35] Firefox Extension Workshop, Firefox für Android: https://extensionworkshop.com/documentation/develop/developing-extensions-for-firefox-for-android/
- [S36] MDN Match patterns: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Match_patterns
- [S37] MDN `permissions` API: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/permissions
- [S38] MDN `permissions.request`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/permissions/request
- [S39] MDN `permissions.contains`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/permissions/contains
- [S40] MDN `downloads.download`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/downloads/download
- [S41] BCD `downloads`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/api/downloads.json
- [S42] Firefox-Quellschema Sidebar: https://hg.mozilla.org/mozilla-central/raw-file/tip/browser/components/extensions/schemas/sidebar_action.json
- [S43] Firefox-Schemaverzeichnisse: https://hg.mozilla.org/mozilla-central/file/tip/toolkit/components/extensions/schemas und https://hg.mozilla.org/mozilla-central/file/tip/browser/components/extensions/schemas
- [S44] Firefox-Manifestschema: https://hg.mozilla.org/mozilla-central/raw-file/tip/toolkit/components/extensions/schemas/manifest.json
- [S45] Firefox `Extension.sys.mjs`: https://hg.mozilla.org/mozilla-central/raw-file/tip/toolkit/components/extensions/Extension.sys.mjs
- [S46] Firefox `StaticPrefList.yaml`, Pref `extensions.backgroundServiceWorker.enabled`: https://hg.mozilla.org/mozilla-central/raw-file/tip/modules/libpref/init/StaticPrefList.yaml
- [S47] Firefox `all.js`, Sperre derselben Pref: https://hg.mozilla.org/mozilla-central/raw-file/tip/modules/libpref/init/all.js
- [S48] BCD-Commit `ce49519efbe89cd13594acc5bef59bec2e48a550`: https://github.com/mdn/browser-compat-data/commit/ce49519efbe89cd13594acc5bef59bec2e48a550
- [S49] Firefox-Downloads-Schema, `downloads.open`: https://hg.mozilla.org/mozilla-central/raw-file/tip/toolkit/components/extensions/schemas/downloads.json
- [S50] MDN `API/sidePanel`, HTTP 404: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/sidePanel
- [S51] MDN `manifest.json/side_panel`, HTTP 404: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/side_panel
- [S52] mozilla-central Tip `cc7ae5449d188b37a4df5a109165553d996e8bc5`: https://hg.mozilla.org/mozilla-central/json-rev/tip
- [S53] MDN `sidebarAction.open`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/sidebarAction/open
- [S54] MDN `sidebarAction.toggle`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/sidebarAction/toggle
- [S55] BCD `sidebar_action`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/manifest/sidebar_action.json
- [S56] Mozilla Bug 1893232: https://bugzilla.mozilla.org/show_bug.cgi?id=1893232
- [S57] Mozilla Bug 1362809: https://bugzilla.mozilla.org/show_bug.cgi?id=1362809
- [S58] Mozilla Bug 1468162: https://bugzilla.mozilla.org/show_bug.cgi?id=1468162
- [S59] MDN `storage`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage
- [S60] BCD `storage`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/api/storage.json
- [S61] MDN `storage.local`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/local
- [S62] MDN `windows`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/windows und BCD https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/api/windows.json
- [S63] MDN `windows.create`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/windows/create
- [S64] BCD `options_page`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/manifest/options_page.json
- [S65] MDN `runtime.openOptionsPage`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/runtime/openOptionsPage und BCD https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/api/runtime.json
- [S66] Suche nach `openOptionsPage` in den App-Dateien des Worktrees, Commit `7c960fd`
- [S67] Mozilla Bug 1573659: https://bugzilla.mozilla.org/show_bug.cgi?id=1573659
- [S68] Mozilla Bug 1860304: https://bugzilla.mozilla.org/show_bug.cgi?id=1860304
- [S69] Firefox `Schemas.sys.mjs`, `checkRequiredManifestBackgroundKeys`: https://hg.mozilla.org/mozilla-central/raw-file/tip/toolkit/components/extensions/Schemas.sys.mjs
- [S70] MDN Background scripts: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Background_scripts
- [S71] MDN `browser_specific_settings`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings
- [S72] Firefox Extension Workshop, Add-on ID: https://extensionworkshop.com/documentation/develop/extensions-and-the-add-on-id/
- [S73] BCD `browser_specific_settings`: https://raw.githubusercontent.com/mdn/browser-compat-data/main/webextensions/manifest/browser_specific_settings.json
- [S74] Mozilla Produktversionen: https://product-details.mozilla.org/1.0/firefox_versions.json
- [S75] MDN Browser support for JavaScript APIs, Abruf ohne Tabelleninhalt: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Browser_support_for_JavaScript_APIs
- [S76] Searchfox-Suche `sidePanel`: https://searchfox.org/firefox-main/search?q=sidePanel&path=toolkit%2Fcomponents%2Fextensions
- [S77] MDN `browser_specific_settings/gecko`, HTTP 404: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings/gecko
- [S78] MDN `scripting.InjectionTarget`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/InjectionTarget
- [S79] MDN `tabs.get`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs/get
- [S80] MDN `optional_host_permissions`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/optional_host_permissions
- [S81] MDN `options_ui`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/options_ui
- [S82] Firefox Extension Workshop, Portierung von Chrome: https://extensionworkshop.com/documentation/develop/porting-a-google-chrome-extension/
- [S83] Firefox Extension Workshop, Signierung: https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/
- [S84] MDN `downloads`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/downloads
- [S85] MDN `downloads.open`: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/downloads/open
