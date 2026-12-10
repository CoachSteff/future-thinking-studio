# Browser checks

Scripted browser checks for finished backlog items, one file per item (`b103.mjs` checks B-103), on one
shared harness, `cdp.mjs`. Each check starts its own headless Chrome, drives the studio on a running dev
server and prints one PASS or FAIL line per assertion. It exits 0 when all pass, 1 when any fails, and 2 when
there is no dev server.

```sh
npx vite --port 4110 --strictPort      # in one terminal (4110 is the studio's dev port)
node scripts/checks/b104.mjs           # in another
```

Options, as flags or environment variables:

- `--dev 4115` or `DEV_PORT=4115`: the dev server's port (default 4110).
- `--chrome 9489` or `CHROME_PORT=9489`: Chrome's debugging port (default: any free port). The check refuses a
  port another Chrome already listens on; it never drives or closes tabs it did not open.
- `CHROME=/path/to/chrome`: when Chrome is not in /Applications.
- `CHECK_BREAK=<part of an assertion name>`: inverts the matching assertions, to show that the check fails.

Screenshots go to `notes/checks/<id>/`, which git ignores.

Writing a new check: `const run = await launch('b123')`, open a tab per page with `run.open(url)` (a fresh
tab per run, because emulated touch dies in a second DevTools session on one tab), record each assertion with
`run.ok(name, pass, detail)`, end with `await run.finish()`. Reach the store with `mod('/src/store/useStudio.ts')`,
which imports the exact module URL the page loaded; after a hot reload `/src/store/useStudio.ts` itself can be
another instance.
