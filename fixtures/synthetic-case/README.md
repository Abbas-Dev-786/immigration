# Synthetic Demo Case — Maryam Rahimi

**All documents are fictional.** Every record carries a visible
"SYNTHETIC SAMPLE" header. No real client data, names, or identifiers are used.

Eight records describe one person (Maryam Rahimi, fictional) inconsistently,
plus one lookalike person (Mariam Rahimi, fictional) and one contradictory
relationship claim.

| ID | File | Format | Ingestion path | Deliberate complication |
|---|---|---|---|---|
| D1 | `files/D1-passport-extract.pdf` | text PDF | text | Primary Latin-script name, Gregorian DOB, passport number |
| D2 | `files/D2-birth-certificate.pdf` | scanned PDF (image-only) | vision | Dari/Persian script name and **Jalali** DOB `۱ فروردین ۱۳۶۹` = 1990-03-21 |
| D3 | `files/D3-previous-application.pdf` | text PDF | text | Reordered name fields, older transliteration as alias (`Mariam Rahimi`) |
| D4 | `files/D4-travel-record.txt` | TXT | text | Abbreviated name (`M RAHIMI`), partial DOB (`1990`) |
| D5 | `files/D5-family-attestation.pdf` | text PDF | text | Relationship evidence (father Ahmad Rahimi), variant spelling `Rahimee` |
| D6 | `files/D6-government-record.pdf` | text PDF | text | DOB explicitly `[not recorded]`; national ID (Tazkira), not passport |
| D7 | `files/D7-second-passport.png` | PNG | vision | Lookalike person: DOB 1991-03-21, Herat, passport P7654321 |
| D8 | `files/D8-supporting-statement.txt` | TXT | text | Contradictory relationship claim: Ahmad Rahimi called her brother (he is her father elsewhere) |

## Layout

- `source/` — human-editable plain-text sources for each document.
- `files/` — generated binary fixtures consumed by the app's "Load synthetic
  demo case" action and by tests. Committed to the repo.
- `../answer-key.json` — human-authored ground truth (expected facts, expected
  candidate link classes, expected attribute comparison states, expected review
  labels for ranking config v1). **Never** send this to a model or load it into
  application runtime code; it is for evaluation tests and demo narration only.

## Regenerating the files

```bash
node scripts/generate-fixtures.mjs
```

- TXT files are copied verbatim.
- Text PDFs are written by a small dependency-free PDF 1.4 writer.
- D2 (scanned PDF) and D7 (PNG) are rendered with macOS CoreText via
  `scripts/render-doc.swift` (`swift` must be available). D2 is embedded into
  its PDF as a full-page JPEG image XObject (DCTDecode), so it has no text layer.
