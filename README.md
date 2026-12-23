# Note Type Creator

[![GitHub release](https://img.shields.io/github/v/release/112345brian/obsidian-create-note-with-type)](https://github.com/112345brian/obsidian-create-note-with-type/releases)
[![GitHub downloads](https://img.shields.io/github/downloads/112345brian/obsidian-create-note-with-type/total)](https://github.com/112345brian/obsidian-create-note-with-type/releases)

Hover over an unresolved `[[wikilink]]` to instantly create the note with a frontmatter field pre-filled — no modal, no menu, no leaving the editor.

## How it works

1. Hover over a dead link in Reading view or Live Preview. After a brief delay a small popover appears. On a phone, or from the keyboard, put the cursor in the link and run **Create typed note from link under cursor**.
2. Type the value for the configured frontmatter key (e.g. `type: person`).
3. Press **↵** to create the note. It is created in the same folder as the source file (or at the path written in the link) and the field is added to its frontmatter. On Obsidian 1.16 or later the new note starts from your default template; the value you type replaces the template's value for that key.

`[[Note#Heading]]` and `[[Note^block]]` create `Note`. Links to images, PDFs and other attachments are ignored. A field that already has a value in an existing note is never overwritten.

If you press **↵** without entering a value, the popover shows a confirmation prompt using the active file's basename as the value. Press **↵** again to confirm or **Esc** to cancel.

Press **Esc** at any time, click outside the popover, or scroll to dismiss it without creating anything.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| **Frontmatter key** | `type` | The frontmatter key written to the new note. |
| **Wikilink fields** | `up` | Comma-separated list of keys whose values should be wrapped in `[[...]]`. |
| **Comma list** | on | When enabled, comma-separated input is written as a YAML list. |

## Installation

The plugin is not yet in the official Community Plugins directory.

### Via BRAT (recommended for now)

1. Install and enable the [BRAT plugin](https://obsidian.md/plugins?id=obsidian42-brat).
2. Click [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/112345brian/obsidian-create-note-with-type).
3. In the BRAT pop-up, click **Add plugin** and wait a few seconds.

### Manual

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/112345brian/obsidian-create-note-with-type/releases/latest).
2. Copy them into `<vault>/.obsidian/plugins/create-note-with-type/`.
3. Enable the plugin in **Settings → Community plugins**.

## Debugging

Debug messages are hidden by default. To show them, run in the DevTools Console:

```js
window.DEBUG.enable('create-note-with-type');
```

## License

© [Brian Powers](https://github.com/112345brian/) — MIT
