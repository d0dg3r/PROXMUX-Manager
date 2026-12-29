# AMO-Listing: was addons.mozilla.org für Listing, ID und Datenschutz verlangt

Stand der Erhebung: 29.12.2026, Europe/Zurich.  
Frage: Was verlangt addons.mozilla.org, damit PROXMUX Manager dort als Firefox-Add-on gelistet werden kann?  
Umfang: nur Recherche. Kein Upload, kein Review, kein Listing-Text, keine Produktänderung. Der Befund entscheidet nichts.

Die Quellen sind am Ende nummeriert. Jede Aussage verweist auf die Quelle, die den Sachverhalt besitzt. Blogs und sekundäre Zusammenfassungen sind keine Autorität; der Community-Blog, auf den [S8] für den Rollout verweist, wurde deshalb nicht als Beleg verwendet.

Lokaler Ist-Stand bezieht sich auf diesen Worktree, Commit `7c960fd`, Manifest `1.3.0`. Er beschreibt nur, was heute im Repository steht.

## Kurzantwort

Damit eine Erweiterung in Release- und Beta-Firefox installierbar ist, muss Mozilla sie über addons.mozilla.org signieren. Für eine öffentliche Listung wählt der Entwickler den Kanal «listed». [S1] [S2] [S12]

Für Manifest V3 muss die Add-on-ID vor der Einreichung in `browser_specific_settings.gecko.id` stehen. AMO vergibt für MV3 keine ID. Dieselbe Manifest-Stelle muss seit dem 03.11.2025 bei neuen Einreichungen `data_collection_permissions` tragen, auch wenn die Erweiterung keine Daten erhebt: dann `required: ["none"]`. [S4] [S9] [S10]

Für den listed-Kanal verlangen API und `web-ext` bei der ersten Version Name, Summary, Kategorien je kompatibler Anwendung und eine Versionslizenz. [S14] [S15] Die Developer-Hub-Seite «Describe Add-on» nennt zusätzlich Add-on-URL, Description, Experimentell-Flag, Zahlungs-Flag, Supportangaben, Datenschutzrichtlinie bei Datenübertragung und Hinweise für Reviewer. [S3] Screenshots sind in der Workshop-Anleitung empfohlen; die Abschlussseite des Einreichungsflows formuliert sie als Möglichkeit, nicht als Pflicht der ersten Metadaten. [S6] [S40]

Längen, Kategoriezahl, Beschreibungsformat, Pflicht der Description und Screenshot-Masse widersprechen sich zwischen Extension Workshop, MDN und dem aktuellen `addons-server`-Code. Welche Regel der Live-Developer-Hub am 29.12.2026 durchsetzt, ist ohne angemeldete Einreichung nicht belegt. [S3] [S6] [S11] [S21] [S22] [S24] [S25]

Datenschutz: Das Listing muss sagen, was die Erweiterung tut und welche Informationen sie überträgt. Übertragung meint Daten, die ausserhalb der Erweiterung oder des lokalen Browsers behandelt werden. Nur nötige Berechtigungen sind erlaubt. Remote-Code ist verboten. Reviewer müssen den Code lesen können; bei Minify, Bundling oder Generierung braucht es Quellcode und reproduzierbare Build-Anleitung. Obfuscation ist verboten. [S5] [S7] [S8]

Unterschiede zum Chrome Web Store stehen nur dort, wo Mozilla- oder Chrome-Quellen sie selbst nennen: Namenslänge laut MDN, Summary-Länge, Screenshot-Pflicht und -Masse, locale Screenshots, Ignorieren von `browser_specific_settings` durch Chrome. [S4] [S11] [S32] [S33] [S34] [S35]

## 1. Signatur, Kanäle und Paket

Release- und Beta-Firefox installieren Erweiterungen erst nach Mozilla-Signatur. Die Signatur läuft über AMO, auch wenn die Datei später selbst verteilt wird. [S1] [S2] Alle Add-ons, listed und self-distributed, unterliegen der Add-on Distribution Agreement und den Add-on Policies. [S2] [S13]

Listed heisst öffentliche Listung auf AMO mit automatischen Updates. Unlisted heisst Signatur für Selbstverteilung; die Datei ist auf AMO nicht öffentlich installierbar. [S2] [S12] Dieses Ticket fragt nach der Listung auf AMO, also nach dem listed-Kanal. Selbstverteilung ist hier nur der Gegenkanal, den dieselben Quellen nennen.

Das Paket ist ein ZIP der Erweiterungsdateien selbst, nicht des Elternordners. [S19] Erlaubte Endungen laut Einreichungsseite: `.zip`, `.xpi`, `.crx`. Höchstgrösse 200 MB; darüber scheitert die Validierung. [S3] Der Code setzt `MAX_UPLOAD_SIZE = 200 * 1000 * 1000`. [S26] Dieselben drei Endungen stehen in `VALID_ADDON_FILE_EXTENSIONS`. [S22]

Nach dem Upload prüft der Validator. Warnungen, besonders zu Sicherheit oder Datenschutz, können das Review scheitern lassen; mit Warnungen allein kann die Einreichung weitergehen. Fehler blockieren den nächsten Schritt. [S3] Danach folgen kompatible Plattformen, die Frage nach Quellcode und die Listing-Angaben. [S3]

Die Signatur und Veröffentlichung kann bis zu 24 Stunden dauern, länger bei manueller Review. Jede Einreichung kann jederzeit manuell geprüft werden. [S2] [S40]

Für Updates muss die neue Version über die bestehende AMO-Seite hochgeladen werden, sonst behandelt AMO sie als neues Add-on. [S3]

Ein Mozilla-Konto ist nötig. [S3] [S13]

## 2. Listing-Felder, Längen, Sprachen, Kategorien

### 2.1 Was die Einreichung abfragt

Die Workshop-Seite «Submitting an add-on», Stand 10.05.2026, verlangt auf «Describe Add-on»: [S3]

- Name
- Add-on URL, automatisch aus dem Namen, eindeutig, änderbar
- Summary
- Description
- Flag «experimental»
- Flag für Zahlung, nicht-freie Dienste oder Software, oder zusätzliche Hardware
- bis zu 2 Firefox-Kategorien
- bis zu 2 Firefox-for-Android-Kategorien
- Support-E-Mail und Support-Website
- Lizenz
- Datenschutzrichtlinie, wenn Daten vom Gerät übertragen werden
- Notes for Reviewers, etwa Dummy-Login oder Quellcode-Hinweise

