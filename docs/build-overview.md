# Review an entire build

In **Plan a build → Compare your options**, choose **Review skills & tree** on a candidate. The overview reads that candidate's complete saved PoB2 document, independently of the build currently in the Optimizer. It does not modify a build or spend an AI request.

- **Passive tree:** allocated paths, nearby nodes, zoom, pan, searchable node effects and saved attribute choices. Unknown versions/IDs stay visible as missing coverage rather than being replaced with another allocation.
- **Skills & supports:** the active skill set, base levels and quality, disabled links, and the distinction between active gems and supports, including secondary active skills in one group.
- **Ascendancy:** the candidate's allocated Ascendancy nodes, separately from the normal tree.
- **Leveling plan:** a saved `LEVELING PLAN` and `GEAR ROADMAP` in the build's notes, when provided. Future milestones are complete separate candidate codes.
- **Gear & jewels / Build notes:** equipped item-set slots, passive jewels, anoints and the original notes.

The Optimizer also offers **Skills & Passive Tree** for the current export, including supported gear edits. Its existing tree-link editor remains available separately.

The map uses the existing planner's pinned official GGG 0.5.5 tree export. Regenerate the geometry after generating the planner catalog with `node tools/build-tree-view.cjs path/to/data.json`; this verifies the input hash before adding `treeView` to the catalog. The renderer and style are embedded in the single HTML entry point so existing local installations can load them without restarting a credential-bearing server. Native input checks and tree-source geometry serve different purposes; neither establishes universal in-game legality of removing an alternate-start jewel.
