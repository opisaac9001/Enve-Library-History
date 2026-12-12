# Enve Library guide

[Install and update](../README.md#quick-start) · [API access](../docs/APP_ATTESTATION.md) · [Book Club](../book-club/docs/hosting.md)

## Folders

The two catalogs see the same read-only mount at `/books`. Create a folder for each library and choose the matching path in the setup screen. For example, point Fiction at `/books/Fiction` and Field Notes at `/books/Field Notes`. Use separate subfolders for the two catalogs if you want each title to appear just once on Hearth.

Choose the per-folder organization mode for titles that belong together. A folder like `Fiction/Lea Bell/Winter Atlas/` can contain the ebook, audio files and cover. Use the per-file mode for independent single-file books. Scan a small sample first, then check the chosen editions and formats before expanding the library. The same numeric ID in two catalogs represents two independent records.

## BookDrop

The second catalog watches `/bookdrop` for incoming books. Its queue lives in the separate bookdrop volume. Both shared book mounts are read-only by default. To import into a managed library, add a writable folder outside the shared tree to the second catalog with a Compose override and select it as the destination. Back it up alongside the database. Keep exactly one writer for each managed folder.

## Accounts

Create each administrator separately. Use ordinary accounts for daily reading and grant only the required libraries. Unlocking the second catalog in Hearth uses local credentials and keeps the session token in memory. Leaving Hearth, refreshing or pressing **Lock second catalog** clears it. Opening book details in a new tab uses the destination’s own browser login. A server configured for external sign-in only can still be used in its own tab.

For OIDC, configure the exact callback shown in the service’s settings with your identity provider. Check the public origin, issuer and redirect before testing in a private window. Keep a working administrator login while changing authentication. Configure each service independently.

## OPDS

In the main library, enable OPDS in settings and create a dedicated OPDS username and password. Use the full feed URL ending in `/api/v1/opds`. In the second catalog, use its OPDS settings to create a feed account and copy the address displayed there. These credentials are separate from browser passwords.

## Book Club connections

In Book Club, an administrator can open **Admin** and add library connections. The server makes these requests from inside Compose. Use a restricted reader account, review the results and keep file sharing off unless you intend to distribute copies.

| Library        | Connection type | Address inside Compose            | Credentials                                   |
| -------------- | --------------- | --------------------------------- | --------------------------------------------- |
| Main library   | OPDS catalog    | `http://library:3000/api/v1/opds` | Dedicated OPDS account                        |
| Second catalog | Second catalog  | `http://grimmory:6060`            | Local reader account, then select one library |

Check the connection, save it and grant access only to the intended hosts. The club container has no direct mount of your books. See [hosting](../book-club/docs/hosting.md) for the optional read-only configuration files, backups and recovery. The main Compose file reads `book-club/config/catalog.env` if present. Set `BOOK_CLUB_CATALOG_CONFIG=/config/catalogs.json` to use a private configuration.

**Find in Book Club** opens the community book search with a title in the URL fragment. Anyone with the full link can read that title. Review it and press Search to send the query. This action never creates a post, copies a file or sends reading progress.

## Kobo

Enable Kobo sync for the intended reader and select the shelves to publish. Follow the URL and device steps in that account’s Kobo settings. Use a reachable HTTPS address, save the original device configuration and treat the generated sync address as a credential.

## KOReader

In sync settings, create separate credentials and copy the server address displayed for that catalog to KOReader’s progress sync settings. Check the same edition on both devices before relying on the position. Use the account’s device list to retire a lost device.

## Metadata

Review provider order and language in metadata settings. Test one book before a bulk refresh. A refresh may replace manual edits unless the relevant fields are locked. Keep provider tokens and cookies in the administrator settings. Use a personal Hardcover token for the intended account. Revoke any token or Amazon session cookie that has been exposed. The mount protects book files, while metadata in the database can still change.

[HTTP provider configuration](../docs/METADATA_PROVIDERS.md) · [Building a provider](../docs/BUILDING_METADATA_PROVIDERS.md)

## Library plugins

In the main library, open request settings to inspect installed plugins and their source configuration. Use the plugin type supported by the relevant indexer. Review executable code and permissions before installing it. Use only sources you trust and are authorized to access. Keep credentials out of plugin files, issue reports and screenshots. For a missing integration, [submit a request](https://github.com/opisaac9001/Enve-Library/issues/new?template=feature_request.yml).

## Email setup

Configure SMTP host, port, TLS mode, sender and credentials for the selected service. Send a test message to yourself before inviting users. For book delivery, check the receiving device’s approved sender list and attachment size limit.

## Task manager

Check the task list for the last scan, its result and the next scheduled run. Avoid overlapping a bulk refresh with a large import. If a scan finds no books, verify the path inside the container, permissions and selected organization mode before retrying.