`web-ext sign` sagt für die erste listed-Version: Metadaten dürfen jedes Feld des Create-Requests enthalten; zwingend sind `categories`, `summary` und die `license` der Version. Übersetzte Felder brauchen mindestens eine Locale. [S14] Die Getting-started-Seite nennt für dieselbe erste Listung zwingend `categories` und `summary` und zeigt im Minimalbeispiel zusätzlich `version.license`. [S18] Die API-Dokumentation sagt: listed Create braucht Versions-`license`, Add-on-`name`, Add-on-`summary` und Kategorien für jede kompatible App. [S15]

`Addon.get_required_metadata` verlangt für ein Add-on mit listed-Version: Kategorien, Name, Summary und eine Lizenz der Version. Description, Screenshots, Supportangaben und Datenschutzrichtlinie stehen nicht in dieser Liste. Unlisted-Add-ons haben dort keine Pflichtmetadaten. [S21] `AddonMetadataValidator` prüft für listed denselben Satz: Name, Summary, Kategorien. Die Lizenz prüft `VersionLicenseValidator` separat. [S27]

Die Policy «No Surprises» verlangt eine leicht lesbare Beschreibung dessen, was das Add-on tut und welche Informationen es überträgt. [S7] Die Distribution Agreement verlangt wahre Angaben und die Offenlegung der nötigen Berechtigungen und Nutzerdaten, soweit die Policies das verlangen. [S13]

### 2.2 Name

MDN, Seite `name`, sagt mit dem Zusatz «as of February 2024»: addons.mozilla.org akzeptiert höchstens 45 Zeichen, der Chrome Web Store höchstens 75. Die Grenze gilt nicht für selbst gehostete Erweiterungen. [S11]

Das Modellfeld `name` hat `max_length=50`. [S21] `validate_addon_name` prüft Mozilla- und Firefox-Marken, keine 45-Zeichen-Grenze. Erlaubt ist das Muster «… for Firefox» bzw. «… for Mozilla». [S28] Die Policy verlangt bei «Firefox» im Namen das Muster « for Firefox». [S7]

Der Listen-Name darf vom Manifest-Namen abweichen; der Manifest-Name erscheint in Firefox. [S25]

Wenn der Schalter `content-optimization` aktiv ist, behandelt das Describe-Formular Name und Summary gemeinsam: je mindestens 2 Zeichen, zusammen höchstens 70 Zeichen in der Default-Locale. Andere Locales können beim Submit automatisch gekürzt werden. [S24] [S25] [S29] Ob der Schalter am 29.12.2026 auf AMO aktiv ist, wurde nicht geprüft. Die öffentliche Einreichungs-URL lieferte eine Challenge-Seite, kein Formular. [S41]

Öffentliche Listings am 29.12.2026 zeigen Namen und Summaries, die zusammen länger als 70 Zeichen sind, und Summaries nahe 250 Zeichen, etwa Multi-Account Containers mit 249 Zeichen Summary. [S39] Das belegt den heutigen öffentlichen Bestand. Es belegt nicht, welche Grenze ein neues Describe-Formular durchsetzt.

Lokaler Ist-Stand: `_locales/en` und `_locales/de` setzen `extName` auf «PROXMUX Manager», 15 Zeichen. [P3] [P4] Das liegt unter 45, unter 50 und, allein betrachtet, unter 70. Ob ein späterer Summary-Text zusammen mit dem Namen eine kombinierte Grenze einhält, ist keine Entscheidung dieses Tickets.

### 2.3 Summary

Die Workshop-Seite «Creating an appealing add-on listing», letzte Seitenangabe 18.03.2019, sagt: die Summary ist auf 250 Zeichen begrenzt; sie rät, kürzer zu bleiben. [S6]

Das Modellfeld `summary` ist `NoURLsField(max_length=250)`. [S21] Das Describe-Formular prüft die Summary mit `verify_no_urls`. [S24] Die gelesene API-Dokumentation nennt für `summary` keine URL-Regel. [S15] `validate_addon_summary` prüft die Summary, ohne in der gelesenen Funktion eine eigene URL-Regel zu nennen. [S28]

Dieselbe 250-Zeichen-Grenze steht nur auf der Workshop-Seite von 2019 und im Modell. Die Einreichungsseite von 2026 nennt keine Zeichenzahl. [S3] Bei aktivem `content-optimization` gilt im Describe-Formular die gemeinsame Grenze von 70 Zeichen für Name plus Summary, nicht die getrennte Summary-Grenze von 250. [S25] [S29]

Lokaler Ist-Stand, ohne daraus einen AMO-Text zu machen: die Chrome-Summary in `store/ONBOARDING.md` hat 142 Zeichen, die deutsche Kurzbeschreibung in `store/ONBOARDING_DE.md` 117 Zeichen. Beide liegen unter 250 und über einer allfälligen gemeinsamen 70-Zeichen-Grenze, sobald der Name dazukommt. Die Manifest-Beschreibungen haben 122 bzw. 123 Zeichen. [P5] [P6] [P3] [P4]

### 2.4 Description

Die Einreichungsseite nennt Description als Feld der Describe-Seite, ohne Länge und ohne das Wort «required». [S3] Die Workshop-Listing-Seite sagt, die Description sei praktisch nicht begrenzt, und nennt sowohl HTML-Formatierung als auch, weiter unten, ein begrenztes Markdown. Die Seite trägt das Datum 18.03.2019. [S6]

Die API sagt: Description kann etwas Markdown enthalten. [S15] Das Modell speichert `description` als `PurifiedMarkdownField` mit `max_length=15000`. [S21]

Im aktuellen Describe-Formular ist Description für Extensions Pflicht mit Mindestlänge 10, und der Hilfetext nennt Mindestlänge 10 und empfohlene Länge 250, nur wenn `content-optimization` aktiv ist und der Typ Extension ist. Sonst setzt das Formular `required = False` und entfernt die Mindestlänge. [S24] [S25] Die Abschlussseite des ersten Submits sagt, Description und Screenshots könnten die Listung attraktiver machen. [S40]

Ob Description für eine neue listed-Einreichung heute Pflicht ist, bleibt offen, weil Workshop-Text, API-Pflichtliste und formularabhängiger Code nicht dasselbe sagen.

### 2.5 Add-on-URL und Slug

Die URL wird aus dem Namen vorgeschlagen und muss eindeutig sein. [S3] Die API erlaubt im Slug Buchstaben, Ziffern, `-`, `_`, `~` und verbietet rein numerische Slugs. [S15] Das Modell begrenzt den Slug auf 30 Zeichen. [S21] Das Formular sagt zusätzlich: nur Buchstaben, Zahlen, Unterstriche und Bindestriche. [S25] Die beiden Zeichenmengen sind nicht identisch; `~` steht in der API, nicht im Formularhinweis.

