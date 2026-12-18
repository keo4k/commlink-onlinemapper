# Commlink Online – Charakteransicht (Lite)

Zeigt Shadowrun-6-Charaktere aus **Commlink 6** im Browser an. Die `.xml`-Datei wird per
Drag & Drop geladen und nur im Browser gelesen (gemerkt in `localStorage`), nichts wird hochgeladen.

Charakterdateien liegen unter Windows in
`%USERPROFILE%\CommLink6\player\myself\shadowrun6\<ID>\<Name>.xml`.

## Entwicklung

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # testet gegen die lokalen Commlink-Charaktere (falls vorhanden)
npm run build      # erzeugt dist/
npm run deploy     # baut und lädt dist/ per FTPS hoch (Zugangsdaten in ftp.txt, nicht im Repo)
```

## Speichern & Codes

„Speichern“ legt den Charakter über `public/api/save.php` auf dem Webspace ab (gzip, Ordner
`data/`, von außen gesperrt) und liefert einen 8-stelligen Code; Abruf über `/<CODE>`
(Rewrite in `public/.htaccess`, Laden über `api/load.php`). Wer den Code kennt, kann denselben Charakter (gleicher Name)
überschreiben; die letzten 10 Stände liegen in `data/versions/<CODE>/`.
Lokal (`npm run dev`) wird `/api` an den Live-Server weitergeleitet.

## Namenskatalog aktualisieren

Namen, Seitenzahlen und Werte (Zauber, Ausrüstung, Gaben …) stammen aus den Datendateien
des Commlink6-Repos und werden in `src/data/catalog.json` zusammengefasst. Beschreibungstexte
werden nicht übernommen. **Der Katalog ist nicht im Repo** – nach dem Klonen einmal wie unten
beschrieben erzeugen, sonst schlägt der Build fehl.

```bash
# einmalig
git clone --depth 1 --filter=blob:none --sparse https://github.com/taranion/Commlink6.git _source/Commlink6
git -C _source/Commlink6 sparse-checkout set SR6_Data/src/main/resources

# aktualisieren
git -C _source/Commlink6 pull
npm run catalog
```

Das Commlink6-Repo hat keine Lizenz, und die Spieldaten gehören Catalyst/Pegasus. Die Seite
ist deshalb nur für die eigene Gruppe gedacht und sollte nicht öffentlich verlinkt werden.

## Aufbau

- `src/lib/character.ts` – liest die Commlink-XML (`<sr6char>`)
- `src/lib/catalog.ts` – Namen/Quellen aus dem Katalog
- `src/lib/rules.ts` – abgeleitete Werte (Initiative, Zustandsmonitore, Verteidigung …) und Bezeichnungen
- `src/components/CharacterSheet.tsx` – die Darstellung
- `scripts/extract-catalog.mjs` – erzeugt den Katalog
