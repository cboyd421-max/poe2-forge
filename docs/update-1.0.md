# 1.0 source refresh — December 12, 2026

This branch updates the existing Build Workshop and build-advisor project from local commit `6989ac6`. It preserves the later local planning work that is not on GitHub `main`.

## Source coverage

| Source | Selected revision | Scope |
| --- | --- | --- |
| GGG patch notes | [1.0.0](https://pathofexile2.com/community/post/683) plus Hotfixes [1](https://pathofexile2.com/en/community/post/1956), [2](https://pathofexile2.com/community/post/2301), [3](https://pathofexile2.com/community/post/2591), [4](https://pathofexile2.com/community/post/2895) and [5](https://pathofexile2.com/community/post/2941) | Focused build-impact summary and hotfix summaries, each read in a browser on December 12; complete patch reconciliation remains outstanding. |
| GGG passive tree | [`73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18`](https://github.com/grindinggear/poe2-skilltree-export/commit/73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18) | Upstream labels this **1.0.0 preview**. Keep that label in provenance. |
| PoE2DB | [1.0.0](https://poe2db.tw/us/Version_1.0.0) | Reviewed Lineage, Gemling, wolf-skill and selected jewel pages. Older bulk datasets have not all been reconciled. |
| PoE2 Wiki | [1.0.0](https://www.poe2wiki.net/wiki/Version_1.0.0), [revision 138393](https://www.poe2wiki.net/index.php?title=Version_1.0.0&oldid=138393) | The patch page was verified in the in-app browser at the December 11, 2026 17:08 revision and cross-checked against the official notes (Armour Explosion, Rakiata, Garukhan, Lunar Assault). The wiki banner says individual pages are still being updated for full release; those pages are unreviewed. |
| Path of Building | [v0.25.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/tag/v0.25.0), `9a094f80853e72e5ca4a71530363dd5ea478dcb0` | Installed definitions verified against the manifest; exact source hashes retained. |

The local knowledge refresh preserves historical evidence and adds separately versioned current PoB definitions plus reviewed source references. Current reviewed mechanics outrank historical text. A source observation is not a claim that every derived calculation is correct.

## Calculation discrepancies

The installed PoB release still contains older definitions for three changed Lineage supports. Forge checks the definition bytes and flags affected active builds:

| Support | 1.0 requirement | Installed discrepancy |
| --- | --- | --- |
| Rakiata's Flow | Empowered attacks or spells only | Unconditional resistance inversion |
| Garukhan's Resolve | 12 Combo; Combo Finisher family | New usage condition absent |
| Uul-Netol's Embrace | Armour break equals 5% of chaos damage | Still 20% |

Informational calculations remain visible with warnings. Affected builds cannot qualify as validated advisor rankings or optimization results. Updating a PoB version string alone does not remove these discrepancies.

**Armour Explosion correction.** An earlier reviewed figure of 75–365% attack damage was wrong. The official Support Gem Changes section, its December 11 update block and the verified wiki revision all state **40–145% attack damage at parent-gem levels 1–20 with a 1.6 metre radius**. `references/poe2db-1.0.json` records the correction and the superseded value.

**Hotfix states not covered by definition-hash warnings.** Hotfix 4 makes Shroud temporarily unable to kill with hits or inflict damaging ailments; the installed PoB 0.25.0 has no Shroud definition, so no coverage rule can attach and no native Shroud estimate exists. Hotfix 5 temporarily returns Igniferis to 1 Life per 0.2 Life Recovery per second from Regeneration every 4 seconds; PoB carries that exact text but does not parse it, so Igniferis sustain is unmodeled either way. Both are tracked in `references/patch-1.0.json` as research notes. The three Lineage warnings above do not cover every 1.0 discrepancy.

The historical wolf guide is retained as historical evidence: its Armour Break support chain needs revalidation, and Lunar Assault's ordinary quality and Advanced Thaumaturgy effects have changed. Existing Gemling colour and jewel native controls remain dated evidence.

## Runtime changes

- New unsaved league selections default to Conquerors of Wraeclast. Imported and saved league choices are retained.
- Trade targets support the 1.0 increased local critical-chance modifier as a separate stat from legacy flat critical chance.
- Planner conversion uses the new pinned tree family; older-tree translation is rejected rather than silently reinterpreted. Imported `.build` files still retain their round-trip contract.
- Third-set equipment and passive handling follow explicit upstream capabilities. Unsupported coordinates or passive scopes are reported as omissions, never silently reassigned.
- Six charm slots are a game rule. Missing upstream export mappings are not guessed.

## Refresh and validation

See [knowledge-library.md](knowledge-library.md) for the reproducible source-refresh command and provenance rules. The gitignored refresh configuration names the historical index, installed PoB root and selected references. Private source paths and historical documents are not public static assets.

On December 12 the working copy was opened in the Claude desktop in-app browser against the local proxy: the league default, 1.0.0 preview planner data, knowledge status and the Plan a build and Build Workshop tabs rendered without console errors. That was a manual smoke, not an automated browser test; `tests/advisor-browser.cjs` fixtures remain unexecuted.

The update is prepared in an isolated working copy. Original project files, desktop shortcuts, saved PoB builds and the public deployment have not been replaced by this operation. A local test or schema check does not establish in-game acceptance.
