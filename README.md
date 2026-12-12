# Enve Library

One self-hosted library for ebooks, audiobooks, comics and reading groups. Sign in once to browse your books, build shelves, read and talk with your club. Enve Library uses one web app, one API and one PostgreSQL database.

[Install](#quick-start) · [Upgrading](enve/GUIDE.md#upgrading-the-preview) · [Connect Enve Book Player](#connect-enve-book-player) · [Third-party readers](docs/APP_ATTESTATION.md) · [Report a problem](https://github.com/opisaac9001/Enve-Library/issues/new?template=bug_report.yml)

![Hearth showing reading positions, club meetings and recent books](enve/screenshots/Agenda.png)

## Your library

- **Hearth** brings together Continue Reading, Recently Added and search. Choose Parchment, Classic, OLED, E-ink or a custom appearance.
- **Magic shelves** update as your library changes. Start with the next unread volume in each series, books in progress, unread audiobooks new unread arrivals, current club reads or past picks. You can also [import shelf rules](enve/GUIDE.md#magic-shelves).
- **Book Clubs** use the same accounts, catalog and reading positions. Nominate a book, vote, set a finish date and schedule a meeting. Discussions open at the start, quarter, halfway, three-quarter and finish checkpoints.
- **Readium** opens reflowable EPUBs in the web reader. Your saved locations, bookmarks and highlights keep their existing format. See [reader compatibility](enve/GUIDE.md#epub-reader).
- **Reader access** works with ordinary authenticated sessions. No vendor app signature is required. Account permissions and API key restrictions still apply.

| Private club                                                                             | Discussion in the EPUB reader                                             |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| ![Club with an active book, reading progress and checkpoints](enve/screenshots/Club.png) | ![Discussing a book from the reader sidebar](enve/screenshots/Reader.png) |

[Meeting](enve/screenshots/Meeting.png) · [Phone RSVP](enve/screenshots/MeetingPhone.png) · [Past reads](enve/screenshots/Archive.png) · [Light mode](enve/screenshots/Parchment.png) · [Phone layout](enve/screenshots/Mobile.png) · [Mobile club](enve/screenshots/ClubPhone.png) · [Rule preview](enve/screenshots/Import.png) · [Saved shelf](enve/screenshots/Shelf.png)

## Reading in Enve Library

![Readium displaying an EPUB with the Enve reader settings open](enve/screenshots/EnveReaderSettings.png)

[Desktop reader](enve/screenshots/EnveReading.png) · [Phone reader](enve/screenshots/EnveReadingPhone.png) · [Reader credits](client/public/readium-notices.txt)

## Quick start

Use Git, a POSIX shell, OpenSSL, Docker Engine and Docker Compose v2.24 or newer. The first start builds the app from source.

```sh
git clone https://github.com/opisaac9001/Enve-Library.git
cd Enve-Library
./enve/setup
```

Review the generated `.env`. Put books under `./books` or set `BOOKS_HOST_PATH` to an absolute folder path. The app sees this directory at `/books` with read-only access. Keep the generated passwords, encryption keys and setup token private. Setup preserves any existing configuration.

```sh
./enve/start
docker compose ps
```

Open [Enve Library](http://127.0.0.1:3000) on the host. Use `SETUP_BOOTSTRAP_TOKEN` from `.env` to create your administrator. Add a library, choose a folder under `/books` and scan it. The default configuration binds to loopback. The starter uses a clean checkout so the source link identifies the commit you built.

## Start a club

Choose **Book Clubs** and enter a name. Invite another Enve Library user with a single-use code. Each reader needs access to the selected book. An invitation grants club membership only.

Choose **Read with a club** on Hearth or on a book page. Confirm your nomination. Readers can change their vote until the host chooses **Start read**. In the EPUB reader, open the table of contents and select **Read with a club** to follow the discussion without leaving the book.

Use **Next meeting** to set a date and a reading checkpoint. Readers can RSVP and download a calendar event. **Archive this read** keeps the discussion available under **Past reads**. On Hearth, choose **Reading together** or **Past club picks** in Magic shelves for a private shelf that follows your clubs.

Your reading percentage stays private. If you read elsewhere, you can [set a private checkpoint](enve/GUIDE.md#book-club-connections) without changing either saved position. The server uses it to decide which discussions to send. Posting shares your display name, message and chosen checkpoint with participants who can access that discussion.

## Connect Enve Book Player

[Apple App Store](https://apps.apple.com/app/id6757518773) · [Google Play](https://play.google.com/store/apps/details?id=com.enve.app) · [Enve Media](https://envemedia.com/)

Set `ENVE_URL` to a reachable HTTPS origin. Point the reverse proxy at the library port, then run `./enve/start`. A phone cannot use the server’s loopback address. Choose the BookOrbit provider in Enve Book Player and use your Enve Library address and account. Integrated clubs are available in the web app. The standalone mobile Book Club protocol uses separate endpoints.

## Operate and update

Keep backups of your books, `.env`, the `library-data` volume and PostgreSQL. Use a database-aware backup or stop the services before copying volumes. To update, review the [hosting guide](enve/GUIDE.md), run `git pull --ff-only` and then `./enve/start`. Use `docker compose stop` and `docker compose start` to pause and resume the installation.

**Coming from the three-service preview?** Back up the old databases and hosted books first. Read the [upgrade notes](enve/GUIDE.md#upgrading-the-preview) before changing your stack. The new setup keeps the main library and starts integrated clubs empty.

[Feature documentation](docs/README.md) · [API keys](docs/API_KEYS.md) · [Contributing](CONTRIBUTING.md) · [Security](.github/SECURITY.md)

---

<sub>Powered by Grimmory and Bookorbit</sub>

<sub>Modified December 11, 2026. [Source history and credits](enve/SOURCES.md) · [Grimmory license](grimmory/LICENSE) and [notices](grimmory/NOTICE) · [BookOrbit license](LICENSE), [notice](NOTICE) and [additional terms](ADDITIONAL_TERMS.md) · [Enve Book Club license](book-club/LICENSE), [notice](book-club/NOTICE.md) and [third-party credits](book-club/THIRD_PARTY_NOTICES.md)</sub>
