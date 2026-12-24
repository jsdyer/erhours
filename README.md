# ER Hours

[Compare closure hours](https://coolcode.ca/erhours/) · [Saskatchewan notices](https://coolcode.ca/erhours/#view=sk) · [B.C. Interior releases](https://coolcode.ca/erhours/#view=bc)

<!-- coolcode:guide -->
Digby General Hospital reported 3,923.8 temporary closure hours in 2023–24, up from 2,779.5 a year earlier. Change the facility or pick a year to see the difference between temporary and scheduled closures. The Saskatchewan and B.C. archives show announcements only. They cannot establish actual closure times or tell you where to go for care.
<!-- /coolcode:guide -->

Use the health authorities’ own service information for current conditions. No medical or personal information is required. The page loads local data. Selected filters appear in a shareable URL fragment. The standard CoolCode counter is present.

## Data and interpretation

* [Nova Scotia Department of Health and Wellness](https://data.novascotia.ca/d/75nx-yut7) released 456 rows in the [download](https://data.novascotia.ca/resource/75nx-yut7.json?$limit=50000) available in December 2026. Although metadata says Q3 2024–25, the file actually covers 38 sites across 12 fiscal years from 2012–13 through 2023–24. We compare only adjacent reported years. Scheduled hours include routine limits on operation. We standardize apostrophes and Roseway Hospital’s name, retaining source spellings. Contains information licensed under the [Open Government Licence – Nova Scotia](https://novascotia.ca/opendata/licence.asp).
* [Saskatchewan Health Authority](https://www.saskhealthauthority.ca/news-events/service-disruptions) issues bulletins at 9 am and 4 pm local time. We store each distinct edition and changes to the details linked from it. The same disruption can appear across editions. We never add successive editions to one another. A removed notice is neither confirmation nor cancellation. Open-ended disruptions and changing schedules are excluded from hour totals.
* [Interior Health](https://www.interiorhealth.ca/media/archive) release summaries are partial. A 41-page backfill retained identified emergency interruptions and reopening releases since 2025. We group name variants for South Similkameen, 100 Mile and Lillooet. We use only the newest observed version of each URL as of the chosen capture. Ambiguous, immediate and multi-period descriptions without a clear single range stay in the archive without hours. A separate reopening notice issued at or after a bulletin, through its end and within two days before its start, sets aside that facility’s potential overlap. This conservative screen can omit valid hours or miss amendments. The month filter uses release dates.
* Announced hours sum merged ranges per site for each selection. Durations use wall-clock labels without time zone adjustment. Weekend and 22:00–06:00 portions can overlap. Actual elapsed time can differ across clock changes. These estimates are not comparable with Nova Scotia annual totals. Raw CSV announcement rows precede merging.

## Expand or customize

Edit web/config.json to change the initial site, initialYears count in the history, noticesPerPage, bcSince publication cutoff or bcPages per ordinary refresh. All sites and dates remain selectable. Set a lower bcSince and run `python scripts/refresh.py --bc-pages 50` for a deeper initial search. Run `python scripts/refresh.py` after each Saskatchewan update. Requires only the Python 3.12 standard library. Checks each source independently to retain fast-changing editions when another source fails. Failed origins keep their data and timestamp, with errors recorded in web/data/status.json. The global checked_at advances only after all three succeed. Versioned facts and source digests are kept under web/data/archive.json and previous checks in Git. Source links may be updated or removed.

Run `node --test tests/*.test.mjs`, `python -m unittest discover -s tests -v` and `python scripts/build.py`. The build runs offline. Preview with `python -m http.server -d dist`. For browser checks install tests/browser-requirements.txt, run `python -m playwright install chromium` then `python tests/browser_smoke.py`. Commit reviewed code and data to main for the Pages workflow. Keep dist untracked. Verify the production dates and controls after publication.