### 2.6 Sprachen

Fast der gesamte Listing-Text, einschliesslich Name, lässt sich lokalisieren. Für jede unterstützte Sprache der Erweiterung soll eine lokalisierte Listung entstehen. Eine Default-Locale muss gesetzt sein. [S6] Übersetzte API-Felder sind Objekte aus Locale und Text. Fehlt eine Übersetzung, fällt die API auf die Default-Locale zurück. [S17] `web-ext` verlangt bei übersetzten Feldern mindestens eine Locale. [S14] Vor dem Wechsel der Default-Locale müssen Name, Summary und Description in der neuen Locale vorhanden sein. [S24]

Keine der gelesenen Quellen nennt eine geschlossene Pflichtliste von Sprachen. Die Default-Locale der Release Notes und eines eigenen Lizenztexts ist laut API fest `en-US`. [S15]

Lokaler Ist-Stand: die Erweiterung hat `_locales/en` und `_locales/de`, `default_locale` ist `en`. [P1] [P3] [P4]

### 2.7 Kategorien

Die Einreichungsseite und die Listing-Seite sagen: bis zu zwei Kategorien. Die Listing-Seite rät, die zweite Kategorie wegzulassen, wenn eine reicht. [S3] [S6]

Die öffentliche Kategorie-API und die Tabelle der API-Dokumentation nennen für Extensions diese Slugs: `alerts-updates`, `appearance`, `bookmarks`, `download-management`, `feeds-news-blogging`, `games-entertainment`, `language-support`, `photos-music-videos`, `privacy-security`, `search-tools`, `shopping`, `social-communication`, `tabs`, `web-development`, `other`. [S16] [S20] Dieselbe Extension-Liste kam am 29.12.2026 auch bei `app=android`. [S16]

`MAX_CATEGORIES = 3`. Das Kategorieformular und `CategoriesSerializerField` setzen diese Obergrenze. Die Kategorie `other` darf nicht mit einer weiteren Kategorie kombiniert werden. [S22] [S23] [S24] Das Describe-Template zeigt «up to {max_categories}». [S30] Die Workshop-Seiten sagen weiter «up to 2». [S3] [S6]

`CategoriesSerializerField` nimmt ein Dict nur noch für den Schlüssel `firefox` entgegen und kommentiert, die Android-Kategorien seien entfernt. [S23] Das Describe-Template vom gelesenen `master` enthält kein Android-Kategoriefeld. [S25] Die Einreichungsseite vom 10.05.2026 nennt trotzdem bis zu zwei Firefox-for-Android-Kategorien. [S3] Ob die Live-Oberfläche dieses Feld noch zeigt, ist offen.

Die Chrome-Store-Texte im Repository nennen «Developer Tools» und «Productivity» bzw. «Entwicklertools» und «Produktivität». [P5] [P6] Diese Namen kommen in der AMO-Extension-Liste nicht vor. [S16] Welche AMO-Kategorie passt, entscheidet dieses Ticket nicht.

### 2.8 Lizenz, Support, weitere Flags

Für die erste listed-Version ist eine Lizenz nötig. [S14] [S15] [S21] Nicht-Theme-Slugs umfassen unter anderem `MIT`, `MPL-2.0`, `Apache-2.0`, `GPL-3.0-only` und `all-rights-reserved`. [S31] Lokaler Ist-Stand: `LICENSE` ist die MIT-Lizenz, Copyright 2024 d0dg3r. [P7]

Support-E-Mail und Support-Website sind auf der Describe-Seite optional. Die Listing-Seite empfiehlt mindestens eine Support-E-Mail. [S3] [S6] Die Distribution Agreement verlangt angemessenen Support und erreichbare Supportangaben. [S13]

Experimentell und Zahlungspflicht sind Angaben der Describe-Seite. Listed Listings müssen offenlegen, wenn Zahlung für Funktionen nötig ist. [S3] [S7]

Tags: höchstens 10. [S22] [S15]

### 2.9 Icon

Die Listing-Seite von 2019 sagt: Icons in 32×32 und 64×64, PNG oder JPEG. [S6] Die API sagt: ein quadratisches JPEG oder PNG, empfohlen 128×128; AMO erzeugt 32, 64 und 128. Das Icon lässt sich nicht im Create-Aufruf setzen. [S15] Wenn `content-optimization` aktiv ist, verlangt der DevHub-Upload ein quadratisches Icon von mindestens 128 Pixeln. Ohne diesen Schalter prüft dieselbe Upload-Funktion PNG/JPG, Animation und Dateigrösse, nicht diese Mindestkante. [S29] Höchstgrösse laut Settings: 4 MiB. [S26]

Lokaler Ist-Stand: `store/proxmux_logo.png` ist 765×764, Palette, also nicht quadratisch. [P8] Ob und wie dieses Icon für AMO verwendet würde, entscheidet dieses Ticket nicht.

## 3. Add-on-ID und `browser_specific_settings` für Manifest V3

Jede signierte Erweiterung hat eine eindeutige ID. Firefox nutzt sie für Updates und für Speicher, der an die Erweiterung gebunden ist. [S4]

Für Manifest V3 muss die ID vor der Einreichung an AMO im Manifest stehen, online, mit `web-ext sign` oder über die Create-API. Fehlt sie bei Manifest V2, vergibt AMO die ID bei der Einreichung. Bei gesetzter ID prüft AMO die Eindeutigkeit. [S4] MDN: für das Signieren von MV3 ist `browser_specific_settings.gecko.id` erforderlich; AMO vergibt für MV3 keine ID. [S9] Die MV3-Migrationsliste wiederholt: die ID ist zum Veröffentlichen nötig und gehört nach `browser_specific_settings.gecko.id`; der alte Schlüssel `applications` heisst `browser_specific_settings`. [S10] `web-ext sign` verlangt dieselbe ID vor dem Signieren einer MV3-Erweiterung. [S18]

Format laut MDN: höchstens 80 Zeichen, empfohlen eine E-Mail-ähnliche Zeichenkette `^[a-zA-Z0-9-._]*@[a-zA-Z0-9-._]+$`, oder eine GUID in geschweiften Klammern. Eine echte E-Mail-Adresse kann Spam anziehen. [S9] Der Code akzeptiert GUID oder `something@host`, ohne die 80-Zeichen-Grenze in dem gelesenen Muster zu wiederholen, und reserviert unter anderem `@mozilla.org` und `@mozilla.com`. [S22]

