# Zodiac

[Write](#write) · [Connect](#connect) · [Explore](#explore) · [Code](#code) · [Settings](#settings)

Choose **File → Open Folder** and open your project or Obsidian vault. To find any Zodiac command, press **⌘⇧P** on Mac or **Ctrl+Shift+P** on Windows and Linux, then type `Zodiac`.

## Write

Open a Markdown file or run **Zodiac: New Note**. In **Live Preview**, the line you’re editing shows its Markdown. Move to the next line to see the formatting.

| Action | Control |
| --- | --- |
| See the whole note formatted | **Read** |
| Edit the raw Markdown | **`</>`** |
| Return to inline editing | **Zodiac: Live Preview** |
| Add a date, status or tag | **Properties → Add property** |

TXT files open in VS Code’s text editor.

<details>
<summary>Working with an Obsidian vault</summary>

Open the vault folder itself. Zodiac and Obsidian share the same files, so save a note before editing it in the other app. Zodiac reads selected vault settings and leaves community plugins to Obsidian.

In Source, type `---` on the first line and press **Enter twice** for an empty properties block.

</details>

## Connect

Create two notes, `2026.md` and `January.md`. In **2026**, write one line.

```md
Start the year with [[January]]. #calendar
```

Type `[[` to choose a note. **⌘-click** or **Ctrl-click** the link to open January. Run **Zodiac: Show Backlinks** there to find 2026.

A link points to one file. A tag groups notes by topic. Add `#calendar` to other notes to find them together.

## Explore

Run **Zodiac: Open Graph**. The graph opens in a tab in the same editor group. Run the command again to return to it. Choose **All files** to see the whole folder.

- **Hover** to highlight connections. **Click** to open a file.
- **Shift-click** to inspect incoming and outgoing links.
- **Drag** a node to move it, or drag the background to pan. Scroll to zoom.
- **Pin** an outline, then hover over another file and pin it too. Drag the titles to arrange them. Hold **Space** to see the links, **×** closes one outline and **Esc** closes all.

<details>
<summary>Why is one note larger than another?</summary>

Nodes grow as more files link to them or from them. Markdown notes also get a boost for connecting several branches.

Try linking 2026 to each month, then each month to its daily notes. Set **Filters → Local depth** to **2** and hover over 2026. The months have arrows and the days appear on finer lines.

</details>

## Code

Zodiac follows imports and includes automatically. To connect a source file to a note, add a link in a comment.

```cpp
#include "Account.h"
// [[Design]] #banking
```

Hover over a class file to see its methods. Click a method to open its source line. Beside **Family tree**, choose **Open graph ↗** to see parents above their children. Click a class to jump to its declaration.

## Settings

Press **F** in the graph to search or open the sliders menu. Try `#calendar` or `ext:cpp`.

- Use **Filters** to choose which files appear. In a vault, turn off **Markdown only** to include code.
- **Display** changes the theme, labels and node size.
- Use **Forces** to adjust spacing and momentum.

If you lose your place, clear the search and choose **Fit**.

---

[Explore the full reference](./reference.md) · **Zodiac: Open Reference**

*A LaLune Dorée product*
