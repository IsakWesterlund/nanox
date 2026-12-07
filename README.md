# nanox

A GPU-accelerated `nano` alternative for **Ghostty (`libghostty`)** and **Kitty** terminals, powered by [GPUIX](https://gpuix.dev/#run-in-a-terminal) (Zed's GPUI + React).

Type `nanox file.ts` or `nanox README.md` instead of `nano` to get native GPU-rendered syntax highlighting, rich GitHub-Flavored Markdown rendering, live split editing, unified diff viewing, and instant search highlights right inside your terminal — with familiar `nano` shortcuts.

![nanox rendering Markdown inside Ghostty](docs/preview-markdown.png)

## Screenshots

| Syntax-Highlighted Code | Live Split Markdown Editing |
| --- | --- |
| ![nanox code view in Ghostty](docs/preview-code.png) | ![nanox split Markdown editing in Ghostty](docs/preview-split.png) |

## Features

- **Runs inside your terminal** (`terminal: true` via the Kitty Graphics Protocol) — fills Ghostty / Kitty seamlessly, follows resizes, supports mouse wheel, drag-to-select + OSC 52 copy, paste, and Kitty keyboard events.
- **Native GPUI code rendering (`<code>`)** — Tree-sitter/Syntect syntax highlighting computed in Rust with crisp line numbers, horizontal panning, and zero lag.
- **Rich Markdown rendering (`<markdown>`)** — Headings, tables, blockquotes, task lists, strikethrough, autolinks, and syntax-highlighted fenced code blocks, plus live **Split** editing.
- **Unified Diff viewer (`<diff>`)** — Word-level diff highlights and collapsible files for `.diff` / `.patch` files.
- **Familiar `nano` shortcuts** — `^O` Write Out, `^W` Where Is (with GPU search highlights), `^\` Find & Replace, `^_` Go To Line, `^E` Edit/View, `^P` Split Live Preview, `^G` Help, `^V`/`^Y` Page Down/Up, and `^X` Exit with unsaved-changes confirmation.
- **Dark & Light Studio themes** — Switch on the fly with `^T` or `--theme light`.
- **Desktop window fallback** — Pass `-w` / `--window` to open a native GPUI window from any terminal.

## Quick Start

```bash
# Run immediately with bunx (Ghostty or Kitty)
bunx nanox README.md
bunx nanox src/app.ts

# Or install globally with Bun
bun install -g nanox
nanox README.md
```

### Local Development / Standalone Binary

```bash
# Run directly from source
bun run start src/App.tsx

# Build the bunx/npm CLI bundle (dist/cli.mjs)
bun run build:cli

# Build a standalone compiled binary and install to ~/.local/bin/nanox
bun run install-global
```

## Usage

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

## Keybindings

| Shortcut | Action |
| --- | --- |
| `^X` / `Cmd+Q` / `q` | Exit (prompts to save if modified) |
| `^O` / `Cmd+S` | Write Out (Save / Save As) |
| `^W` / `Cmd+F` / `/` | Where Is (live search with GPU highlights) |
| `^\` / `Alt+R` | Find & Replace |
| `^_` / `Cmd+G` / `:` | Go To Line |
| `^E` / `e` / `i` | Toggle Edit / View mode |
| `^P` / `s` | Toggle Split live-preview mode |
| `^M` | Toggle Markdown Rendered / Source view |
| `^R` / `Cmd+O` | Open another file |
| `^T` | Toggle Dark / Light theme |
| `^N` / `l` | Toggle line numbers |
| `^V` / `^Y` | Page Down / Page Up |
| `^G` / `?` | Toggle Help overlay |

## Development & Tests

```bash
bun run typecheck
bun test
```
