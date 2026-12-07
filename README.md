# nanox

**`nano`, rendered like a native GPU app — right inside your terminal.**

![nanox rendering Markdown inside Ghostty](docs/preview-markdown.png)

## Why

Most of the time you open a file from the shell, you don't want an IDE. You want to read a `README.md`, inspect a config or source file on a remote box, scan a patch, or make a quick edit and get back to your prompt.

So you reach for `nano`, `less`, or `cat` — and immediately fall back to a 1980s grid of monospace character cells. Reading prose or Markdown tables in a cell grid is exhausting, long files feel cramped, and bouncing out to a separate desktop app breaks your flow (and stops working the moment you're SSH'd into a Linux server).

Modern terminals like **Ghostty** and **Kitty** broke that ceiling. Because they speak the Kitty Graphics Protocol, a terminal app no longer has to pretend it's a VT100 — it can render real typography, smooth scrolling, and native GPU frames directly inside your terminal pane.

`nanox` is built for those everyday terminal moments using Zed's GPUI (via [GPUIX](https://gpuix.dev/#run-in-a-terminal)):

- **Zero new habits.** Keep your `nano` muscle memory — `nanox +42 file.ts`, `^W` to search, `^O` to save, `^X` to exit. No modes to memorize, no config files to maintain.
- **Built for reading first, editing in one keystroke.** Markdown opens rendered with real headings, tables, and clickable links; code opens cleanly highlighted; diffs open structured. Press `^E` to edit or `^P` for live side-by-side preview whenever you need to change something.
- **Never leave your terminal — even over SSH.** Works inline in Ghostty and Kitty locally or over SSH from a remote Linux machine, and falls back to a native desktop window (`-w`) anywhere else.

| Code (`nanox src/cli.tsx`) | Live Split Markdown (`nanox -s README.md`) |
| --- | --- |
| ![nanox code view in Ghostty](docs/preview-code.png) | ![nanox split Markdown editing in Ghostty](docs/preview-split.png) |

## Quick Start

Requires [Ghostty](https://ghostty.org/) or [Kitty](https://sw.kovidgoyal.net/kitty/) for inline terminal rendering (pass `-w` in any other terminal to open a native window instead).

```bash
# Try it with Bun
bunx nanox README.md
bunx nanox src/app.ts

# Or build & install a standalone binary from source (~/.local/bin/nanox)
git clone https://github.com/IsakWesterlund/nanox.git
cd nanox
bun install
bun run install-global
```

## Reference

<details>
<summary><strong>Keybindings</strong> (nano-compatible)</summary>

| Shortcut | Action |
| --- | --- |
| `^X` / `Cmd+Q` / `q` | Exit (prompts to save if modified) |
| `^O` / `Cmd+S` | Write Out (Save / Save As) |
| `^W` / `Cmd+F` / `/` | Where Is (live search with highlights) |
| `^\` / `Alt+R` | Find & Replace |
| `^_` / `Cmd+G` / `:` | Go To Line |
| `^E` / `e` / `i` | Toggle Edit / View |
| `^P` / `s` | Toggle Split live preview |
| `^M` | Toggle Markdown Rendered / Source |
| `^R` / `Cmd+O` | Open another file |
| `^T` | Toggle Dark / Light theme |
| `^N` / `l` | Toggle line numbers |
| `^V` / `^Y` | Page Down / Page Up |
| `^G` / `?` | Toggle Help overlay |

</details>

<details>
<summary><strong>CLI Options</strong></summary>

```text
nanox [options] [+LINE] [file]

Options:
  +LINE                 Start at line number LINE (nano-compatible)
  -v, --view            Open in read-only view mode
  -e, --edit            Start directly in edit mode
  -s, --split           Start in side-by-side edit + live preview mode
  --source              Start markdown/diff files in syntax-highlighted source view
  -w, --window          Open in a native GPUI desktop window instead of inline terminal
  -t, --terminal        Force inline terminal mode (default)
  --theme <dark|light>  Color theme (default: dark)
  --lang <language>     Override syntax highlighting language
  -l, --linenumbers     Show line numbers (default: on)
  --no-linenumbers      Hide line numbers
  -h, --help            Show help
  -V, --version         Show version
```

</details>

<details>
<summary><strong>Development</strong></summary>

```bash
bun run start README.md   # Run from source
bun run build:cli         # Build bunx/npm bundle (dist/cli.mjs)
bun run install-global    # Compile standalone binary to ~/.local/bin/nanox
bun run typecheck         # Type-check
bun test                  # Run test suite
```

</details>