`gecko` gilt für Desktop und, wenn aktiviert, für Android. Ohne `gecko_android` ist die Erweiterung nur für Desktop-Firefox bestimmt. Für Android ohne eigene Versionsgrenzen muss `gecko_android` ein leeres Objekt sein. [S9] `strict_min_version` und `strict_max_version` begrenzen die Firefox-Version. MDN nennt als unterste Version, die noch Updates empfangen kann, 115.0 ESR bzw. 128.0 ohne ESR, wegen des abgelaufenen Wurzelzertifikats. [S9] Welche Mindestversion PROXMUX tragen soll, gehört nicht zu diesem Ticket.

`update_url` ist für selbst verwaltete Updates, nicht für den normalen AMO-Updateweg. [S9] [S3]

Chrome ignoriert `browser_specific_settings`. Safari ignoriert die Unterschlüssel `gecko` und `gecko_android`. [S4] [S9]

Seit dem 03.11.2025 müssen neue Einreichungen `browser_specific_settings.gecko.data_collection_permissions` setzen. [S9] Details stehen in Abschnitt 4.

Lokaler Ist-Stand: `manifest.json` ist Manifest V3, Version 1.3.0, und enthält weder `browser_specific_settings` noch `gecko.id` noch `data_collection_permissions`. [P1]

## 4. Datenschutz, Berechtigungen und Datenerhebung

### 4.1 Was das Listing sagen muss

Nutzer müssen aus dem Listing erkennen, was die Erweiterung tut. Das Listing soll leicht lesbar beschreiben, was sie tut und welche Informationen sie überträgt. Unerwartete Funktionen müssen in der Description stehen, Opt-in sein und den Namen der Erweiterung nennen. [S7]

### 4.2 Definition der Datenübertragung

Die Policies und die FAQ definieren Datenübertragung als Daten, die erhoben, verwendet, übertragen, geteilt oder ausserhalb der Erweiterung oder des lokalen Browsers behandelt werden. Native Messaging fällt darunter. [S7] [S5] Dieselbe Definition wiederholt die Seite zum eingebauten Consent. [S8]

Übertragung ist auf das für die beschriebene Funktion Nötige zu beschränken. Zusätzliche Daten, die die Description nicht als nötig ausweist, sind verboten. Browserverlauf darf nur zur Hauptfunktion übertragen werden. Suchbegriffe der Erweiterung dürfen nicht an Dritte gehen. [S7]

Lokale, vom Nutzer ausgelöste Backups auf das eigene Dateisystem brauchen laut FAQ keinen ausdrücklichen Consent. Dieselbe Datei an einen entfernten Server zu senden, fällt unter die Consent-Regeln. [S5]

### 4.3 Datenschutzrichtlinie

Die Einreichungsseite: wenn Daten vom Gerät des Nutzers übertragen werden, ist eine Datenschutzrichtlinie nötig, die sagt, was gesendet und wie es verwendet wird. [S3] Das Describe-Formular wiederholt denselben Satz am Kontrollkästchen und nimmt den Text der Richtlinie entgegen. [S25] Die API speichert die Richtlinie als übersetzten Text unter `eula_policy`. [S15] Das Modell begrenzt `privacy_policy` auf 150000 Zeichen. [S21]

Die FAQ, Stand 04.08.2025: die Richtlinie muss nicht mehr auf AMO gehostet werden. Empfohlen ist ein Link auf der AMO-Listung. [S5]

Dagegen stehen zwei ältere bzw. anderslautende Workshop-Seiten:

- «Creating an appealing add-on listing», 18.03.2019: den Text der Datenschutzrichtlinie in die Listing-Angaben aufnehmen, auch wenn eine Kopie anderswo liegt. [S6]
- «Best practices for collecting user data consents», 12.03.2026: eine Datenschutzrichtlinie sei nicht erforderlich, aber hilfreich; listed Erweiterungen sollen die Richtlinie auf AMO hosten, unlisted selbst hosten. Dieselbe Seite sagt, sie ersetze die Policies nicht. [S42]

Diese drei Aussagen werden hier nicht aufgelöst. Offen bleibt, ob AMO heute den Richtlinientext, einen Link, beides oder bei fehlender Übertragung gar nichts verlangt.

Die Chrome-Policy verlangt eine Datenschutzrichtlinie mit Link im Developer Dashboard, wenn das Produkt Nutzerdaten behandelt. [S36] Das ist die Chrome-Regel, nicht die AMO-Regel.

### 4.4 Eingebauter Consent und `data_collection_permissions`

Firefox Desktop 140 und neuer sowie Firefox für Android 142 und neuer unterstützen den eingebauten Consent. Seit dem 03.11.2025 müssen alle neuen Erweiterungen dieses System nutzen und angeben, ob und welche Daten sie erheben oder übertragen, einschliesslich des Falls, dass sie keine erheben. Updates von Add-ons, die vor diesem Datum angelegt wurden, müssen das noch nicht, später aber schon. [S8] MDN: das Feld ist für neue Einreichungen an addons.mozilla.org ab dem 03.11.2025 Pflicht. [S9]

Die Taxonomie trennt persönliche Daten und technische bzw. Interaktionsdaten. Persönliche Typen sind unter anderem `personallyIdentifyingInfo`, `authenticationInfo`, `browsingActivity`, `websiteContent`, `websiteActivity`. `technicalAndInteraction` darf nur optional sein. Wer nichts erhebt, setzt `required: ["none"]`. Wer nur optionale Daten erhebt, muss ebenfalls `required: ["none"]` setzen. [S8] [S9]

Wer nur Firefox 140+ bzw. Android 142+ unterstützt und den eingebauten Consent nutzt, muss die Erhebung im Manifest wahrheitsgemäss angeben, auch wenn nichts erhoben wird. [S7] [S8] Wer ältere Firefox-Versionen zulässt und Daten erhebt, braucht dort eine eigene Consent-Oberfläche, oder schaltet die Erhebung für alte Versionen ab, oder setzt `strict_min_version` auf 140 bzw. 142. [S8] [S7]

Ob PROXMUX Daten im Sinne dieser Definition überträgt, und welche Taxonomie-Werte zuträfen, entscheidet dieses Ticket nicht. Festgehalten ist nur der lokale Text und der Manifest-Stand.

### 4.5 Berechtigungen

Erweiterungen dürfen nur die Berechtigungen anfordern, die sie zum Funktionieren brauchen. [S7] Sie müssen in sich geschlossen sein und dürfen keinen Remote-Code zur Ausführung laden. Daten, die entfernt übertragen werden, müssen verschlüsselt sein. [S7] Die Distribution Agreement verlangt die Offenlegung aller Sicherheitsberechtigungen und Nutzerdaten, die zum Funktionieren nötig sind, soweit die Policies das verlangen. [S13]

