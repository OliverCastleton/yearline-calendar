# Contributing

Issues and small pull requests are welcome.

- Run the app by opening `index.html`. Run tests with `node --test` (Node 20 or newer).
- Keep it dependency-free and buildless.
- `model.js` holds the file format and has no DOM code; add a test for any change to it.
- Changing the file format needs a note in the changelog and an update to `calendar.schema.json`.
- Never attach your real calendar to an issue. Reduce it to a small made-up example.
