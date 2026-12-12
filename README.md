# Enve Library

A self-hosted home for your ebooks, audiobooks, comics and reading groups. **Hearth** brings your reading progress and recently added books together. Search both catalogs, open a title in its library, or take the title to your book club.

[Install](#quick-start) · [Connect Enve Book Player](#connect-enve-book-player) · [Hosting guide](enve/GUIDE.md) · [Third-party readers](docs/APP_ATTESTATION.md) · [Report a problem](https://github.com/opisaac9001/Enve-Library/issues/new?template=bug_report.yml)

![Hearth showing reading positions and both library catalogs](enve/screenshots/Together.png)

## A shelf for each reader

- **Continue reading** orders books by recent activity. Text and audio positions stay separate. Titles with the same ID in different catalogs keep their own covers and progress.
- **Appearance** includes Parchment, Classic, OLED, E-ink and Custom. Follow the system or switch between light and dark.
- **Enve Book Club** includes invitations, reading plans, nominations, votes, discussions, sessions and a private journal. **Find in Book Club** fills in a title for review. It leaves your private progress and files in your library.
- **Reader access** uses normal authenticated sessions. Third-party clients can use reading tools without a vendor-specific app signature. Existing permissions, library restrictions and API key limits still apply.

| Parchment                                               | Enve Book Club                                                         |
| ------------------------------------------------------- | ---------------------------------------------------------------------- |
| ![Parchment light mode](enve/screenshots/Parchment.png) | ![A private club with its first checkpoint](enve/screenshots/Club.png) |

[Phone layout](enve/screenshots/Mobile.png) · [Second catalog](enve/screenshots/Catalog.png) · [Combined search](enve/screenshots/CombinedSearch.png)

## Quick start

Use a machine with Git, a POSIX shell, OpenSSL, Docker Engine and Docker Compose v2.24 or newer. The first run builds all three applications from source. Allow time and disk space for the Node, Angular and Java builds.

```sh
git clone https://github.com/opisaac9001/Enve-Library.git
cd Enve-Library
./enve/setup
```

Review the generated `.env`. Set `BOOKS_HOST_PATH` to the absolute path of a readable library root or put a few books under `./books`. Both catalogs mount this folder read-only. Keep the generated database passwords, encryption keys and bootstrap token private. Setup preserves an existing configuration.

```sh
./enve/start
docker compose ps
```

The starter builds the services in sequence from a clean Git checkout. Source links use the checked-out commit. The default addresses are loopback-only. Finish all three setup steps before exposing any service.

| Service        | Local address                           | First sign-in                                                                                                      |
| -------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Enve Library   | [127.0.0.1:3000](http://127.0.0.1:3000) | Use `SETUP_BOOTSTRAP_TOKEN` from your private `.env` to create the administrator. Add a library under `/books`.    |
| Second catalog | [127.0.0.1:6060](http://127.0.0.1:6060) | Complete the setup wizard. Select the appropriate folder and scan it. On Hearth, choose **Unlock second catalog**. |
| Enve Book Club | [127.0.0.1:8794](http://127.0.0.1:8794) | Run the following command once, choose a password and store the recovery key offline.                              |

```sh
docker compose exec book-club node src/homelab/setup.mjs --name "Your name" --username reader
```

Start a club, pick a title and invite readers. To share a catalog with hosts, follow [Book Club connections](enve/GUIDE.md#book-club-connections). File sharing is optional. Book Club has its own storage and no mount of the library folder.

## Connect Enve Book Player

[Apple App Store](https://apps.apple.com/app/id6757518773) · [Google Play](https://play.google.com/store/apps/details?id=com.enve.app) · [Enve Media](https://envemedia.com/)

On a phone, loopback points to the phone itself. Configure three reachable HTTPS origins in `.env` using `ENVE_URL`, `GRIMMORY_URL` and `CLUB_URL` without paths or trailing slashes. Route each hostname to its matching port. Keep the loopback binding when the reverse proxy runs on the same host. Rebuild with `./enve/start` after changing addresses.

Expand **Connect Enve Book Player** on Hearth. Use each listed provider and address in the app. Add the club separately in Book Clubs settings. The services have independent accounts, permissions and databases. The second catalog token stays in memory while Hearth is open. Its detail pages use their own login.

## Operate and update

- **Storage** uses PostgreSQL with pgvector, MariaDB and Book Club’s SQLite database. Keep the books, `.env`, private catalog configuration and all named volumes in your backups. Use database-aware backups or stop the services before copying volumes. See [Book Club maintenance](book-club/docs/hosting.md) for backup and restore.
- **Existing installations** can point to a copy of the same media. This stack starts with new databases. It does not migrate accounts, merge duplicate records, copy live clubs or synchronize progress between separate catalogs.
- **Updates** start with a backup. Run `git pull --ff-only` followed by `./enve/start`. Review any new settings in [the environment template](.env.example) and preserve existing secrets. Use `docker compose stop` to pause services and `docker compose start` to resume them.
- **Troubleshooting** starts with `docker compose ps` and `docker compose logs --tail=100 library grimmory book-club`. Remove personal information and credentials before sharing logs. Check the public origins if a catalog cannot connect. Check folder permissions and organization modes if books are missing.

[Feature documentation](docs/README.md) · [API keys](docs/API_KEYS.md) · [Book Club protocol](book-club/protocol/BOOK-CLUB.md) · [Contributing](CONTRIBUTING.md) · [Security](.github/SECURITY.md)

---

<sub>Powered by Grimmory and Bookorbit</sub>

<sub>Modified December 11, 2026. [Source history and credits](enve/SOURCES.md) · [Grimmory license](grimmory/LICENSE) and [notices](grimmory/NOTICE) · [BookOrbit license](LICENSE), [notice](NOTICE) and [additional terms](ADDITIONAL_TERMS.md) · [Enve Book Club license](book-club/LICENSE), [notice](book-club/NOTICE.md) and [third-party credits](book-club/THIRD_PARTY_NOTICES.md)</sub>
