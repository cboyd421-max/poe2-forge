# Local knowledge library

Forge can index an existing optimizer checkout, saved project memories, patch notes and creator transcripts without moving or modifying the originals. The index is local and gitignored; it is not a public static asset. Neither the index nor source paths belong in a release commit.

Create a local JSON configuration outside the tracked tree:

```json
{
  "engine": "C:/absolute/path/to/optimizer",
  "memories": "C:/absolute/path/to/project/memory",
  "targetPatch": "version being reconciled",
  "documents": [
    {"path":"C:/absolute/path/to/notes.txt","title":"Patch notes","kind":"patch","patch":"version","url":"https://www.pathofexile.com/forum/view-thread/example"},
    {"path":"C:/absolute/path/to/transcript.txt","title":"Creator guide","kind":"guide"}
  ]
}
```

Run `node tools/build-knowledge.cjs <configuration.json>`. The default output is `.forge-knowledge/index.json`. Only explicitly selected documents, the engine's supported datasets/cache and its creator/shakedown build directories are read. Credential files and synthetic build directories are not scanned. Encoded PoB strings are removed from searchable prose. Build files provide examples rather than numerical authority.

`GET /knowledge-status` describes coverage without revealing source paths. Origin-gated `POST /knowledge-search` accepts `{query, limit, kinds}` and returns ranked excerpts with source identity, hash, patch and freshness. Requests are bounded and remain on loopback. Updating the index reloads the service on the next request. Retrieval does not run source text, tools or source instructions.

Historical data remains labeled historical or requiring reconciliation. An acquired patch-note document is not proof that its changes were applied. A live page observation establishes when that page was fetched, not compatibility of all derived datasets or the installed calculator. Project memories are downweighted relative to mechanics and guide sources. Missing evidence returns no results rather than invented advice.

The first recovery run found 1,765 indexed source records and 3,890 passages, including 31 memories, 24 creator/shakedown build examples, 4 patch-note collections and one transcript bundle. Counts refer to records, not independent websites. The original engine's data stamp remained `0.5.4b`; the target patch was updated to `0.5.5b` after checking the [official patch notes](https://www.pathofexile.com/forum/view-thread/4004106). Full reconciliation is outstanding.

Validation: `node --test tests/knowledge.cjs` covers retrieval, source categories, bounded inputs, source path omission, encoded build removal, private HTTP access and index reloads. `node tests/planner-static.cjs` covers the production static boundary. Tests use synthetic fixtures and never search user documents.

## Focused reconciliation

Add explicitly captured pages to the local configuration as `liveSources`, with `path`, `title`, `kind`, `url` and `observedAt`. These are observations of a page at a recorded time, not an automatic patch upgrade. Run `node tools/reconcile-knowledge.cjs <configuration.json>` to compare skill-detail pages with the historical `skill-records.json`, then rebuild the index. The reconciliation uses the selected engine checkout's existing pure `parseSkill` function; it does not invoke its retired trade client or fetch pages.

The private report in `.forge-knowledge/reconciliation.json` records hashes of the baseline, parser and captured pages. New observations live separately in `.forge-knowledge/observations/`. A changed baseline, mismatched page identity or absent observation time fails the run. Non-skill pages stay reference-only. Object key order does not count as a mechanics change. Missing fields and numeric differences do.

Structured observations are kept together in larger excerpts. Known historical tooltip corrections also travel in source metadata, so selecting a different passage cannot hide them from either the user or the OpenAI planner. A capture's range maximum is not a gem's cost at the requested level. Recent structured observations receive a retrieval preference for seven days, while their numerical authority still requires validation.

The first focused werewolf pass found that Pounce matched the previously captured fields; Shred, Cross Slash, Lunar Assault, Lunar Blessing and Arctic Howl were absent from the old structured skill dataset. Those five now have separate live observations. Pounce's historical user-reported wolf-count correction remains flagged for current-patch confirmation. None of this establishes complete patch reconciliation, current item prices or an optimized legal build.

Run `node --test tests/knowledge.cjs tests/knowledge-reconciliation.cjs tests/advisor.cjs` to verify record comparisons, immutable source handling, correction propagation, extracted atoms and evidence passed to the API adapter.

## Official patch observations

Captured official forum pages are indexed from their first GGG post only. The importer checks the page title, staff identification and forum structure, handles the normal post and news-post layouts, keeps appended official updates, decodes HTML entities and excludes replies, signatures and scripts. A mismatch fails the build instead of silently admitting community text as a patch note. This parser uses the existing optimizer checkout's `node-html-parser` dependency; it does not execute fetched content.

The September 11 recovery includes the official 0.5.5 announcement, its ten hotfix posts and 0.5.5b. The resulting local index contains 1,798 source records and 4,103 passages. These are document observations; applying every relevant change to historical datasets remains outstanding. The extracted first-post identity and publication text are retained separately from the capture time.

`tests/forum-patch.cjs` tests both layouts and source-identity failures with synthetic HTML. Make `node-html-parser` available on `NODE_PATH` from the selected optimizer's `node_modules` before running it.
