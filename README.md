# Yearline

**Your whole year on one screen: a local, no-account alternative to subscription year planners, with a JSON file that AI tools can read and edit.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/OliverCastleton/yearline-calendar)](https://github.com/OliverCastleton/yearline-calendar/releases)
[![CI](https://github.com/OliverCastleton/yearline-calendar/actions/workflows/ci.yml/badge.svg)](https://github.com/OliverCastleton/yearline-calendar/actions/workflows/ci.yml)

![Yearline showing a sample year](docs/screenshot.png)

**[Try the live demo](https://olivercastleton.github.io/yearline-calendar/)**. Whatever you enter stays in your browser.

**Status: alpha.** It is new. It works and is tested in Chromium browsers, but expect rough edges and export your data now and then.

## Why it exists

A week view hides the shape of a year. I wanted to see mine at once, keep the data in a plain file I own, and be able to ask an AI to plan with me without handing my calendar to another service.

## Quick start

```sh
git clone https://github.com/OliverCastleton/yearline-calendar
```

Then open `yearline-calendar/index.html` in your browser. Or use **Code → Download ZIP**, unzip, and double-click `index.html`.

There is no build step, server, account or dependency, so it runs on anything with a current browser. Click **Load an example year** to look around.

## Configuration

None. There are no environment variables. Theme, year and hidden categories are remembered in your browser.

## Features

- Twelve month rows with dates lined up in columns, weekends shaded
- Click a day or drag across days (and months) to add events; drag to move or resize
- Categories with colours, shown or hidden with a click
- A **Sometime** column for monthly goals without a date yet
- Year notes, undo and redo, dark mode, one-page landscape printing
- JSON import and export, **Copy for AI**, and live sync with a file on disk

## Working with an AI

| Way | Steps |
| --- | --- |
| Chat | **Copy for AI**, paste into the chat with your request, then **Import** the reply. |
| File | **Export JSON**, have the AI edit the file, **Import** it. |
| Live | **Link file** (Chrome or Edge), create or open a `calendar.json`. Let an AI agent edit that file; the app reloads it within two seconds and writes your edits back. |

**Replace** swaps the whole calendar, so deletions in the file take effect. **Merge** only adds and updates. Linking lasts until the page is reloaded. If both sides change the file at once, the file wins and your edit is one Ctrl+Z away.

Pasting your calendar into a chat sends it to that AI provider. Yearline itself sends nothing anywhere.

## File format

```json
{
  "format": "yearline",
  "version": 1,
  "title": "My calendar",
  "categories": [{ "id": "school", "name": "School", "color": "#3b5bdb" }],
  "events": [
    { "title": "Exam session", "start": "2027-01-18", "end": "2027-01-29", "category": "school", "icon": "📚" }
  ],
  "sometime": [{ "title": "Get a bike fit", "month": "2027-02", "done": false }],
  "yearNotes": { "2027": "Show up, then improve." }
}
```

Exports include an `_instructions` list that tells an AI how to edit the file. Extra fields are kept. If anything is invalid, nothing is imported and every problem is listed. The schema is in [`calendar.schema.json`](calendar.schema.json).

## Your data

- **Where it lives:** in your browser's local storage, plus any file you link.
- **Back up:** **Export JSON**.
- **Upgrade:** `git pull` (or download again into the same folder). Export first.
- **Uninstall:** delete the folder, and clear the browser's site data to remove the stored calendar.

Moving the folder or switching browser may show an empty calendar: export before and import after.

## Not there yet

- No phone layout (the grid scrolls sideways) and no drag-to-create on touch screens
- No sync between devices
- No recurring events
- No `.ics` import or export
- Live file linking does not work in Firefox or Safari

Roadmap, roughly in order: recurring events, `.ics` export, a small-screen layout.

## Ecosystem

Other things I have published: [macro-numpad](https://github.com/OliverCastleton/macro-numpad), which turns a spare numpad into a context-aware macropad.

## How it was built

Written almost entirely with Claude Code, Anthropic's AI coding tool, and checked with unit tests and browser tests. The linear calendar layout is an established idea; the code, design and sample data here are original.

## Contributing, license, security

See [CONTRIBUTING.md](CONTRIBUTING.md). Released under the [MIT License](LICENSE). Report security problems as described in [SECURITY.md](SECURITY.md).
