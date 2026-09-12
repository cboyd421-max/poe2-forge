# Build advisor

Open **Plan a build** in local Forge. Describe an entire build, research the recovered library, then use **Develop options with AI** to ask OpenAI for source-linked directions. The level-65 Gemling/werewolf/6,000-Divine request is covered by the request and browser acceptance fixtures, including the spelling variant “Legionaire.”

## Connect OpenAI

Expand **AI connection**, enter an API key and choose **Connect OpenAI**. This stores the key in server memory for the current session, never browser storage or a tracked file. The form clears the key after submission. Restarting the server clears a session key. Alternatively set `OPENAI_API_KEY` and optionally `OPENAI_MODEL` in the server environment or the existing gitignored `.env`. The default model is `gpt-5.4`; account/model availability is subject to the API account. Clearing the session connection does not remove an environment key.

The server calls the [Responses API with Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), a strict JSON schema, `store:false`, a 9,000-token output ceiling and a three-minute timeout. It makes one API request per explicit planning action; there is no automatic retry, background billing loop or model tool execution. A generation sends the request, a character summary and at most 18 relevant source excerpts. Project-memory records stay local. API errors do not return provider response bodies or keys to the browser. The UI never receives the API key from the server. This implementation uses a [model supporting structured output](https://developers.openai.com/api/docs/models/gpt-5.4).

## Evidence and candidate generation

AI output supplies reasoning, alternative loadouts, skill/support groups, progression, source IDs and unresolved facts. It has no fields for calculated DPS, EHP or current prices. Responses with unexpected properties, invalid ranges, invented source IDs or duplicate gear/tree entries are rejected. Schema conformance does not prove factual correctness: outputs remain labeled **planning directions, not yet calculated**. Historical data stays labeled historical; it is not upgraded simply because the model cited it.

Before rendering preparation controls, the browser independently checks each proposed gem name and base gem level against the captured PoB2 catalog and intended character level. Unknown or ambiguous names, unavailable requirement data and excessive level requirements produce a visible **Needs correction** notice and disable preparation. The check is also enforced during candidate assembly, even if an AI response claims no unknowns. Incomplete directions have disabled preparation controls with an explanation. Forge preserves the proposal for review; it does not silently substitute gems or lower their levels.

The browser also sends compact name-to-base-level reference rows with the planning request, using the intended character level. The reference explicitly distinguishes normal base levels from equipment bonuses and requests citations for every proposed option, item target and skill group. An `importedCharacter` flag distinguishes these reference constraints from an actual imported character summary. The server's citation checks and the browser's gem checks still apply independently; including guidance does not establish the factual correctness of an answer.

The catalog includes numeric requirements for 966 gem entries from the captured installed PoB2 data. For example, its Pounce table requires character level 64 for base gem level 15 and character level 90 for base gem level 20. Equipment bonuses to effective gem level are separate from this base-level check. Recognizing a name does not establish in-game availability, support compatibility, sufficient attributes or the legality of a complete build. Those remain separate evidence and native-calculation checks.

The header's **IMPORT HELPER OFFLINE** badge checks the PoB2 launch/import helper. It does not report the separate AI planner connection; that status appears under **Plan a build**.

After regenerating the ID map with `tools/build-planner-catalog.cjs`, run `node tools/build-gem-requirements.cjs <installed-PoB2-directory>` to attach the requirement snapshot. The extractor reads numeric tables without executing Lua, verifies every gem ID/name/effect mapping against the bundled catalog, records the input file and manifest hashes, and does not modify PoB2. A catalog regenerated without this snapshot fails closed on proposed gem-level checks.

**Prepare complete candidate** requires complete item text, skill groups and known tree IDs, with no unresolved input gaps. It uses the unchanged source character and requested level/ascendancy, preserves inactive equipment/skill/tree sets and unknown XML sections, replaces only the active loadout, removes stale calculated statistics and sends the result to PoB2. It refuses to silently apply a partial direction or a plan based on a changed source build. An incomplete direction can still help the user build a candidate in PoB2 and bring its complete code back.

## Compare complete builds and costs

Add up to eight complete PoB2 codes or add the current Forge build. Original source codes are preserved, including skills, tree, flasks, charms, jewels, inactive sets and unrecognized XML sections. Calculation uses the installed native PoB2 engine. The batch requires matching level, class, ascendancy and configuration; response hashes bind results to each exact code. A cancelled or failed batch does not attach a partial set of new results.

Native input checks expose PoB2 warnings, unmet attributes, item/gem level requirements, unknown gems/modifiers, missing requested passive nodes and conservative point/connectivity checks. These checks do not establish actual quest/trial rewards, legal item crafting, market availability, practical sustain or full patch accuracy. Native warnings exclude a candidate from the budget ranking instead of treating it as a valid optimized result.

Passive jewels are checked separately from ordinary equipment. The worker verifies that requested jewels remain in allocated sockets, reports the native active jewel inventory, and rejects incompatible socket contents or missing ascendancy prerequisites. This catches PoB2 silently removing a unique jewel placed in a Voices Sinister socket. Jewels stored in unallocated sockets do not invalidate the active loadout. The Voices reference supports controlled no-jewel, two-socket and three-socket comparisons; its cost includes the additional rare jewels, with no inferred current prices.

For each candidate enter its observed full gear cost and observation time, and mark whether the cost covers all equipped items, flasks, charms and jewels. These are **user-observed prices**, not independently verified listings. Only complete, same-currency, same-league observations from the last 24 hours can enter budget comparisons. Changing a candidate's code requires a new price observation. There is no inferred exchange rate.

The comparison shows the non-dominated choices among the supplied candidates, incremental spending, and cheaper alternatives within 5% of the comparison's DPS and EHP. It never claims a market-wide optimum. Other defences, recovery and practical clear speed must also be reviewed. A 6,000-Divine budget is a ceiling, not a target to exhaust.

Complete PoB2 codes can be copied back without reconstructing their source. `.build` guides use the existing ID translator; the advisor refuses a guide export that would omit unsupported data and explains the omissions. This is a guide-format limitation, not a loss from the complete PoB2 code.

## Validation and current limits

- `node --test tests/advisor.cjs tests/knowledge.cjs`: request parsing, schema/citation validation, budget trade-offs, invalid price/calculation exclusions, local access gates and a mocked OpenAI transport.
- `node tests/advisor-browser.cjs`: broad request research, inert source rendering, AI direction labeling, complete-code preservation, cost comparisons, cancellation, mismatched results/settings, active-section assembly and mobile layout. Uses synthetic local fixtures, with no API charges.
- Existing Workshop, calculation-service, export, trade and static-server regression suites remain applicable.
- `node tests/native-jewel-audit.cjs` with `FORGE_NATIVE_POB` and `FORGE_NATIVE_PYTHON`: six installed-engine controls for no Voices, two/three sockets, rejected unique socket contents, Oracle-only prerequisites and stored inactive jewels. These use synthetic characters and do not establish a complete build's performance or value.
- Native PoB2 0.23.1 validation was separately exercised against an existing level-89 fixture, a controlled single-skill variant and an invalid low-level variant. The original fixture triggered Intelligence and skill-group warnings; the single-skill control passed and the invalid-level control was rejected. These are validation controls, not new build recommendations.

An initial funded OpenAI request completed and rendered four directions, but its recommendations failed content acceptance: it proposed an unsupported gem and unverified level-20 gems for a level-65 character. Those observed failures are now explicit regression cases for the browser and candidate-assembly checks. Full historical dataset reconciliation and a legal, priced, calculated level-65 werewolf Gemling are not established by these tests. No live market ingestion is added.

A subsequent live request with the catalog-derived level reference returned four cited directions using base level 15 for the core werewolf skills. Schema/citation and gem identity/level checks passed. All four directions retained unresolved support, item or tree inputs and had disabled preparation controls. This verifies the planning connection and those guards, not a complete build or market recommendation.