Keine der gelesenen AMO-Einreichungsseiten beschreibt ein Chrome-ähnliches Formular mit einer Begründung pro Berechtigung. Die Berechtigungen stehen im Manifest und erscheinen im Installationsprompt. [S8] [S9] Ein eigenes AMO-Begründungsfeld pro Permission wurde in den Primärquellen nicht gefunden.

Lokaler Ist-Stand Manifest: `storage`, `tabs`, `scripting`, `downloads`, `downloads.open`, `sidePanel`, `cookies`, Host `https://*/*`. [P1] `PRIVACY.md` nennt `storage`, `tabs`, `downloads`, `sidePanel` und Host-Permissions, nicht `scripting`, `cookies` und `downloads.open`. Die Datei spricht von einer Chrome Extension und sagt, es würden keine personenbezogenen Daten an eigene Server oder Dritte erhoben, gespeichert oder übertragen. Zugangsdaten lägen in `chrome.storage.local` und gingen nur an den eigenen Proxmox-Server. [P2] Ob dieser Text die AMO-Definition der Übertragung und die Taxonomie erfüllt, ist offen.

### 4.6 Weitere Policy-Punkte, die das Review sieht

Add-ons dürfen keinen Remote-Code ausführen. Nur Release-Versionen von Drittbibliotheken, unverändert. [S7] Links auf die verwendeten Release-Stände gehören in die Notes for Reviewers. Private Pakete müssen im Quellcodepaket liegen. [S43]

Nutzer-Skripte über die `userScripts`-API sind nur für User-Script-Manager erlaubt. [S7] [S10]

## 5. Screenshots

Die Workshop-Listing-Seite sagt: es gibt keine praktische Obergrenze für die Zahl der Screenshots; jede Aufnahme soll eine Kernfunktion zeigen. Es gibt nur einen Satz Screenshots; die Beschriftungen lassen sich lokalisieren. Annotationen sind erlaubt, Text soll nicht auf dem Bild stehen, sondern in der Beschreibung. Empfohlen sind 1280×800 Pixel als maximale Anzeigegrösse, sonst das Verhältnis 1.6:1. Die Reihenfolge lässt sich ändern. [S6]

Die API legt Previews per Multipart an. `caption` ist ein eigener, übersetzbarer Aufruf. Themes bekommen nur generierte Previews. [S15] Das Modell begrenzt die Caption auf 280 Zeichen. [S21] API-Upload und DevHub-Upload akzeptieren PNG oder JPEG, keine Animation, höchstens 4 MiB. [S23] [S26] [S29]

`ADDON_PREVIEW_SIZES` nennt Minimum 1000×750, Thumbnail 533×400 und volle Darstellung 2400×1800. 1000×750 ist 4:3, nicht 1.6:1. [S22] Der DevHub-Upload setzt Mindestmass 1000×750 und genau das Verhältnis 4:3 nur, wenn `content-optimization` aktiv ist. [S29] Der API-`PreviewSerializer` prüft in der gelesenen Stelle Format über `ImageField`, nicht dieses Mindestmass und nicht das Verhältnis. [S23] Ob ein API-Upload unterhalb 1000×750 oder im Verhältnis 1.6:1 heute abgelehnt wird, ist damit nicht belegt.

Die Einreichungs-Abschlussseite behandelt Screenshots als Mittel, die Listung attraktiver zu machen. [S40] `get_required_metadata` enthält keine Screenshots. [S21] Die Workshop-Einreichungsseite listet Screenshots nicht unter den Describe-Feldern. [S3]

Öffentliche AMO-Einträge am 29.12.2026 liefern weiter Vorschaubilder 1280×800, darunter Bitwarden mit `last_updated` am selben Tag, und auch andere Masse wie 1011×758 oder 2400×1500. [S39] Das zeigt, welche Masse öffentliche Listings tragen. Es zeigt nicht, welche Masse ein neuer Upload heute annehmen muss.

Chrome verlangt mindestens einen Screenshot, höchstens fünf, genau 1280×800 oder 640×400, und erlaubt locale-spezifische Screenshots. [S33] [S34] [S35] AMO beschreibt einen Satz mit lokalisierbaren Beschriftungen, nicht locale-spezifische Bildsätze. [S6]

Lokaler Ist-Stand: fünf PNG-Dateien `store/screenshot_0{1-5}_*_1280x800.png`, je 1280×800, RGB. Das Ticket verbietet, sie neu zu gestalten. [P8] Ob diese Dateien für AMO unverändert taugen, hängt an der offenen Frage, ob 1280×800 und 1.6:1 beim Upload akzeptiert werden.

Was auf einem Screenshot zu sehen sein darf, sagen die gelesenen Mozilla-Quellen nur so: die Aufnahme soll eine Kernfunktion zeigen; Text gehört möglichst nicht ins Bild. [S6] Eine weitergehende Inhaltsregel zu fremden Oberflächen wurde nicht gefunden.

## 6. Review-Hinweise, Quellcode, was ein Reviewer sehen muss

Reviewer prüfen Code und machen einen einfachen Funktionstest. Der Autor muss Testinformationen liefern und, wenn ein Konto nötig ist, Testzugangsdaten. [S7] Die Einreichungsseite nennt als Beispiele für Notes for Reviewers Dummy-Login und Quellcode-Hinweise. [S3] Die API nennt `approval_notes` als Hinweise, die nur Mozilla sieht; das Feld ist für Reviewer und für Autoren der Erweiterung sichtbar. [S15] Das Describe-Formular sagt: die Hinweise sehen nur der Entwickler und die Reviewer. [S25]

Reviewer müssen den Code lesen und den Build nachvollziehen können. Wenn sie das nicht können, kann die Einreichung abgelehnt werden. [S37] [S1]

Quellcode ist hochzuladen, wenn der ausgelieferte Code durch Minifier, Bundler wie webpack oder browserify, Template-Engines oder ein anderes Werkzeug erzeugt wurde, das Dateien vorverarbeitet. Der Reviewer baut aus dem Quellcode und vergleicht per Diff; es darf keinen Unterschied geben. Werkzeuge müssen quelloffen und lokal lauffähig sein. Bei npm oder yarn gehört die Lockdatei dazu. Die Anleitung nennt Betriebssystem, Werkzeugversionen und alle Befehle. Quellcode hängt an jeder betroffenen Version. Höchstgrösse 200 MB. Eingereichter Quellcode ist nur für Admin-Reviewer sichtbar. [S37] [S7]

