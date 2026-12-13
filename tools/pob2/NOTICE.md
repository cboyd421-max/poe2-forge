# PoB2 headless definitions

The `treeView` field in `poe2forge-planner-data.json` contains passive names, coordinates, connections and stat descriptions from Grinding Gear Games' official 1.0.0 preview tree export, commit `73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18`. This game data is copyright Grinding Gear Games. Its source URL and SHA-256 match the planner's existing provenance. `tools/build-tree-view.cjs` extracts this geometry without executing upstream code; the interactive review renderer is Forge code. A displayed allocation is not itself proof of in-game legality or complete current-patch calculation support.

`SimpleGraphic.lua` is an unmodified copy of `_SimpleGraphic.def.lua` from Path of Building Community (PoE2), commit `ce566eac45ea8a86477f513c7ee65a1ebe60014e`:

https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/ce566eac45ea8a86477f513c7ee65a1ebe60014e/src/_SimpleGraphic.def.lua

The bootstrap follows that revision's official `HeadlessWrapper.lua`. Forge supplies a private temporary user path, disables updates/network/process hooks and file writes, and uses a fresh process for each calculation. The installed PoB2 calculation engine is used without modification or redistribution. Selected game-data and artwork extracts distributed by Forge are documented here.

`icons/tree-*.webp` contains GGG passive-tree artwork extracted from the installed PoB2 `TreeData/1_0` WebP sprite sheets: passive icons, allocated/unallocated frames, jewels, decorative mastery graphics and class/Ascendancy backgrounds. Game artwork is copyright Grinding Gear Games. PoB2's texture-coordinate and frame-name mappings identify the correct image layers; `treeView.art.source` records source hashes and each sprite records its output hash. `tools/build-tree-sprite-art.cjs` and `tools/crop-tree-sprites.py` extract the current sprites; the older texture-array conversion tools remain available for historical inputs. Forge's canvas renderer and interactions are original code. This asset extraction does not redistribute or execute the PoB2 calculation engine.

`optimize.lua` is Forge's bounded search implementation. It reads the installed normal affix pool and uses PoB2's `Item:Craft()` and `calcs.getMiscCalculator()` interfaces for item construction, requirement data and actual build calculations. The installed game data remains attributed to Grinding Gear Games; the search does not redistribute that catalog or fetch trade listings.

The 1.0 review found that installed PoB2 0.25.0 retains older definitions for Rakiata's Flow, Garukhan's Resolve and Uul-Netol's Embrace. `patch-coverage.json` records the exact reviewed definition hashes and the [official 1.0 change source](https://pathofexile2.com/community/post/683). `patch_coverage.py` reads those definitions without running or modifying them. Native results using an active affected support carry a validation warning and cannot enter the advisor's validated ranking; crossbow optimization stops before ranking. Ordinary calculations remain available as informational results. Disabled or inactive supports do not trigger these warnings. A changed definition remains unverified until its behavior is reviewed and its hash is explicitly accepted. This focused ledger does not establish complete PoB2 coverage of all 1.0 mechanics.

Native 1.0 controls: `tests/native-1.0-calculator.cjs` uses synthetic Spark/Shred inputs; `tests/native-lua-contracts.py` checks three-weapon-set passive budgeting and primary-set optimization. Both require `FORGE_NATIVE_POB`; the JavaScript test also requires `FORGE_NATIVE_PYTHON`. `python -I tests/pob-patch-coverage.py` checks definition provenance without an installed engine. These tests never read saved characters or alter PoB2's files/settings.

`poe2forge-trade.js` contains a small mapping of 18 crossbow modifier labels and official trade stat identifiers, checked against the installed PoB2 0.25.0 `Data/TradeSiteStats.lua`. This trade stat data is copyright Grinding Gear Games. Forge's matching/query code is original; it opens the official trade interface and makes no direct requests to trade data, search or fetch endpoints. The complete PoB2 trade catalog is not redistributed.

The `levelRequirements` and `naturalMaxLevel` fields in `poe2forge-planner-data.json` are a numeric subset extracted from the installed PoB2 `Data/Gems.lua` and `Data/Skills/*.lua` files. Skill data is copyright Grinding Gear Games. Input hashes and the installed manifest identity are recorded in `sources.gemRequirements`; this snapshot is not a claim of current in-game availability or full patch reconciliation. `tools/build-gem-requirements.cjs` is Forge's extractor and executes no upstream Lua.

Copyright (c) 2016 David Gowor

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
