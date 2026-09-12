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