Wenn keine Build-Umgebung angegeben ist, nennt die Quellcode-Seite diese Default-Umgebung: Ubuntu 24.04.4 LTS, ARM64, 10 GB RAM, 6 vCPU, Node 24.14.0, npm 11.9.0, 35 GB Platte. Abweichungen gehören in die README. [S37] Dieselbe Seite trägt «Last update: kewisch Jun 10, 2019», obwohl der Umgebungstext neuere Versionen nennt. Welcher Teil der Seite wann zuletzt inhaltlich geändert wurde, ist aus der Fusszeile nicht ablesbar.

Obfuscation ist verboten, listed und unlisted. Minify zur Verkleinerung ist erlaubt, wenn der Quellcode mitkommt. Externe Ressourcen dürfen die Logik nicht verdecken. [S37] [S7]

Drittbibliotheken: Links auf die konkrete Release-Datei, nicht auf `master`, nicht auf ein CDN. Nur Release-Versionen. [S43] [S7]

Lokaler Ist-Stand, ohne Review-Entscheid: die Erweiterungs-Skripte unter `background.js`, `lib/`, `popup/` und `options/` sind getrennte JavaScript-Dateien, keine einzelne Bundle-Datei. Einzelne Zeilen in `popup/popup.js` sind lang, weil sie SVG-Markup enthalten. `package.json` enthält nur Playwright als Dev-Abhängigkeit. Ob ein Reviewer trotzdem Quellcode oder Hinweise verlangt, hängt am konkreten Paket und am Review, nicht an diesem Inventar. [P9]

## 7. Unterschiede zum Chrome-Web-Store-Listing

Nur Unterschiede, die eine Mozilla- oder Chrome-Quelle selbst nennt.

| Thema | Mozilla-Quelle | Chrome-Quelle |
| --- | --- | --- |
| Name | MDN: AMO höchstens 45 Zeichen, Stand Februar 2024; Chrome Web Store höchstens 75. [S11] | Die gelesenen Chrome-Listing-Seiten nennen keine Namenslänge. [S33] [S34] [S35] |
| Summary | Workshop: Summary höchstens 250 Zeichen. [S6] | Summary höchstens 132 Zeichen, Klartext. [S33] |
| Manifest-`description` | MDN: in Chromium höchstens 132 Zeichen; andere Browser können abweichen. Das ist das Manifest-Feld, nicht die AMO-Listing-Description. [S38] | Dieselbe Chromium-Grenze steht auf MDN, nicht auf den gelesenen Chrome-Store-Seiten. [S38] |
| Screenshots | Workshop: keine praktische Zahlgrenze, ein Satz, Beschriftungen lokalisierbar, Empfehlung 1280×800 bzw. 1.6:1. [S6] | Mindestens ein Screenshot, höchstens fünf; 1280×800 oder 640×400; locale Screenshots erlaubt. Fehlen Icon oder Screenshots, wird die Einreichung abgelehnt. [S32] [S33] [S34] [S35] |
| Icon | Listing-Seite: 32 und 64. API: quadratisch, empfohlen 128. [S6] [S15] | Store-Icon 128×128, im ZIP der Erweiterung. [S34] [S35] |
| `browser_specific_settings` | Firefox braucht für MV3 die ID in diesem Schlüssel. [S4] [S9] | MDN: Chrome nutzt den Schlüssel nicht und ignoriert ihn. [S9] |
| Datenschutzrichtlinie | Pflicht, wenn Daten vom Gerät übertragen werden; Hosting auf AMO laut FAQ nicht mehr verlangt. [S3] [S5] | Link im Dashboard-Feld, wenn das Produkt Nutzerdaten behandelt. [S36] |
| Kategorie | AMO-Extension-Kategorien sind eine eigene Liste. [S16] | Die Chrome-Quellen nennen eine primäre Kategorie, nicht die AMO-Namen. [S35] |

Promo-Kacheln des Chrome Web Store, 440×280 und 1400×560, beschreiben die Chrome-Quellen. [S33] [S34] Die gelesenen AMO-Listing-Quellen nennen diese Chrome-Kacheln nicht.

Lokaler Ist-Stand: README, Architektur, Store-Onboarding und `PRIVACY.md` beschreiben eine Chrome-Erweiterung und den Chrome Web Store. [P2] [P5] [P10] [P11]

## 8. Lokaler Ist-Stand, ohne Folgerung für den Listing-Text

- Manifest V3, Name aus `__MSG_extName__`, keine `browser_specific_settings`. [P1]
- README-Titel «PROXMUX Manager Chrome Extension», Installation über den Chrome Web Store. [P10]
- `PRIVACY.md`, Stand 7. März 2026, spricht von der Chrome Extension. [P2]
- Store-Onboarding ist für den Chrome Web Store geschrieben. [P5]
- Fünf Screenshots 1280×800. [P8]
- Lizenz MIT. [P7]

Diese Punkte sind Inventar. Sie sind keine Aussage, welcher Text, welche Kategorie, welche ID oder welche Datenschutzangabe später eingereicht wird.

## 9. Offene Unsicherheiten

1. Namenslänge: MDN 45 seit Februar 2024, Modell 50, und bei aktivem `content-optimization` Name plus Summary zusammen 70. Welche Grenze ein neues Describe-Formular durchsetzt, ist unverifiziert. [S11] [S21] [S25]
2. Summary: Workshop und Modell 250, Formular bei `content-optimization` die gemeinsame 70. Live-Zustand des Schalters unbekannt. [S6] [S21] [S29]
3. Description: Workshop und API nennen keine Pflichtlänge; das Formular macht sie nur unter `content-optimization` zur Pflicht mit mindestens 10 Zeichen. Markdown gegen HTML bleibt zwischen den Workshop-Absätzen und der API uneinheitlich. [S3] [S6] [S15] [S24]
4. Kategorien: Workshop «bis zu 2», Code `MAX_CATEGORIES = 3`. Android-Kategorien stehen auf der Einreichungsseite von 2026, nicht im gelesenen Describe-Template und nicht mehr im Kategorie-Serializer. [S3] [S22] [S23] [S25]
5. Screenshot-Upload: Workshop empfiehlt 1280×800 und 1.6:1. Der DevHub erzwingt 1000×750 und 4:3 nur bei `content-optimization`. Öffentliche Listings tragen weiter 1280×800. Ob ein neuer Upload von 1280×800 angenommen wird, wurde nicht eingereicht und nicht im angemeldeten Hub gesehen. [S6] [S29] [S39]
6. Ob Screenshots für die erste Veröffentlichung Pflicht sind: die Pflichtmetadaten enthalten sie nicht; Chrome verlangt mindestens einen. [S21] [S32]
7. Datenschutzrichtlinie: Einreichung und Formular verlangen den Text bei Datenübertragung; die FAQ sagt, Hosting auf AMO sei nicht mehr nötig; die Best-Practice-Seite sagt, die Richtlinie sei nicht erforderlich und listed Richtlinien sollten auf AMO liegen. [S3] [S5] [S42]
8. Ob die lokale Kommunikation mit dem vom Nutzer konfigurierten Proxmox-Host «Datenübertragung» im Sinn der Policy ist, und welche `data_collection_permissions` zuträfen, ist nicht entschieden. [S7] [S8] [P2]
9. Die Quellcode-Seite trägt ein Änderungsdatum von 2019 und zugleich eine Review-Umgebung mit Ubuntu 24.04 und Node 24. [S37]
10. Der Community-Blog, den [S8] für den Rollout nach dem 03.11.2025 nennt, wurde nicht als Quelle verwendet. Ob nach diesem Datum weitere, nur dort beschriebene Fristen gelten, ist deshalb offen.
11. Die Live-Developer-Hub-Formulare wurden nicht bedient. Die öffentliche Submit-URL antwortete mit einer Challenge. [S41]
12. `addons-server` wurde gegen den Commit `e35b703540c8a9decaa104ac0e767e2e4a991fc2` gelesen. Ein früherer Abruf am selben Tag hatte `6b8469b1f6eb7eef3ba012e9ad030e5c749825d4` als HEAD; die hier zitierten Dateien waren in beiden Commits gleich. Die API-Dokumentation sagt selbst, die API sei nicht eingefroren. [S15] [S44]

