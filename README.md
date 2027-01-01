# Bildraum 7.1

Deine Bilder. Sonst nichts.

[App öffnen](https://jnhell.github.io/Bildraum/)

Bildraum ist eine installierbare, serverlose Progressive Web App für lokale Fotos und Google Drive. Die App hat kein eigenes Backend.

## Benutzung

- Über Album erstellen einzelne Bilder, einen lokalen Ordner oder Google Drive auswählen.
- Alben über das Dreipunktmenü umbenennen, in eigene Bibliotheksordner verschieben oder entfernen. Diese Namen und Gruppen sind lokale Organisationsdaten und werden in der manuellen JSON-Sicherung mitgeführt. Ein Anzeigename in Bildraum ändert den Quellordner nicht. Über „Ordner in Google Drive umbenennen“ kann der tatsächliche Drive-Ordner nach bewusster Bestätigung und mit entsprechender Google-Berechtigung umbenannt werden. Originalbilder und Ordnerinhalte werden dabei nicht verändert oder verschoben.
- Einzelbild-Alben behalten ihre gespeicherten Vorschauen; nach einem Neustart können Originaldateien eine erneute Auswahl erfordern.
- Die Galerie als Masonry-Grid, einspaltig oder in der Detailansicht betrachten.
- In der Detailansicht wischen, zum Bewerten oder Taggen auf das Bild tippen, zum Vergrößern zoomen.
- Tags gehören zum jeweiligen Ordner. Sortierung und Filter stehen in den Einstellungen zur Verfügung.
- Drive-Ordner können ausdrücklich für die Offline-Nutzung in Bildschirmqualität gespeichert werden.
- Automatische Updates werden auf der unbenutzten Startseite vorbereitet. Die manuelle Update-Funktion bleibt verfügbar.

## Daten und Datenschutz

Google Drive wird per Google Identity Services mit den Berechtigungen `drive.readonly` und `drive.appdata` verbunden. Die öffentliche OAuth-Web-Client-ID identifiziert die Anwendung; sie ist kein Zugangsschlüssel zu privaten Fotos. Zugriffstoken werden nur im Arbeitsspeicher gehalten. Google kann eine erneute Autorisierung verlangen.

Bewertungen, Tags und Zuordnungen für Drive-Ordner werden lokal gespeichert und bei gültiger Verbindung über den privaten Google-Drive-Anwendungsspeicher synchronisiert. Die optionalen privaten Vorschaupakete nutzen ebenfalls diesen Speicher. Originalbilder werden nicht verändert. Rein lokale Ordner nutzen die bisherige lokale Speicherlogik. Bereits vorhandene sichtbare Cache-Ordner aus älteren Versionen werden nicht automatisch gelöscht.

Der Browser kann lokale Daten entfernen, insbesondere bei Speicherknappheit oder beim Löschen von Website-Daten. Die manuelle JSON-Sicherung (inklusive Bibliotheksorganisation) bleibt deshalb unter Einstellungen → Erweitert verfügbar. Eine gemeinsame Browser-Installation ist nicht als getrennte Mehrbenutzerumgebung vorgesehen; lokale Vorschauen können auch nach Trennen der Google-Verbindung verbleiben.

Die Google-Anmeldung für weitere Nutzer hängt von der OAuth-Konfiguration und den Google-Freigaben des Projekts ab. Ein öffentlich erreichbarer Link allein garantiert keine Anmeldung für beliebige Google-Konten.

## Technik

- Statische Dateien über GitHub Pages; Service Worker für App-Shell und Updates.
- IndexedDB und lokaler Browserspeicher für Metadaten und Bild-Caches.
- Vorschau, Bildschirmqualität (bis 1440 px), Original bei Bedarf.
- Bildschirm-Cache: 160 MiB regulär, maximal 512 MiB einschließlich vorgemerkter Offline-Ordner.
- Privater, kontobezogener Metadatenabgleich; keine Speicherung von Client-Secrets im Frontend.

## Release-Prüfung

Bei einem Update Versionsnummern in index.html und sw.js gemeinsam ändern, JavaScript-Syntax, DOM-Referenzen und App-Shell-Dateiliste prüfen. Anschließend auf einem realen Gerät lokale Ordner, Drive-Anmeldung, Stern-/Tag-Änderungen, geräteübergreifende Synchronisation, Offline-Wiederöffnung, Zoom, Diashow und Update testen. Browser- und Google-Konto-Tests lassen sich nicht durch statische Prüfungen ersetzen.
