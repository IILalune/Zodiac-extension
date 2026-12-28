<p align="center">
  <img src="./media/zodiac.png" width="88" alt="Zodiac pixel constellation">
</p>

<h1 align="center">Zodiac</h1>
<p align="center">Linked Markdown notes and code dependency graphs in VS Code.<br>
<em>A LaLune Dorée product</em></p>

<p align="center">
  <a href="https://github.com/IILalune/Zodiac-extension/raw/Projects/downloads/zodiac-2.2.4.vsix"><strong>Download Zodiac 2.2.4</strong></a> ·
  <a href="https://github.com/IILalune/Zodiac-extension/blob/Projects/manual.md">Manual</a> ·
  <a href="#supported-languages">Languages</a> ·
  <a href="https://github.com/IILalune/Zodiac-extension/blob/Projects/reference.md">Full reference</a>
</p>

Open a folder and follow the connections between your notes, source files and local resources. Start with a design note, jump to the header it mentions, then see which classes inherit from it. Zodiac reads the files in your workspace without a separate database or account.

![A highlighted year note connects to twelve months and 365 daily notes.](./docs/images/calendar.png)

*Hover over the year to see two levels of links. Arrows lead to the months. Finer lines reach the daily notes.*

## Install

1. [Download the VSIX](https://github.com/IILalune/Zodiac-extension/raw/Projects/downloads/zodiac-2.2.4.vsix). You need VS Code 1.85 or newer.
2. Open the Command Palette with **Cmd+Shift+P** on macOS or **Ctrl+Shift+P** on Windows and Linux. Run **Extensions: Install from VSIX…** and select the download.
3. Choose **File → Open Folder**, then run **Zodiac: Open Graph**. Choose **All files** to see the whole workspace.

**Graph shortcut** · Press **Cmd+K**, then **Cmd+G** on macOS. Use **Ctrl** in place of **Cmd** on Windows and Linux.

## Write in Live Preview

Markdown opens in Live Preview by default. Click a line to edit its syntax and move away to see it formatted. Use the **`</>`** button for VS Code’s source editor or **Read** for a rendered page. Plain text files still open in the standard editor.

![Live Preview showing Markdown on the active line, a rendered heading, a callout and tasks.](./docs/images/live-preview.png)

Type `[[` to link a note, add a tag like `#project`, or open **Properties** to edit YAML. Use **Zodiac: Show Backlinks** to see which files point to the current note.

**Using an Obsidian vault?** Open the vault root in VS Code. Both apps share the same files. Save before switching between them to avoid conflicting edits. Zodiac reads [selected vault preferences](./reference.md#working-alongside-obsidian) and leaves community plugins to Obsidian. To include code, turn off **Filters → Markdown only**.

## Follow a class through a project

Hover over a class file, then choose **Family tree → Open graph**. Parents appear above children. Click a class to open its declaration, or use **↥** next to a method in the outline to find a matching parent method.

![A vertical inheritance graph with Shape above Circle and Square, and three generations below Circle.](./docs/images/inheritance.png)

Try it with [Orbit Lineage](./examples/Orbit-Lineage). Open that folder, select `Circle.h`, then run **Zodiac: Open Graph**. **Pin** the outline to keep it in place. Hold **Space** to see the highlighted connections behind it.

## Supported languages

Zodiac uses static pattern matching to find local dependencies. The table describes what it looks for in each language.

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

**Class outlines and inheritance** cover common declarations in C++, Python, JavaScript, TypeScript, Java, Kotlin, C#, Swift and PHP. For some other files Zodiac can use symbols from your installed VS Code language provider.

**Cross-language links** can connect C++ to a shader, Python to YAML, or JavaScript to JSON. To link code to a note explicitly, write `// [[Design]]` in a C++ comment. Generated paths, complex macros and ambiguous names can leave gaps. See the [resolution limits](./reference.md#resolution-and-limits).

## Explore the examples

Clone or [download the source](https://github.com/IILalune/Zodiac-extension/archive/refs/heads/Projects.zip) and open one sample folder at a time. No project build is required.

| Folder | Try this |
| --- | --- |
| [Orbit Vault](./examples/Orbit-Vault) | Open `Start.md`, enable tags and search for `#project`. |
| [Orbit Lab](./examples/Orbit-Lab) | Follow `engine/main.cpp` to a shader and its shared include. |
| [Orbit Lineage](./examples/Orbit-Lineage) | Trace the inheritance chain from `Shape` to `Medal`. |

## Build from source

Use Node.js 22 and npm on macOS, Linux or a compatible POSIX shell.

```sh
npm ci
npm test
npm run pack
```

The build writes `zodiac-2.2.4.vsix` at the repository root. The internal extension ID remains `local-workbench.code-orbit` so existing Code Orbit installations can upgrade in place.

## License and credits

Zodiac’s code is available under the [MIT License](./LICENSE). The LaLune Dorée name and original artwork are [reserved separately](./BRANDING.md). See [third-party notices](./NOTICE.txt) for bundled libraries.

Zodiac is an independent project inspired by Obsidian. It is unaffiliated with Obsidian and Microsoft.
