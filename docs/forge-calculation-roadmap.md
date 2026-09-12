# Forge calculations with PoB import/export

Proposed direction, not an implemented engine or a promise of universal superiority. Start with the werewolf planning workflow and expand only after supported mechanics have reliable evidence and regression coverage. Keep PoB as a code/document interchange bridge and, during development, a useful independent comparison engine.

## What “better” should mean

For the supported builds, Forge should explain damage, resource use, defence and playability over the actual rotation; preserve the user's demonstrated build; identify useful passive and gear alternatives; and show exactly which rules changed with a patch. It should not choose a clearing package from one attack's tooltip or silently give an unmodeled interaction zero value.

First classify each observed gap: missing or incorrect Forge scenario configuration, incomplete import or UI, unsupported game mechanic in the underlying calculator, current-patch data mismatch, or unknown game timing. Fix integration errors directly. Do not label every mismatch a PoB defect.

## Architecture

| Layer | Responsibility |
|---|---|
| Build document | Lossless PoB code/XML import/export, native Forge representation, source and variant history, selected skills, both weapon sets, configuration and notes. Preserve unknown fields when round-tripping. |
| Versioned game rules | Gems, passives, items, modifier definitions and source dates, with patch-specific overrides and an explicit list of supported mechanics. |
| Deterministic calculations | Correct modifier scope and order, damage conversion/gain, critical outcomes, resistances, armour, recovery, attributes and reservation. Every result has reproducible inputs and a traceable formula. |
| Rotation simulator | Advance through skill uses, cooldowns, animation time, hits, Rage gain/spend, buff expiry, freeze buildup, fragment creation/detonation and armour-break events. Track resource conservation and state changes. |
| Encounter model | Separate boss and mapping cases. Model targets, density, distances, monster thresholds and spawning explicitly; do not infer clear speed from an unbounded explosion multiplier. |
| Build search | Compare complete legal trees and gear packages for damage, defence, speed, comfort and cost. Keep mechanically necessary interactions intact. Explore no/2/3 Voices and an explicit material-benefit stretch budget when requested. |
| Explanation and UI | “What changed,” gains/losses, time to first freeze, buff gaps, damage over time, resource minimums and defensive limits. Price observations retain acquisition route, league, time, quantity and currency. |

Natural language can express goals, retrieve evidence and suggest candidates. The calculation engine must execute explicit formulas and simulations rather than rely on generated numerical guesses. Ordinary local calculations need no language-model request.

## First supported build: werewolf Gemling

The first vertical slice should include Woolie's complete skill/support package and Gemling's passives. Model Rage and Lunar Blessing as events: spending Rage for a buff cannot simultaneously leave the same Rage available for damage. Represent mapping and boss uptime separately. Include freeze/mark/warcry interactions, Shred fragments, Cross Slash, Moonbeam triggers and the Herald/Uruk armour-break chain with finite targets. Track global support colours separately from supports connected to an individual skill.

Before relying on a mechanic, document its formula, trigger, caps, stacking rules, duration, scope, source and remaining unknowns. In-game success is evidence that a demonstrated interaction functions; exact timing or magnitude may still need measurement. A calculator limitation should be surfaced as a model limitation, not an instruction to abandon the build.

## Milestones and acceptance

1. **Import fidelity and rule inventory.** Round-trip the supplied builds without losing skills, item rolls, passives, sets or configuration. Mark which effects the new engine covers. Capture disagreements with the existing calculation path.
2. **Static werewolf calculations.** Match hand-worked examples and compare with PoB where both support the same rules. Explain every difference. Cover modifier scope, conversion order, critical probability, level requirements and defence calculations with meaningful regression cases.
3. **Rotation and clearing.** Add the stateful mechanics listed above. Test conservation of Rage/resources, cooldown timing, finite chain termination, empty-target cases and deterministic repeatability. Compare measured timings from known gameplay with the simulation; do not treat PoB as the sole truth for an unsupported interaction.
4. **Tree and gear decisions in Forge.** Show the user's successful reference next to adapted candidates, including both numerical and playability tradeoffs. Keep fresh exchange quotes separate from mechanics. The first release is complete when an import/edit/compare/export loop can recommend and explain a Gemling tree change using Forge's own supported calculations.
5. **Broader coverage and patch maintenance.** Add mechanics behind documented acceptance cases; retain explicit coverage boundaries. New patch data triggers targeted reviews and regressions before replacing the current ruleset.

## Scope and practical cost

A focused werewolf engine is a feasible staged project. Reproducing the full breadth of PoB would be a much larger, continuing maintenance effort. The main cost is engineering and mechanical verification, not running arithmetic or collecting more prose into the knowledge base. Estimate delivery after the rule inventory and first working vertical slice expose the remaining unknowns; an exact calendar or budget promise before that would be speculative.

During migration, label calculations by engine and ruleset and keep the existing engine available. Forge can become authoritative for mechanics it actually supports and verifies while preserving interoperability and a fallback for other builds. Inspect the relevant licenses before copying implementation or datasets; a read-only comparison or independently implemented formula does not require wholesale code reuse.
