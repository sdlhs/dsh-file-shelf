# dsh-file-shelf

A single **file shelf** (中转站) inside DeepSeek Harness: pin any file from disk, open it with its own app in one click, remove it from the shelf without touching the file on disk.

> Status: works on **DeepSeek Harness 0.2.x** (developed and tested on **0.2.0-rc.2**, Windows desktop build). The shelf talks to DSH's built-in `/open-in-app/*` routes; if a future host renames them, "open" degrades to "copy path". Everything else (add / list / remove / storage) is plain HTTP on the host half and keeps working.

## What it looks like

A card in the left sidebar, right above your account row:

```
▤  中转站  3   ▾
```

Expand it and you get the shelf itself:

```
全部条目 3
────────────────────────────
一条龙 flow.py        PY · py     ✕
脚本清单              MD · py     ✕
论文初稿.pdf          PDF · 桌面   ✕
────────────────────────────
[ + 文件 ]   [ 刷新 ]
```

- Click a name → the file opens with its default Windows app.
- **Right-click a row → reveals that file in Explorer** (opens the containing folder and selects it). If the file was moved, it opens the folder it used to live in.
- `✕` → removes it from the shelf only; the file on disk is untouched.
- `+ 文件` → the system file picker (multi-select supported), picked files land on the shelf immediately.
- `刷新` → re-reads the shelf from disk (useful if something was added from another window).
- Hover a row to see the full path; the grey text on the right is `TYPE · parent folder`.

## Extras

- **＋ buttons in the right sidebar** — every row of the *Files* tree and the *document preview* toolbar gets a grey `＋` that pins that path to the shelf (turns into a green `✓` for a moment). Handy when you are already browsing files inside DSH.
- **An agent tool** — the host half registers `shelf_add`, so you can just tell the agent "把 E:\AFM data\py\flow.py 放进中转站" and it lands on the shelf. (`{ path, note }`)

## Design choices

- **One shelf for the whole app.** No per-conversation drawers — archiving a chat, opening a new one, or switching workspaces never hides your files.
- **The shelf stores absolute paths, not copies.** Files are never duplicated, renamed or deleted; the shelf is a list of pointers. If a file is moved or deleted outside, the entry stays and reports "打不开" (with the path copied to the clipboard).
- **Storage** is a single JSON file: `~/.dsh/shelf.json`

  ```json
  { "items": [ { "path": "E:\\AFM data\\py\\flow.py", "note": "", "added": "2026-12-05 12:10" } ] }
  ```

  Older per-conversation files are flattened and de-duplicated automatically on read.

## Install

Inside the app: **Plugins → Add plugin →** paste this repository URL (or the npm name) **→ Install → Enable now**, then restart DSH once (the host half is only loaded at startup).

```sh
# from a terminal, desktop profile
dsh plugin --profile desktop add https://github.com/sdlhs/dsh-file-shelf
```

Manual install: copy the folder into `~/.dsh/plugins/dsh-file-shelf`, add

```json
"dsh-file-shelf": "link:C:/Users/<you>/.dsh/plugins/dsh-file-shelf"
```

to `dependencies` of `~/.dsh/profiles/desktop/package.json`, append `"dsh-file-shelf"` to `dsh.profile.bundles`, and restart the app.

## Uninstall / disable

- Disable: create `~/.dsh/shelf.disabled` and restart (the host half then skips its routes and tool).
- Remove: delete the `dependencies` + `bundles` entries and the `- insert:` block in `~/.dsh/profiles/desktop/cordis.patch.yml`.

## Known limits

- **Windows-centric "open":** files are opened through DSH's `open-in-app` route (which picks Explorer / the default handler). On macOS/Linux the row falls back to copying the path.
- **The picker is the browser's file input**, so the dialog is the Chromium one, not a native Win32 dialog — this is deliberate: DSH's sandbox blocks GUI dialogs spawned by the host process.
- **Symlinks / network paths** are stored verbatim; they are not resolved.
- Routes live under `/plugins/dsh-file-shelf/*` on the DSH web server and are open to localhost only (same as the rest of the web UI).

## License

MIT
