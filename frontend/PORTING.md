# Porting guide (temporary: delete when the port is signed off)

The old UI was vanilla JS in `../legacy/` (`index.html`, `docs.js`, `report.js`, `data-source.js`, `report.css`).
It is being ported to React in `src/`. **The legacy files are the spec**: same behaviour, same texts, same
class names (the CSS in `src/styles/*.css` is the legacy CSS, unchanged), same API calls. Do not "improve" behaviour.

## Conventions
- JavaScript + JSX (no TypeScript). Function components + hooks. ESM imports with the `.js` / `.jsx` extension.
- **No `innerHTML` / `dangerouslySetInnerHTML`.** React escapes, so the legacy `esc()` helper disappears. Build the same
  markup as JSX (keep the same tags, classes, ids and wording so the legacy CSS still applies).
- **No direct DOM access** (`document.getElementById`, `querySelector`, `.className =`). State lives in React state or the store.
  Form controls become controlled inputs (or refs when simpler). `<select>` options: use the item index as `value`, as the legacy did.
- Async flows keep the legacy sequencing. Guard against setState after unmount, and cancel timers (`setTimeout` used to
  "open the next step after 900 ms") in effect cleanups: closing the dialog must stop them (the legacy `reportAfterEC = false`).
- Skip nothing: every branch, message, title, button label, tooltip, error string.
- When the legacy mutates the facts object in place (`factsFor(p).loans = r`), use `useStore.getState().setFact(parcel, "loans", r)`.

## Shared pieces (already written - read them, do not rewrite)
| File | What |
| --- | --- |
| `src/lib/api.js` | `api(path, body?)` (document-fetcher bridge; throws `Error(detail)`), `getJSON`, `enc` |
| `src/lib/dataSource.js` | `DS.findParcel / searchVillages / parcelsInView / ...` (was `window.DATA_SOURCE`) |
| `src/lib/names.js` | `toList`, `sim`, `bestByName`, `pick`, `aiLabel` (ported from docs.js, identical) |
| `src/lib/format.js` | `fmt`, `fmtIN`, `kmText`, `plural`, `plotKey` |
| `src/store/useStore.js` | zustand store: `parcel`, `pin`, `facts` + `setFact(p, key, val)` / `setFact(p, {patch})` / `getFacts(p)` / `forgetFacts(p)` (30-day localStorage cache is inside), `useFacts(p)` hook, `openDialog(kind, props)`, `closeDialog({byUser})`, `chain`, `report`/`setReport`, `tngis`/`setTngis`, `setHint`, `setStatus`, `mapApi` |
| `src/docs/Modal.jsx` | `<Modal title busy wide>`, `useDocStatus()` (`busy/err/ok/text/clear`, `isBusy`), `<DocStatus status />` |
| `src/docs/DialogHost.jsx` | maps `openDialog(kind)` to `src/docs/<Name>Dialog.jsx` (default export). The kinds/props table is in this file |
| `src/docs/chain.js` | `advance()`, `startChain(steps)`, `stepLabel(chain)`, `isUrban`, `ecDone`, `STEP_INFO`, `RUN_KEY` |
| `src/docs/tiles.js` | pure tile state from facts: `loanTile`, `aregTile`, `waqfTile`, `AREG_TXT` |
| `src/report/openReport.js` | `openReport({force, parcel, facts})` (was `LandReport.open`) |
| `src/map/navigation.js` | `goTo(villageCode, survey)` fetches a plot, flies the map there, opens the plot panel |

The legacy tiles in the plot panel (`actLoan`, `actAReg`, `actWaqf`, ...) are **rendered by the panel from the facts** via
`tiles.js`; dialogs must not touch tile DOM - just `setFact(...)` and the tile follows. The legacy `setLoanTile/setAregTile/
setWaqfTile` calls therefore become `setFact` calls. `Docs.persist()` calls also vanish (`setFact` persists).

Facts object keys (as in the legacy `FACTS[p.id]`): `ec, loans, patta, areg, tslr, waqf, fmb, tngis, guideline, subdiv_used, _saved`
(+ whatever else the legacy sets; keep the same names: `report.js` reads them). Only `KEEP` keys are saved between visits.
A plot that is **not on the map** (made from an uploaded document: `parcel.geometry` is missing, `parcel.id` is null) has no
store entry: keep its facts object in component state / pass it in props and hand it to `openReport({force:true, parcel, facts})`.

## Verify your piece
- `cd frontend && npx vite build` must pass (it only parses/bundles; the dialogs are picked up by file name).
- Put pure logic in plain `.js` modules and unit-test it with vitest (`npx vitest run <file>`); where practical, check parity by
  running the legacy function in Node (`vm` with stubbed `document`/`window`) on the same input and comparing the output.
- Do **not** touch files you do not own. If you need a change in a shared file, say so in your final report instead of editing it.
- Do not run `git` commands that change state (no add/commit/checkout/stash). Do not start/stop servers. The backend is already
  running on :8000 if you want to read an `/api/...` response.
- Final report: files created, anything not ported or changed on purpose (with reason), the exported names others rely on,
  and what you could not verify. Keep it short.
