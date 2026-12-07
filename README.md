# nanox

Sometimes you just want to read a file without leaving the terminal — without squinting at raw Markdown or jumping into a full editor. **`nanox` is built for that.**

![nanox rendering Markdown inside Ghostty](docs/preview-markdown.png)

## Why

When you're working in the shell, opening a file is usually a five-second detour: check a `README.md`, inspect a config on a remote server, skim a diff, or tweak a few lines and get back to your prompt.

You don't want to spin up an IDE for that. But reaching for `cat`, `less`, or `nano` drops you straight into a grid of monospace cells where prose is tiring to read, Markdown tables fall apart, and long files feel cramped.

Ghostty and Kitty can render real GPU frames directly inside the terminal via the Kitty Graphics Protocol. `nanox` uses Zed's GPUI (through [GPUIX](https://gpuix.dev/#run-in-a-terminal)) so reading and quick edits feel like a native app, right where your cursor already is:

- **Readable by default.** Markdown opens rendered with real typography, tables, and clickable links. Code opens syntax-highlighted. Diffs open structured.
- **Edit when you need to.** Hit `^E` to edit or `^P` for a live split preview, with the `nano` shortcuts you already know (`^W` to search, `^O` to save, `^X` to leave).
- **Works where your shell is.** Runs inline in Ghostty and Kitty locally or over SSH from a remote Linux box, and falls back to a native desktop window (`-w`) anywhere else.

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
