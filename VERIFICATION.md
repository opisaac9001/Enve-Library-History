# Validation on December 12, 2026

The integration lab used an isolated MariaDB database, Java 25, the bundled Grimmory backend, Node.js 26 and synthetic books. No production users or files were involved.

| Check | Result |
| --- | --- |
| Source build | Built the exported Grimmory backend offline with `./gradlew --offline --no-daemon bootJar`. Its 59 Java warnings also occur on the baseline build. |
| Live catalog | Imported eight EPUB titles. One had a companion M4B. A mobile request for a page of 200 returned all eight. The downloaded EPUB and a 20-byte audio range matched the original files. |
| Two sessions | Saved an EPUB locator at 37% and an audiobook offset at 55 seconds. A second session restored both values. Revocation and token rotation were checked separately. |
| Swift | A macOS command-line harness ran the player's discovery, password sign-in, refresh and logout functions against the live server with local definitions for the app's error and header helpers. A separate harness decoded 11 payloads using the Swift model declarations. |
| Android | A JVM harness used the player's compiled Android authentication client to discover the service and log in, then fetched Hearth with the resulting token. Ten live payloads decoded with the compiled Kotlin serializers. |
| Browser | Chrome signed in, opened Hearth, created a single-use invitation, nominated a book, voted and withdrew a vote, posted to a club, searched, downloaded an EPUB, resumed and paused audio, checked a note and the queue, switched between the dark and parchment themes, displayed the phone layout and signed out. |
| Automated coverage | Run `node --test test/*.test.mjs` for nine HTTP test groups. The suite uses local fixtures and in-memory databases. |
| Packaging | Docker Compose configuration validated. The container image has not been built or exercised. |

These are service and protocol checks. Full device runs, offline reconciliation under network failures, SSO, load testing and release validation remain outstanding. The test harnesses for private mobile clients are not part of this source distribution.

## Browser Readium

The reflowable EPUB reader was exercised in Chromium against an isolated Grimmory and MariaDB instance. Next-page navigation, publisher CSS, chapter selection and close/reopen worked in a two-chapter sample EPUB. The sample's publisher script and event handlers did not run. A separate native API session supplied an archive-relative locator with a fragment and chapter progression. Opening it on desktop did not overwrite it. A page turn saved a new locator, and a fresh phone-sized browser session restored it. The run did not use the installed iOS or Android app.

The service tests cover authorized EPUB access, denied access, changed edition IDs and fixed-layout rejection. Fixed-layout EPUBs can still be downloaded. The Chromium check used a left-to-right EPUB.
