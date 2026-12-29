# Zodiac · Full reference

[Manual](./manual.md) · [Vault settings](#working-alongside-obsidian) · [Writing](#live-preview) · [Code](#automatic-dependencies) · [Graph](#graph-settings) · [Commands](#commands) · [Troubleshooting](#troubleshooting)

**A LaLune Dorée product**

Zodiac is an independent VS Code extension inspired by Obsidian. It recreates familiar parts of the linked-note and graph experience for people who write and code in the same workspace. It is unaffiliated with Obsidian.

Zodiac connects notes, source files and attachments in the folder you open in VS Code. Markdown opens in Zodiac Live Preview by default. TXT opens in VS Code’s standard text editor. The graph has its own editor tab.

## Install or update

The official extension ID is `LaLuneDoree.Zodiac`. Disable or uninstall the preview extension `local-workbench.code-orbit` first to avoid duplicate commands. Existing `codeOrbit` settings and keyboard shortcuts still apply.

1. Open the Command Palette with **Cmd+Shift+P** on Mac or **Ctrl+Shift+P** on Windows and Linux.
2. Run **Extensions: Install from VSIX…** and choose `zodiac-0.1.0.vsix`. Reload VS Code if prompted.
3. Choose **File → Open Folder** and open your notes or project folder. Close and reopen tabs left over from an earlier version.
4. Run **Zodiac: Open Manual** for everyday examples and controls or **Zodiac: Open Reference** for this guide.

## Open an Obsidian vault

Open the vault folder itself in VS Code. Zodiac reads your files locally. It does not need to change your Obsidian settings or maintain a separate note database. You can open the same Markdown files in either app. Save changes before switching apps to avoid conflicting edits.

### Working alongside Obsidian

You can keep both apps open. They share the Markdown files on disk. Editing the same note in both apps at once can cause conflicts. Zodiac never runs Obsidian community plugins, imports their settings or writes to your vault configuration.

When one vault is open at its root, **Zodiac › Vault Settings** reads selected preferences from the standard configuration folder.

- From `.obsidian/app.json`, Zodiac uses the default new-note folder in the editable **New Note** prompt and the link path format (shortest, relative or vault-root) for Markdown wikilink suggestions. A path you enter takes priority.
- From `.obsidian/graph.json`, Zodiac uses saved preferences for tags, attachments, orphan notes, unresolved links and arrows as initial graph defaults. Your saved Zodiac graph controls take priority. After changing these defaults, reopen the graph. **Reset** applies defaults and clears custom color groups.
- Other settings, themes, hotkeys and plugin behavior are separate. Disable **Zodiac › Vault Settings** to ignore these preferences. The graph can still detect a vault by its folder.

### Writing in Markdown source

- Type `[[` and choose a filename or YAML alias. Choosing the alias “Start here” for Overview inserts `[[Overview|Start here]]`.
- Type `[[Design#` or `[[#` to pick a heading in another note or the current note. Cmd/Ctrl-click a link to navigate to a matching heading or block ID.
- Type a space then `#` to suggest existing tags. Use **Ctrl+Space** to request suggestions manually.
- Type `zcallout`, `ztask`, `zmark` or `zembed` and select the Zodiac snippet from suggestions. Tab moves between fields.

### Graph filters

Press **F** in the graph and expand **Filters**.

| Option | Default | What it does |
| --- | --- | --- |
| Include hidden files | Off | Skips dotfiles and files inside dot-folders anywhere below the workspace root. Their contents, links, tags and backlinks are excluded from the index. |
| Markdown only | On for a single workspace folder containing a root .obsidian directory | Limits the graph to Markdown notes and their optional tags, unresolved targets and attachments. Visible JSON backups, code and TXT files stay out of this graph. Turn it off to explore a mixed project. |
| Tags | Off | Shows a shared node for each indexed tag. Searching by tag works even with this switch off. |
| Existing files only | Off | Turn on to hide unresolved links. |

The graph remembers these choices per workspace. **Reset** restores the defaults and clears custom color groups. Markdown only is a display filter. It does not remove files from VS Code or the Quick Switcher. To see a hidden JSON backup, turn Markdown only off and Include hidden files on. If the vault uses a custom configuration folder or you opened several folders, select Markdown only manually.

Hidden means a path component starting with a period, such as `.backup`, `.obsidian` or `.cache`. VS Code file exclusions and the extension’s built-in exclusions for .git, node_modules, .venv, build, target, dist, out and vendor still apply. The setting does not read Finder-only hidden flags, import Obsidian’s exclusion rules, or change Explorer visibility.

## Start with an empty property block

In Markdown source, type `---` on the first line and press **Enter twice**. Zodiac inserts the following block and places the cursor on the empty line. Press **Tab** to move into the body. Existing text below the block is preserved. The shortcut does not expand in TXT or replace a recognized property block.

```yaml
---

---
```

Add only the fields you need. For example, put `tags: [project, project/rendering]` between the lines. Save with **Cmd+S** or **Ctrl+S**.

## Tags, links and code comments

A tag connects files to a shared topic. A wiki link points directly to a file. Both are read from the text you write. When you change the text, the graph rebuilds its in-memory connections. Repeating a tag in the same file creates just one tag connection.

- In a note, write `#project` or `#project/rendering`. A space after the hash makes a Markdown heading. In YAML use a list without the leading hash. Inline code and fenced code examples are ignored.
- Search the graph for `#project`, `tag:project` or `tag:#project`. All three match the parent and nested tags. Tags are case-insensitive. Use underscores or hyphens instead of spaces. A number alone does not make a tag.
- Click a tag node to see its linked files under **Backlinks**. Choose **All files** first for a vault-wide search.
- Write `[[Design]]` for Design.md or `[[example.h]]` for a header. The target file does not need a return link. It gets a backlink automatically.
- In source files, manual tags and wiki links are read from recognized comments by default. In C++ use `// #project [[Design]]`. In Python use `# #project [[Design]]`. The first hash starts the Python comment. The second introduces the tag.
- Zodiac still detects imports, includes and literal resource paths in actual code. A C++ `#include` is an include dependency, not a tag. An attribute like `[[nodiscard]]` is not a note link. Comment detection is lightweight and may miss unusual language syntax.
- To restore the old whole-file wiki-link scan, turn off **Zodiac: Comment Links Only** in VS Code Settings. Code tags remain comment-only.

To experiment, open **examples/Orbit-Vault** from the repository as the workspace, and follow **Start.md**. The default All files graph shows two notes and one link. The demo includes a hidden backup and visible JSON file for testing the two filters separately.

See also [Obsidian tags](https://obsidian.md/help/tags) and [Obsidian graph view](https://obsidian.md/help/plugins/graph).

## Link two files

Create `Design.md` and type `[[Project plan]]` in it. In the source editor, **Cmd-click** or **Ctrl-click** the link to open its target. Run **Zodiac: Show Backlinks** in Project plan to find Design. These links work in code comments too.

| What you want | What to type |
| --- | --- |
| Link a plain text file | `[[Checklist.txt]]` |
| Link a code file | `[[code.cpp]]` |
| Connect code to a note | `// [[Design]]` |
| Link a heading | `[[Design#Interface]]` |
| Embed a note in Reading View | `![[Design]]` |
| Add a nested tag | `#project/design` |

For files with the same name, include enough of the folder path to distinguish them. C and C++ links such as `#include <code.h>` and `#include "code.h"` are detected automatically.

## Explore a class without leaving the graph

Hover over a source or header node for about a third of a second. Its direct links light up immediately. If the file has an outline, a small card appears beside the node. Move into the card to scroll or follow a link. Move away, start dragging, or press **Escape** to close it. Switch off **Display → Hover outlines** to keep just the connection highlighting.

### Resize the card or see behind it

- Use **−** and **+** in the outline header to scale the text and card together. For precise adjustments, go to **Display → Outline size (%)**. The range is 75–150%. Narrow panes cap the card width to keep it on screen.
- Click **Pin** on each file you want to compare. Each pinned node gets a double ring and keeps its links highlighted as you pan or zoom. Drag each title to move its outline. Click **Pinned** to release one, **×** to close one or **Escape** to close them all. Changing the graph or opening settings clears the pins.
- Hold **Space** to hide the outline and controls while keeping the highlighted nodes, filenames and arrows visible. Release to restore the controls. Highlighted arrows always show the direction of the underlying file link. **Display → Arrows** controls arrows on the rest of the graph.
- The outline looks for free space near the selected node. Drag its filename to reposition it.
- New outlines default to an opaque background. Previously saved transparency is preserved. Set **Display → Outline background (%)** to **100** for maximum readability. Use a lower value to make the card more transparent while keeping text readable. Size and background preferences are remembered per workspace.

### Navigate the outline

- Click a method signature to open its source line. The number on the right is its line in the file.
- A small **↥** opens the matching parent method. **↥?** marks an inferred override and **◇** marks a matched interface or protocol method. Hover over the symbol for the full signature. An unlinked arrow indicates an explicit override without a uniquely resolved parent method.
- Expand **Inherited** to find additional candidate methods in the ancestors.
- Open **Family tree** to follow connected classes across the workspace, even beyond the current graph depth. Choose **Open graph ↗** beside **Family tree** to open the inheritance graph. Parents appear above their children. Hover or focus a class to highlight its direct connections. Hover to see its file and line number. Click a class to open its declaration.
- Drag the background to pan. Scroll to zoom around the pointer, or use **−** and **+**. **Fit** restores the whole graph. Keyboard shortcuts include arrow keys to pan, **0** to fit, **Tab** to browse classes, **Enter** to open and **Esc** to close.
- Colors describe the relationship to the class you hovered. The current class is gold, its parent is blue, a grandparent is violet, siblings are rose, children are mint, grandchildren are peach and great-grandchildren are orchid. More distant generations have numbered labels. Other branches are labeled Relative. Dark themes use luminous highlights with dark text on active rows and cards. Light themes reverse the contrast with deep colors and light text. The graph applies these colors temporarily to visible family files. When several classes share a file, use the tree for individual relationships.
- The tree follows all resolved local parent and child declarations, including sibling branches. Multiple inheritance can put a class under two parents. The graph draws one card with links from both parents. In the compact list, ↪ marks a repeated class. Unresolved bases stay as plain text.

Try **examples/Orbit-Lineage** from the repository. Open that folder, open **Circle.h** and run **Zodiac: Open Graph**. Hover over **Circle.h**. In the expanded family, trace Shape → Circle → Disk → Badge → Medal. Square is a sibling of Circle. Click the arrow beside area() to jump to Shape.h.

**Filters → Inheritance links** controls extra links from subclasses to parent files. If an import or include already connects the files, Zodiac keeps the original connection instead of drawing a duplicate.

### Animation

Use the circular play button below the sliders icon to replay the current graph. The selected node or a highly connected node appears first, then its neighbors and the remaining files. This is a visual traversal, not a file creation history. Press **Escape** to show the complete layout. The **Animate transitions** control governs automatic easing, gliding and highlight fades. Replay is an explicit action.

### Outline coverage

The built-in scanner handles common declarations in C++ (including separate headers and definitions), Java, C#, Python, TypeScript, JavaScript, Kotlin, Swift and PHP. It follows local class ancestors and uses declaration names, parameter lists and common override markers. For notes, the card lists headings. If the scanner finds no symbols, Zodiac asks VS Code's installed language provider for methods and functions. Some files have no outline.

The scan is static. Complex templates, macros, overloads, extensions, nested classes, visibility rules and dynamic dispatch can produce incomplete or incorrect matches. Ambiguous class names may have no linked target. Files above 650,000 characters skip the built-in outline scan. Use your language tooling for authoritative type information.

## Automatic dependencies

Open the project folder and run **Zodiac: Open Graph**. No build, compiler or running server is required. Choose **All files** for a workspace overview. Shift-click a node to see **Outgoing** and **Backlinks**. A connection is labeled by how it was found.

| Label | Meaning | Example |
| --- | --- | --- |
| import | A module, package or type used by the source file | Python module → helper module |
| include | A local header or shader include | C++ → header |
| resource | A literal file reference | Python → YAML, HTML → JavaScript |
| wiki or markdown | A link you wrote | Design note → source file |
| tag | A shared tag | Note → #project |

In **Filters**, toggle **Imports and includes** or **File references** independently. Turn on **Attachments** for images, fonts and other binary assets. Config files and shader sources appear under **Source files**. Use **Display → Arrows** to see direction. Local **Outgoing** follows dependencies. **Incoming** shows the files that depend on the selected file.

### Language reference

| Language | Patterns the scanner recognizes |
| --- | --- |
| C, C++, Objective-C and CUDA | Quoted and angle-bracket includes, preprocessor imports, literal shader and data paths |
| Python | Import lists, aliases, dotted packages, relative imports and package initializers, including .pyi stubs |
| JavaScript and TypeScript | Static imports, re-exports, literal dynamic imports and require calls. Includes JSX, TSX, local index files and common .js to .ts mappings. The @/ prefix maps to src/ |
| Rust | External mod declarations, simple use paths with crate, self or super, and literal include!, include_str! and include_bytes! paths |
| Java and Kotlin | Package and type declarations, explicit imports, Java static imports, wildcard and same-package type references |
| C# | Namespace and type declarations, using directives, aliases, using static and referenced local types, including partial definitions |
| Go | Single and grouped imports, aliases, local module paths from go.mod and simple go:embed paths. Package links point to non-test Go source files |
| Swift | Named imports matching a local module folder and type references in the same folder or Swift Package Sources target. Module imports can link several source files |
| HTML | Local script, stylesheet, image, anchor, media, object and iframe paths in common HTML attributes |
| CSS, SCSS, Sass and Less | Explicit local paths in @import, @use, @forward and url() |
| GLSL, Metal and HLSL | Local preprocessor includes. Shader files such as .vert, .frag, .comp, .metal and .wgsl can also be referenced by path from other source files |
| Vue and Svelte | Common script imports and local markup or style references |
| PHP, Ruby, Lua and shell | Simple literal include or require forms, Ruby require_relative, Lua dotted module names and shell source or dot commands |
| Markdown and plain text | Wiki links, local Markdown links, embeds and tags |

### Cross-language example

Open the repository’s **examples/Orbit-Lab** folder in VS Code. The example is for exploring the graph. It does not require a build.

1. Open **Start.md**, run **Zodiac: Open Graph**, then choose **All files**. With default filters, expect 13 nodes and 13 links.
2. Search for **scene.json**. Select its result, then choose **Explore local graph**. Both **web/main.js** and **tools/report.py** refer to this JSON file. The files are linked through the resource they share.
3. Open **engine/main.cpp**. Set local depth to **2** and direction to **Outgoing**. Follow the reference to **moon.frag** and its include of **palette.glsl**.
4. Choose **All files**. Under **Groups**, add queries such as `ext:py`, `path:shaders` and `ext:json` and assign colors.

### Resolution and limits

Zodiac scans text in your workspace. It does not execute files, install dependencies or fetch external resources. A literal path like `open("settings.yaml")` can connect two files automatically. A computed path such as `open(prefix + suffix)` usually needs a manual link. A quoted filename in an example string can also create a link even if the program never loads it.

Local paths are preferred for relative references. Some languages allow a unique path suffix as a fallback. Duplicate suffixes are skipped and counted as ambiguous. Automatic links to files outside the index are omitted. Missing wiki links can still appear as unresolved nodes.

The scanner does not reproduce compiler or package-manager behavior. Custom aliases, build flags, generated sources, conditional compilation, package re-exports, versioned dependencies, macros, nested namespaces, glob patterns and overloaded names can cause missing or extra links. Package and type links are file-level estimates. For an explicit relationship, add a wiki link in a comment such as `// [[shaders/moon.frag]]` or `# [[config/scene.json]]`.

## Commands

| Command | Purpose |
| --- | --- |
| Zodiac: New Note | Create an empty Markdown file in your workspace. |
| Zodiac: Quick Switcher | Find a file by name, path, alias or tag. |
| Zodiac: Live Preview | Edit rendered Markdown with source on the active line. |
| Zodiac: Reading View | Render a note with properties, an outline and links. |
| Zodiac: Switch to Source | Return to the standard editor from Live Preview or Reading View. |
| Zodiac: Open Graph | Explore the current file or workspace. |
| Zodiac: Show Backlinks | Find files that point to the active file. |
| Zodiac: Open Manual | Open the everyday guide. |
| Zodiac: Open Reference | Open this detailed guide. |

## Graph and editor

The graph opens in the active editor group. Run the command again to reuse its tab. Local mode follows the active file. Both modes use the same physics and momentum. Drag or throw any node, including the selected file. Drag the empty canvas to pan. Choose **Fit** to center the local view again. Set **Zodiac › Follow Editor** off to keep the same focus. All files stays global. Use the sliders icon to select **LaLune Dorée** (midnight and gold, default), **LaLune Dorée Light** (cream and bronze), **VS Code**, **Gold** or **Ocean**. The choice is saved in your VS Code user settings.

## Explore

Run **Zodiac: Open Graph** or press Cmd+K then Cmd+G on Mac (Ctrl+K then Ctrl+G elsewhere). With an indexed file active, you start in its local graph. Choose **All files** for the workspace.

- Drag nodes to rearrange the network, drag empty space to pan and scroll to zoom. Hover for names. Click a file to open it in the same editor group. Shift-click to inspect links without opening it. Local view recenters on the selected file.
- Press **F** or use the sliders icon to search by path or property (for example, `reviewed:false`). Toggle tags, unresolved links, attachments, isolated nodes, arrows, labels or file colors. Use depth and direction in local mode. Escape closes the panel.
- Shift-click a file for incoming, outgoing and distinct file counts. The direct count uses the union of incoming and outgoing file neighbors in the filtered workspace before local depth and direction crop the view. Two links to one file, even in opposite directions, count once. A tag or unresolved target does not enlarge a file. Changing filters can change the counts.
- **Display → Emphasize Markdown hubs** is on by default. In a calendar, 2026 links to 12 months and reaches 365 days through them. The year gets a larger circle than any month. The rule uses links in either direction and works with any filenames. It changes visual size without adding links or changing direct counts. Shift-click a boosted note for its two-link reach.
- Only real Markdown notes count toward the bonus. Count distinct notes exactly two links away, subtract the size of the largest single branch and multiply the remainder by 0.75. This prevents daily notes from gaining size just because they link to a busy month. With hub emphasis on, notes get another 2% in diameter for each doubling of the weighted file count, up to 10% at 32. Notes with zero or one connection stay the same size. Turn the option off for direct counts alone.
- Hover or pin a Markdown note with hub emphasis enabled to see two levels of links. Direct links have arrows. Smaller notes two steps away stay visible with finer connecting lines. Hold **Space** to see the whole branch behind the outline. In local mode set **Local depth** to at least **2** to include that second level.
- The base radius is 1.85 + 0.88 × log₂(1 + distinct files + bonus) before zoom and the Node size slider. This keeps small changes visible and slows growth for large hubs. A ring marks selection without changing the radius. Muted nodes represent unresolved links or attachments. Fit restores automatic framing after a zoom or drag.

## Graph settings

Press **F** or click the sliders icon. Preferences, color groups and expanded sections are saved in VS Code workspace storage. The theme uses your user settings. Search text and camera position are temporary.

- **Filters** narrow the visible files. Local mode keeps its center. Search supports plain text, paths, YAML properties and the queries below.
- **Groups** colors matching nodes. The first matching group wins. Combine terms with spaces, for example `path:src ext:cpp`, `type:note tag:engineering`, `file:overview` or `reviewed:false`. The center and hover highlights take priority.
- **Display** adjusts arrows, text fade, size, thickness, file colors, theme and animated transitions.
- **Forces** includes a Momentum slider for pan and node release. Flick to glide, click to stop, or set Momentum to zero. Animate transitions must be on for inertia. This section also adjusts centering, repulsion, link strength and link distance. The first local view starts with neighbors in a circle, then lets them move freely. Shared nodes retain their positions as you navigate.

Reset restores graph controls and removes custom groups in this workspace. Fit restores framing after pan or zoom.

## Live Preview

Open a Markdown file to start in Live Preview. Click **</>** to switch to Source. In Source, use the **Open Preview** icon in the editor toolbar (tooltip **Zodiac: Live Preview**) to switch back. From Reading View, click **Live Preview**. The line with the cursor shows its Markdown. Click another line or use the arrow keys to see the previous line rendered. Changes use the same VS Code document, so you can save with **Cmd+S** or **Ctrl+S**.

- Edit headings, emphasis, strikethrough, highlights, inline code, lists, checkboxes, quotes, simple callouts, tags and links. Type `[[` for note suggestions. Cmd/Ctrl-click a rendered link to follow it.
- Click a checkbox to update the task. Use **Properties** for YAML. **Read** opens the full rendered view. **</>** returns to VS Code’s text editor for raw Markdown, YAML, snippets and editor extensions.
- If a previous file association overrides Live Preview, right-click an MD tab and choose **Reopen Editor With… → Configure default editor → Zodiac Live Preview**. Choose **Text Editor** to switch the default back. TXT behavior is unchanged.
- Tables, note and image embeds, and some multi-line syntax have a simpler representation in Live Preview. Use **Read** for full table and embed rendering. If another app changes the same text during an edit, copy your draft before reloading.

## Optional reading view

In the source editor, type `[[` for file suggestions. Cmd/Ctrl-click a wiki link in source. Try `[[Design#Interface|API]]`, `![[Design]]`, `![[photo.png|400]]`, `#project/tag`, `==highlight==` and `%%private comment%%`. Use `// [[Design]]` in code. C/C++ includes add automatic links. The reader shows an outline, backlinks and outgoing links.

Click task boxes or edit top-level YAML properties in the reader. Use Save and Undo as usual. Property edits can reformat YAML. Lists use commas as separators. Edit nested data in source. Notes remain plain Markdown. No database or account is required.

## Scope

The graph indexes Markdown, common source files and selected attachments in open folders. It skips dependency and output folders and unopened text files larger than 2 MB. Local paths take priority for quoted includes, then unique suffixes. Compiler macros and include search paths are not evaluated. Manual wiki links in source files default to recognized comments.

The reader supports one level of whole-note embeds, local raster images and basic callouts. Section embeds are links. Raw HTML and remote images are disabled. There is no automatic rename rewriting, Obsidian plugin support, Mermaid or math typesetting. Very large graphs can be slower.

## Troubleshooting

- **A file still opens in the old writer.** Right-click its tab, choose **Reopen Editor With… → Configure default editor** and select **Text Editor**. Do this separately for each affected extension if you previously set explicit associations.
- **The template did not appear.** Check that the language indicator says Markdown. Use one cursor on line 1, type exactly three hyphens and press Enter twice. Pasting a complete block does not trigger expansion.
- **The graph looks empty.** Open a folder, choose **All files**, clear the search, check Filters, then choose **Fit** and **Refresh**.
- **A file is missing from the graph.** Check the file extension and excluded folders. For images, enable Attachments. For missing targets, turn off Existing files only.
- **The graph moves too much.** Reduce Momentum under Forces or turn off Animate transitions under Display.
