<p align="center">
  <img src="./docs/images/zodiac-constellations.png" width="100%" alt="Two constellations joined by a gold star">
</p>

<p align="center">
  <img src="./src/media/zodiac.png" width="112" alt="">
</p>

<h1 align="center">Zodiac</h1>

<p align="center"><sub>A LaLune Dorée product</sub></p>

<p align="center">Inspired by Obsidian. Link your notes and your code in VS Code.</p>

<p align="center">
  <strong><a href="https://github.com/IILalune/Zodiac-extension/raw/Projects/downloads/zodiac-0.1.0.vsix">Download Zodiac v0.1.0</a></strong> ·
  <a href="./manual.md">Manual</a> ·
  <a href="#supported-languages">Supported languages</a>
</p>

## Shortcuts

| Action | Mac | Windows / Linux |
| --- | --- | --- |
| Open the graph | `⌘K` then `⌘G` | `Ctrl+K` then `Ctrl+G` |
| Find all Zodiac commands | `⌘⇧P` then type `Zodiac` | `Ctrl+Shift+P` then type `Zodiac` |
| Hide the outline and keep connections highlighted | Hold `Space` | Hold `Space` |

## Why VS Code?

You know how you can link two notes in Obsidian with `[[Design]]` and see them connected in the graph?

What if you could do the same with your code?

Say you have `code.cpp` and `code.h`. Somewhere in `code.cpp`, you already have this line.

```cpp
#include <code.h>
```

That’s a link. Why write it twice just to see it on a graph?

The idea was to keep everything in one workspace. VS Code already handles your code, your terminal, your debugger and pretty much any file you throw at it. So it made more sense to bring Obsidian’s way of writing and linking notes over to VS Code.

And when you highlight the connections, they look a bit like constellations. Hence the name.

![A constellation of files in Zodiac’s light theme](./docs/images/constellation.png)

![The 2026 note, its twelve months and their daily notes](./docs/images/calendar.png)

## How to get started

Already using a preview build? Disable or uninstall `local-workbench.code-orbit` first. VS Code sees `LaLuneDoree.Zodiac` as a separate extension.

1. Download the VSIX above. You’ll need VS Code 1.85 or newer.
2. Open the Command Palette with **Cmd+Shift+P** on Mac or **Ctrl+Shift+P** on Windows and Linux. Run **Extensions: Install from VSIX…** and select the file.
3. Open your project folder or Obsidian vault. Run **Zodiac: Open Graph** to open the graph in a tab alongside your file tabs.

Already have a vault? Open the folder itself. There’s nothing to import. Both apps use the same Markdown files, so save your changes before editing the same note in the other app. Zodiac reads [some of your vault settings](./reference.md#working-alongside-obsidian). Obsidian community plugins still run in Obsidian.

If you only see notes, turn off **Filters → Markdown only** to see your code as well.

## Writing notes

Click a line to see the Markdown you’re editing. Move to the next line and it goes back to the formatted view. The **`</>`** button takes you back to VS Code’s source editor. TXT files open there as usual.

![Live Preview with Markdown visible on the line being edited](./docs/images/live-preview.png)

Type `[[` to link a file or add a tag like `#project`. You can even link a note from a code comment.

```cpp
// [[Overview]]
#include <code.h>
```

Now `code.cpp` connects to both `Overview.md` and `code.h`. Try it in the [sample notebook](./examples/Notebook).

## Reading someone else’s code

Say you’re looking at `PlainBox.h`. What does it inherit from? Does anything inherit from it? Where was `getItem()` originally defined?

Hover over the file in the graph. Click **↥** beside a method to jump to the matching parent method.

<p align="center">
  <img src="./docs/images/plainbox.png" width="660" alt="PlainBox.h in light mode, showing its methods, its parent BoxInterface and its children MagicBox and ToyBox">
</p>

For the whole hierarchy, click **Open graph** beside **Family tree**. Here’s what that looks like for `Circle` in the sample project.

![Circle inherits from Shape, with Disk, Badge and Medal below it](./docs/images/inheritance.png)

Try this with [Orbit Lineage](./examples/Orbit-Lineage). Click **Pin**, hover another file and pin that one too. Drag the titles to compare outlines side by side. Hold **Space** to see the connections behind them. **Esc** closes them all.

## Supported languages

| Language or format | Connections |
| --- | --- |
| Markdown, plain text | Wikilinks, relative links, embeds, tags and backlinks |
| C, C++, Objective-C, Objective-C++, CUDA | Local headers, includes, imports and literal resource paths |
| Python | Absolute and relative imports, packages and type stubs |
| JavaScript, TypeScript, JSX, TSX | Imports, re-exports, literal dynamic imports and `require` |
| Java, Kotlin | Imported types, wildcard imports and same-package references |
| C# | Namespaces, `using` directives and local type references |
| Swift | Local modules and types in the same source target |
| Go | Local packages, grouped imports and simple `go:embed` paths |
| Rust | Modules, simple `use` paths and literal include macros |
| PHP, Ruby, Lua | Common include and require patterns |
| Shell, Bash, Zsh | `source` and dot commands |
| HTML, Vue, Svelte | Local scripts, components, styles and media |
| CSS, SCSS, Sass, Less | Imports, module directives and `url()` |
| GLSL, Metal, HLSL | Local shader includes and file references |

The built-in **class outlines and inheritance graph** cover common declarations in C++, Python, JavaScript, TypeScript, Java, Kotlin, C#, Swift and PHP. Other languages may have outlines through your installed VS Code language extensions.

Links can cross languages too. In [Orbit Lab](./examples/Orbit-Lab), a C++ file loads a shader, and both Python and JavaScript read the same JSON file. Zodiac scans the source without running your project. Generated paths, macros and ambiguous names can be missed.

## More

- [Manual](./manual.md) · Writing, linking and navigating the graph
- [Full reference](./reference.md) · Settings, language details and troubleshooting
- [Sample vault](./examples/Orbit-Vault) · Try tags, backlinks and filters

## Build from source

With Node.js 22 and npm installed, run these commands from the project folder in a POSIX shell.

```sh
npm ci
npm run pack
```

Install the resulting `zodiac-0.1.0.vsix` with **Extensions: Install from VSIX…** in VS Code.

## Community

[Get help](./SUPPORT.md) · [Contribute](./CONTRIBUTING.md) · [Code of conduct](./CODE_OF_CONDUCT.md) · [Security](./SECURITY.md)

## License

[MIT](./LICENSE) covers the code. The LaLune Dorée name and artwork are [reserved separately](./BRANDING.md). See [third-party notices](./NOTICE.txt) for bundled libraries.

Zodiac is an independent project, unaffiliated with Obsidian or Microsoft.
