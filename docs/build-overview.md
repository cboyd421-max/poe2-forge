# Review an entire build

In **Plan a build → Compare your options**, choose **Review skills & tree** on a candidate. The overview reads that candidate's complete saved PoB2 document, independently of the build currently in the Optimizer. It does not modify a build or spend an AI request.

- **Passive tree:** a full canvas with PoB2's original GGG icons, frames and background artwork, curved connections, allocated paths and saved attribute choices. Scroll to zoom around the cursor, drag to pan, use the minimap to move around, or search by name/effect/node number. Click inspects a node without changing the build. Turn off **Allocated only** to search the whole tree; hovering an unallocated node previews its graph connection, not a validated allocation recommendation. Unknown versions/IDs stay visible as missing coverage rather than being replaced with another allocation.
- **Skills & supports:** the active skill set, base levels and quality, disabled links, and the distinction between active gems and supports, including secondary active skills in one group.
- **Ascendancy:** the candidate's own Ascendancy, with its PoB2 artwork and allocated/unallocated nodes separately from the normal tree.
- **Leveling plan:** a saved `LEVELING PLAN` and `GEAR ROADMAP` in the build's notes, when provided. Future milestones are complete separate candidate codes.
- **Gear & jewels / Build notes:** equipped item-set slots, passive jewels, anoints and the original notes.

The Optimizer also offers **Skills & Passive Tree** for the current export, including supported gear edits. Its existing tree-link editor remains available separately.

The map uses the existing planner's pinned official GGG 0.5.5 tree export. Regenerate geometry with `node tools/build-tree-view.cjs path/to/data.json`, then artwork with `node tools/build-tree-art.cjs "path/to/PoB2/TreeData/0_5" path/to/data.json path/to/python`. The artwork conversion needs Node's Zstandard support and Pillow; it reads DDS texture arrays and executes no upstream Lua. Source and output hashes are retained in `treeView.art`. Small icons/frames use lossless WebP; large backgrounds use quality-88 WebP. Assets are local, lazily loaded, and compatible with a Pages project base path.

Edit `ui/build-review.js`, `ui/passive-tree-canvas.js` and `ui/build-review.css`, then run `node tools/build-review-ui.cjs`. The renderer and style remain embedded in the single HTML entry point so existing local installations can load them without restarting a credential-bearing server. Tests verify that the embedded versions match their sources, assets match recorded hashes, zoom anchors remain fixed, and connection previews leave allocations unchanged. Keyboard controls on the canvas: arrows pan, +/- zoom, Home fits the build. Touch supports pan and pinch.

Native input checks and tree-source geometry serve different purposes; neither establishes universal in-game legality of removing an alternate-start jewel. Decorative mastery artwork is not presented as an allocatable point.
