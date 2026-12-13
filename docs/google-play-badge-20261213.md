# Google Play download badge — 2026-12-13

Owner: Codex. Publish the official download badge after verifying public availability.

- The public Japanese Google Play page for `com.kokokikaku.misefits` returns HTTP 200 and shows MiseFits, ここ企画 and the install action. MenuFits remains outside this release.
- Added the original official Japanese Google Play image to the browser start screen and linked directly to the public app listing. The artwork matches the company's existing official asset byte for byte. Added a release note and updated the homepage/release-note sitemap dates.
- Security: local static image and one public HTTPS link; no new script, permission or analytics call. Application scripts are byte-identical after newline normalization.
- Bug checks: all 47 existing tests passed. Isolated Chromium checked 320, 390, 768 and 1280 px, loaded image and proportions, correct URL, visible keyboard focus and absence of horizontal overflow.
- Save data: created a test layout in an isolated browser, saved a rectangle and restored it after reload. Existing storage, project data and purchase handling were not modified.
- Balance/free-paid boundary: no changes to editing, Pro purchase, licensing or export limits. The release note states that Web and Android storage and Pro purchases are separate.
- No Android package rebuild or store submission is part of this Web-only update.

Live publication and company-site evidence are recorded in the Studio task note.