## Quellen

Abrufdatum aller URLs: 29.12.2026.

- [S1] https://extensionworkshop.com/documentation/publish/ — Signatur, Policies, Quellcode bei Minify oder Bundle. Seitenangabe: Nanush7, 14.05.2024.
- [S2] https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/ — listed und unlisted, Review bis 24 Stunden oder länger. Seitenangabe: dotproto, 21.08.2024.
- [S3] https://extensionworkshop.com/documentation/publish/submitting-an-add-on/ — Paket, 200 MB, Describe-Felder, Datenschutzrichtlinie bei Übertragung, Notes for Reviewers. Seitenangabe: robbycbennett, 10.05.2026.
- [S4] https://extensionworkshop.com/documentation/develop/extensions-and-the-add-on-id/ — MV3-ID vor AMO-Einreichung; Chrome ignoriert `browser_specific_settings`. Seitenangabe: Rob--W, 05.01.2026.
- [S5] https://extensionworkshop.com/documentation/publish/add-on-policies-faq/ — Definition Datenübertragung, Datenschutzrichtlinie nicht mehr zwingend auf AMO. Seitenangabe: wagnerand, 04.08.2025.
- [S6] https://extensionworkshop.com/documentation/develop/create-an-appealing-listing/ — Summary 250, Screenshots, Sprachen, zwei Kategorien, Markdown und HTML. Seitenangabe: rebloor, 18.03.2019.
- [S7] https://extensionworkshop.com/documentation/publish/add-on-policies/ — No Surprises, Review-Zugang, Quellcode, Berechtigungen, Datenübertragung, Consent. Seitenangabe: awagner, 01.12.2026.
- [S8] https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/ — eingebauter Consent, Pflicht für neue Erweiterungen ab 03.11.2025, Taxonomie, `none`. Seitenangabe: rebloor, 18.10.2026. Der dort verlinkte Community-Blog wurde nicht verwendet.
- [S9] https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings — MV3-ID, ID-Format, `data_collection_permissions`, `gecko_android`, Chrome ignoriert den Schlüssel.
- [S10] https://extensionworkshop.com/documentation/develop/manifest-v3-migration-guide/ — ID in `browser_specific_settings.gecko.id` zum Veröffentlichen. Seitenangabe: rebloor, 03.03.2023.
- [S11] https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/name — AMO 45, Chrome Web Store 75, Zusatz «as of February 2024».
- [S12] https://extensionworkshop.com/documentation/publish/self-distribution/ — Selbstverteilung als Gegenkanal. Seitenangabe: mryanmurphy, 12.09.2022.
- [S13] https://extensionworkshop.com/documentation/publish/firefox-add-on-distribution-agreement/ — gültig ab 01.12.2026; Offenlegung von Berechtigungen und Nutzerdaten; Mozilla darf Screenshots und Metadaten ändern. Seitenangabe: awagner, 01.12.2026.
- [S14] https://extensionworkshop.com/documentation/develop/web-ext-command-reference/ — listed-Metadaten: `categories`, `summary`, Versionslizenz; `approval_notes`.
- [S15] https://mozilla.github.io/addons-server/topics/api/addons.html — Create-Pflichtfelder, Slug, Description-Markdown, Previews, Icon, `approval_notes`, `eula_policy`. Die Seite sagt, die API sei nicht eingefroren.
- [S16] https://addons.mozilla.org/api/v5/addons/categories/?type=extension und dieselbe Abfrage mit `app=firefox` bzw. `app=android` — öffentliche Kategorieliste am 29.12.2026.
- [S17] https://mozilla.github.io/addons-server/topics/api/overview.html#translated-fields — übersetzte Felder und Locale-Fallback.
- [S18] https://extensionworkshop.com/documentation/develop/getting-started-with-web-ext/ — MV3-ID vor `web-ext sign`; Metadaten `categories` und `summary`. Seitenangabe: inan-hira, 25.09.2025.
- [S19] https://extensionworkshop.com/documentation/publish/package-your-extension/ — ZIP der Dateien, nicht des Ordners. Seitenangabe: Rob--W, 27.04.2021.
- [S20] https://mozilla.github.io/addons-server/topics/api/categories.html — Kategorie-Tabelle.
- [S21] https://raw.githubusercontent.com/mozilla/addons-server/e35b703540c8a9decaa104ac0e767e2e4a991fc2/src/olympia/addons/models.py — Feldlängen und `get_required_metadata`.
- [S22] https://raw.githubusercontent.com/mozilla/addons-server/e35b703540c8a9decaa104ac0e767e2e4a991fc2/src/olympia/constants/base.py — `MAX_CATEGORIES`, `MAX_TAGS`, Preview- und Icon-Masse, GUID-Muster, Upload-Endungen.
- [S23] https://raw.githubusercontent.com/mozilla/addons-server/e35b703540c8a9decaa104ac0e767e2e4a991fc2/src/olympia/addons/fields.py und `.../addons/serializers.py` — Kategoriegrenze, `other`, Preview-`ImageField` ohne Massprüfung in dieser Klasse.
- [S24] https://raw.githubusercontent.com/mozilla/addons-server/e35b703540c8a9decaa104ac0e767e2e4a991fc2/src/olympia/devhub/forms.py — Describe-Formulare, Kategorieformular, Description-Pflicht abhängig von `content-optimization`.
- [S25] https://raw.githubusercontent.com/mozilla/addons-server/e35b703540c8a9decaa104ac0e767e2e4a991fc2/src/olympia/devhub/templates/devhub/addons/submit/describe.html — Describe-Oberfläche, gemeinsame 70-Zeichen-Grenze bei aktivem Schalter, Datenschutz-Checkbox, Notes to Reviewer.
- [S26] https://raw.githubusercontent.com/mozilla/addons-server/e35b703540c8a9decaa104ac0e767e2e4a991fc2/src/olympia/lib/settings_base.py — `MAX_IMAGE_UPLOAD_SIZE`, `MAX_UPLOAD_SIZE`.
- [S27] https://raw.githubusercontent.com/mozilla/addons-server/e35b703540c8a9decaa104ac0e767e2e4a991fc2/src/olympia/addons/validators.py — `AddonMetadataValidator`, Lizenzpflicht listed, Summary- und Namensvalidatoren ohne eigene Längenzahl.
- [S28] https://raw.githubusercontent.com/mozilla/addons-server/e35b703540c8a9decaa104ac0e767e2e4a991fc2/src/olympia/addons/utils.py — `validate_addon_name` mit Markenprüfung; `validate_addon_summary` ohne eigene URL- oder Längenregel in der gelesenen Funktion.
- [S29] https://raw.githubusercontent.com/mozilla/addons-server/e35b703540c8a9decaa104ac0e767e2e4a991fc2/src/olympia/devhub/views.py — Wahl des Describe-Formulars im Submit-Flow mit `should_auto_crop=True` und Bildprüfung, abhängig von `waffle.switch` `content-optimization`.
- [S30] https://raw.githubusercontent.com/mozilla/addons-server/e35b703540c8a9decaa104ac0e767e2e4a991fc2/src/olympia/devhub/templates/devhub/includes/macros.html — «Select up to {max_categories} categories».
- [S31] https://mozilla.github.io/addons-server/topics/api/licenses.html — Lizenz-Slugs, darunter `MIT`.
- [S32] https://developer.chrome.com/docs/webstore/program-policies/listing-requirements — fehlende Description, fehlendes Icon oder fehlende Screenshots führen zur Ablehnung. Stand 10.07.2024.
- [S33] https://developer.chrome.com/docs/webstore/best-listing — Summary 132, Screenshots mindestens einer, höchstens fünf, 1280×800 oder 640×400. Stand 02.08.2024.
- [S34] https://developer.chrome.com/docs/webstore/images — Icon und mindestens ein Screenshot Pflicht, höchstens fünf. Stand 11.06.2018.
- [S35] https://developer.chrome.com/docs/webstore/cws-dashboard-listing — Icon 128×128, Screenshots, locale Screenshots, primäre Kategorie. Stand 07.12.2020.
- [S36] https://developer.chrome.com/docs/webstore/program-policies/privacy — Datenschutzrichtlinie und Dashboard-Link, wenn Nutzerdaten behandelt werden. Stand 01.11.2022.
- [S37] https://extensionworkshop.com/documentation/publish/source-code-submission/ — wann Quellcode nötig ist, Diff, Default-Umgebung, Obfuscation. Seitenangabe: kewisch, 10.06.2019.
- [S38] https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/description — Chromium-Manifestbeschreibung bis 132 Zeichen.
- [S39] Öffentliche Detail-API, Abruf 29.12.2026: https://addons.mozilla.org/api/v5/addons/addon/bitwarden-password-manager/?lang=en-US , ebenso `ublock-origin`, `darkreader`, `multi-account-containers`, `privacy-badger17`, `tabliss`. Beobachtung von Name-, Summary-Länge und `previews[].image_size`, kein Formularnachweis.
- [S40] https://raw.githubusercontent.com/mozilla/addons-server/e35b703540c8a9decaa104ac0e767e2e4a991fc2/src/olympia/devhub/templates/devhub/addons/submit/done.html — Abschlussseite: Description und Screenshots als Möglichkeit; Veröffentlichung bis 24 Stunden oder länger.
- [S41] https://addons.mozilla.org/en-US/developers/addon/submit/distribution — am 29.12.2026 ohne Anmeldung nur Challenge-HTML, kein Describe-Formular.
- [S42] https://extensionworkshop.com/documentation/develop/best-practices-for-collecting-user-data-consents/ — Datenschutzrichtlinie «not required», Hosting-Satz für listed. Seitenangabe: rebloor, 12.03.2026.
- [S43] https://extensionworkshop.com/documentation/publish/third-party-library-usage/ — Links auf Release-Stände in Notes for Reviewers. Seitenangabe: wesinator, 17.10.2022.
- [S44] `git ls-remote https://github.com/mozilla/addons-server.git HEAD` am 29.12.2026 ergab zuletzt `e35b703540c8a9decaa104ac0e767e2e4a991fc2`. Die Rohdateien unter [S21] bis [S30], [S40] und [S45] wurden gegen diesen Commit gelesen und mit dem früheren HEAD `6b8469b1f6eb7eef3ba012e9ad030e5c749825d4` verglichen; die zitierten Dateien waren gleich.
- [S45] https://raw.githubusercontent.com/mozilla/addons-server/e35b703540c8a9decaa104ac0e767e2e4a991fc2/src/olympia/devhub/templates/devhub/addons/submit/source.html — Reviewer müssen Code lesen und nachbauen; Quellcode nur bei Generator, Minifier, Bundler, Template-Engine oder vergleichbarer Verarbeitung.

## Lokale Dateien

- [P1] `manifest.json`, Worktree `research/amo-listing`, Basis `7c960fd`.
- [P2] `PRIVACY.md`.
- [P3] `_locales/en/messages.json`.
- [P4] `_locales/de/messages.json`.
- [P5] `store/ONBOARDING.md`.
- [P6] `store/ONBOARDING_DE.md` und `store/CWS_DESCRIPTION_DE.txt`.
- [P7] `LICENSE`.
- [P8] `store/screenshot_01_multi_cluster_1280x800.png` bis `store/screenshot_05_settings_backup_1280x800.png`, gemessen 1280×800 RGB; `store/proxmux_logo.png`, gemessen 765×764.
- [P9] `package.json` und die Erweiterungs-Skripte `background.js`, `lib/*.js`, `popup/popup.js`, `options/options.js`.
- [P10] `README.md`.
- [P11] `docs/architecture.md`.
