# Bildraum 6.4–6.9 – Entwicklungsstand

Produktive Basis: 6.3.3 (`85af040e1a121938c5ddfdd33487c1114eb08c11`). Dieser Zweig ist ein integrierter Entwicklungskandidat, kein freigegebener Release.

| Stufe | Implementierung | Commit |
|---|---|---|
| 6.4 | Logische Ordner, Bildraum-IDs, SHA-256, kontrollierte Migration | 2e22eb55809a7cf08571817f8253e816bbb63c02 |
| 6.4 | Parser-, Backup- und Bewertungsintegration | 5f5327bd1bfb3c98ccedc7d52e3743d130456c80 |
| 6.5 | Vereinfachter Google-Dialog, Kontoanzeige, Ordnerpfad | decad917cb7acd17b653cc6942d6fbcf113d5d6e |
| 6.6 | Priorisierte Originalabrufe, Begrenzung auf zwei gleichzeitige Medienabrufe, Cache-Debounce | 944488c553c58dbcda427fd22aa7f61c698ec78a |
| 6.7 | Optionale versionierte Sicherungen in Drive appDataFolder, Konfliktschutz | 9dc2a28254aab0860ecb6c270e619b44a5b6a00d |
| 6.8 | Gruppierung explizit verknüpfter Quellen und Quellenwechsel | 88bdce804c04d432ea997f0137248456567e91d8 |
| 6.9 | Dynamische gespeicherte Filter über indexierte Bilder | 2db54cad546df27c0e444b18b88d616e2417e09c |
| Integration | Identitäten für später hinzugefügte Dateien, Cloud-Basisbestätigung | 3c2e35fc14fc36e8056f4f3f9f16141747d64b07, cc45dce398255a671b300cc7faa184ea0864f91e |

## Ausgeführte Prüfungen

Isolierte JavaScript-Tests der tatsächlichen Funktionslogik: eindeutige Hash-Zuordnung trotz Umbenennung; Ablehnung widersprüchlicher Prüfsummen und mehrdeutiger Treffer; Zusammenführung von Tags und Bewertungskonflikten; kanonische Identität in beiden Quellen; Null-Sterne bleiben erhalten; JSON-Roundtrip; neue lokale/Drive-Bilder; Duplikatvermeidung bei bekannten Hashes; Auth-UI-Zustände; Medienwarteschlange und Deduplizierung; Cloud-Baseline und konkurrierende Cloud-Stände; Bibliotheksgruppierung; Sammlungskriterien. Statische Integrationsprüfung: Syntax aller JS-Dateien, Manifest, eindeutige DOM-IDs, vorhandene Modul-Steuerelemente, passende Versionsnummer und Offline-Assets.

Nicht ausgeführt: vollständiger Browser-/Android-End-to-End-Test der neuen Versionen, OAuth mit einem echten Konto, echte Migration persönlicher Daten oder ein echter Cloud-Upload. Die Tests ersetzen diese Abnahme nicht. Aus dem lokalen Testcontainer war GitHub Raw nicht erreichbar.

## Abnahme vor Freigabe

1. Vollständige JSON-Sicherung aus 6.3.3 erstellen und separat aufbewahren. Alte Ordner nicht entfernen.
2. 6.4 mit einer kleinen Kopie bzw. einem Testordner prüfen: Tags und Sterne anlegen; Drive-Ordner aktualisieren; Ordner verknüpfen; Originale auswählen; Hash-Ergebnis prüfen. Unverifizierte Namens-/Größentreffer nur nach eigener Kontrolle bestätigen. Unterschiedliche Sterne: Drive-Wert hat bei der Migration Vorrang; ältere Daten bleiben in der vorherigen Sicherung.
3. Tag hinzufügen/entfernen und Sterne bis auf null ändern, Quelle wechseln, App neu starten, JSON erneut exportieren/importieren, Cache löschen ohne Metadatenverlust. Mehrdeutige Treffer und fehlende Originale prüfen.
4. 6.5/6.6 Anmeldung, Offline-Cache und große Ordner unter realen Android-Bedingungen testen.
5. Cloud-Sicherung erst bewusst freigeben. Zusätzlich zu Drive-Lesezugriff benötigt das separate Cloud-Modul `drive.appdata`. Prüfe Upload, erneute Anmeldung, Versionen, Download und Wiederherstellung mit Testdaten. Kein Schreibzugriff auf normale Drive-Originale.
6. 6.8/6.9 Quellenwechsel, getrennte gleichnamige Ordner, gespeicherte Filter und Offline-Treffer prüfen.

## Aktuelle Grenzen

- Hashing verwendet SHA-256; lokal nur zugängliche Originale bis 64 MiB pro Datei. Ohne Hash gibt es nur ausdrücklich bestätigte Vorschläge. Eine erfolgreiche Migration verknüpft einen lokalen und einen Drive-Ordner; beliebige weitere Quellbeziehungen und eine UI zum manuellen Entkoppeln/Korrigieren sind noch nicht umgesetzt.
- Identitäten sind innerhalb logisch verknüpfter Ordner stabil. Nicht verknüpfte Ordner behalten das ältere Modell. Neue Dateien erhalten bei vorhandenen eindeutigen Hashes Identitäten; fehlende oder mehrdeutige Hashes brauchen eine spätere Prüfung. Keine visuelle Ähnlichkeitserkennung.
- Cloud-Sicherung ist versioniert und optional, nur bei geöffneter und autorisierter App. Maximal 5 MiB je Snapshot. Ein konkurrierender Stand wird nicht automatisch zusammengeführt; JSON-Import und ausdrückliche Bestätigung einer eindeutigen Basis sind vorgesehen. Vollautomatische geräteübergreifende Konfliktauflösung und Cloud-Löschsynchronisation sind nicht implementiert.
- Sammlungen nutzen die bisher indexierte Bibliothek; nicht geladene lokale Dateien werden nicht automatisch gefunden. Sie öffnen Treffer im jeweiligen Ursprungsordner, kein neuer gemischter Vollbild-Feed. Tag-Filter sind namensbasiert.
- Main bleibt unverändert bis zur Abnahme der Migration.
