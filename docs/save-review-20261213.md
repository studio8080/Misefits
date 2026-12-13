# Save reliability review — 2026-12-13

Invalid JSON used to replace the current project with an empty document. A readable imported project also was not persisted until another edit. Continuous edits could postpone autosave indefinitely, and the JSON open control was hidden on phone layouts.

- Validate and decode incoming backgrounds and fixtures before replacing the current document. Keep the open document when an import fails, discard superseded import results and imports overtaken by new edits, report file read errors, and persist a successful import immediately.
- Bound continuous autosave to a 1.2-second timer while retaining the existing 600 ms debounce and lifecycle flush. Keep unreadable startup data as a recovery copy before a later save replaces it.
- Keep the existing JSON open control visible on phones. No file format, paid feature, price or rendering library changes.

Verification:

- 51 repository tests passed, including new regressions for invalid images/fixtures, successful import and maximum save delay. Paired MenuFits tests: 78 passed.
- Isolated browsers checked immediate pagehide, long edit bursts, quota refusal, visible unsaved state, JSON backup, successful import/reload without another edit, and rejected imports preserving the current document.
- Paired editor matrix passed: Japanese/English; 320, 390, 768, 1024, 1366 px and landscape; all 30 MiseFits and 18 MenuFits localized starters in Web and Android asset environments; delayed sheet switches; focus/keyboard; preview/Undo; print CSS. Existing Pro demo flow passed 8 cases, restore simulation 8 cases, backup/output/reload 4 cases.
- Pixel 9a used separate `.audit20261213` packages and fictitious data: real WebView autosave, lifecycle flush, portrait/landscape, process restart, native document picker JSON export and reimport. Exported MiseFits JSON was 16,573 bytes; the project name and one fixture matched after import/restart. The new phone open control was confirmed on screen. Audit files/apps were removed; installed production packages and user data were unchanged.
- Android native release unit tests: 18 passed. Debug tests with a hardcoded `.dev` package expectation do not apply to the intentionally distinct audit package; release-package tests were used instead.

Security: no new network service, permission, dependency or customer data collection. Save quota failure preserves the previous stored value. Balance: existing free/Pro boundaries, prices and export quality remain unchanged after verification. Existing layouts and JSON continue to load.

The Web release is this PR. Android checks used a candidate rebuilt from these sources; the installed Play version remains code 7. Store submission and distribution of an Android update are not part of this Web publication. Actual physical printing and an unexpected power loss during an active write were not tested.
