# Connect Enve Book Player

Open the server address in the phone’s browser first. Use a trusted HTTPS address that reaches the library. In a player build with **Enve Library** in **Add Source**, enter that same address and your library username and password. Include a reverse proxy prefix such as `/books` once. Leave off `/api/v1` and any query string. You can keep existing sources connected.

### Discovery and sessions

All paths below start at the library address plus `/api/v1`. The server handles the entire session. It does not require another provider account, a vendor signature or a client ID.

| Request              | How to use it                                                                                                                                                                                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /enve`          | Probe without credentials. Check `product` equals `Enve Library` and `apiVersion` equals `1`. Read `features` before enabling optional tools.                                                                                                        |
| `POST /auth/login`   | Send JSON with `username`, `password`, `clientKind` set to `native` and a descriptive `deviceLabel`. Store the returned token pair in the device’s secure storage.                                                                                   |
| `POST /auth/refresh` | Send `refreshToken` as JSON. Rotate both tokens together. Serialize refreshes for the same account.                                                                                                                                                  |
| `POST /auth/logout`  | Revoke this device’s session with its current `refreshToken`. Remove local credentials when disconnecting.                                                                                                                                           |
| `GET /enve/hearth`   | Send the access token in the Authorization header using the Bearer scheme. This private response combines up to ten current books, the reader’s annual goal and their club agenda. A failed section is null. Empty lists mean the request succeeded. |

Use the final server URL. If the probe redirects or returns an HTML login page, check the proxy address and access rules. A 401 after token renewal requires a new login. A 403 can indicate insufficient permission. Never put passwords or refresh tokens in URLs, screenshots or logs.

### Single sign-on

For sign-in through the system browser, register `com.enve.library://oauth2-callback` with the identity provider alongside the web callback. Use the exact spelling without a trailing slash. The server setting `NATIVE_REDIRECT_URI` overrides this value for custom app builds. Leave it unset for Enve Book Player.

1. Check `GET /auth/login-options` and select an enabled provider from `oidcProviders`.
2. Request `POST /auth/oidc/{slug}/state`. Open the returned authorization endpoint with that state, a fresh nonce, the provider’s client ID and scopes, the registered redirect URI, response type `code` and an S256 PKCE challenge.
3. Match the callback URI and the single-use state before accepting a code. Send `code`, `codeVerifier`, `redirectUri`, `nonce`, `state`, `clientKind` set to `native` and a device label to `POST /auth/oidc/callback`. Use the bare callback URI in this request. Only a response with mode `login` and both tokens establishes a session.
4. Confirm the account with `GET /auth/me`. Renew and revoke the session with the same JSON endpoints as password sign-in. App sessions use no browser cookies.

### Resume on another device

Use the same account, book and file. Keep separate positions for ebooks, narration and audiobook tracks. A title can have multiple editions with different chapter layouts. The small Hearth response is for resuming recent activity. Fetch the selected file’s progress when opening a book outside that list.

| Request                                       | Contract                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /reading-progress?bookId=42`             | Get per-file positions, or use `fileId` alone for one file. Text includes the CFI or page and the last edit time.                                                                                                                                                                                                               |
| `PUT /reading-progress`                       | Send a `writes` array with distinct file IDs, position kind, percentage from 0 to 100 and the original edit time. Use the returned position when the result is `superseded`.                                                                                                                                                    |
| `GET /audiobooks/42/manifest`                 | Get the ordered assets, durations in milliseconds, chapters and manifest revision.                                                                                                                                                                                                                                              |
| `GET /audiobooks/42/assets/{assetId}/content` | Stream or resume with a single byte range. A partial response is 206. A range starting beyond the file returns 416.                                                                                                                                                                                                             |
| `GET /audiobooks/42/playback-state`           | Restore the current asset, offset and revision. For an empty response, check the reset header before changing a local position.                                                                                                                                                                                                 |
| `PUT /audiobooks/42/playback-state`           | Send `assetId`, track-relative `positionMs`, ISO timestamp `capturedAt`, a UUID `operationId`, `baseRevision` (initially 0) and `manifestRevision`. Reuse the operation ID on a transport retry. On 409 read the latest position before resolving the conflict. On 412 reload the manifest and check the asset before retrying. |

For example, a text position for file 7 looks like this.

```json
{
  "writes": [
    {
      "fileId": 7,
      "kind": "text",
      "percentage": 42.5,
      "editedAt": "2026-12-12T09:00:00.000Z",
      "text": { "cfi": "epubcfi(/6/4!/4/2:1)" }
    }
  ]
}
```

Use `readFileId` for the selected readable edition and `audioFile.id` to open the audiobook. A book may have an audio file and no saved listening position. The server supplies `audioPosition.totalDurationMs` when it knows the duration of every track. Hearth reports `audioPosition.globalPositionMs` only when the durations preceding the current track are known. Keep the track-relative position if this is null. Never use a different edition’s CFI or write the initial page while restoring progress.

### Discover and Up next

Check for `discover-v1` and `queue-v1` in `GET /enve`. Use a signed-in user session for these requests. Both reads are private and return `Cache-Control: private, no-store`.

`GET /enve/discover?mode=listen&maxMinutes=30&limit=18&offset=0` returns `{ books, hasMore }`, newest additions first. Omit `mode` for all supported books, or use `all`, `read`, `listen`, `paired` or `read-along`. Search titles, series, authors and narrators with `q` (up to 200 characters). The default page size is 24 and the maximum is 50. Offset is zero-based. When provided, `maxMinutes` (1 to 10080) requires a standalone recording with a known duration for every track.

The [edition contract](../packages/types/src/discovery.ts) gives each book an `id`, optional file choices and independent percentages. Preserve a known zero. Open `readFileId` with `readFileFormat`, `audioFile.id` with `audioFile.format`, or `readAlongFileId` as a narrated EPUB. The latter requires actual media overlays. Use `readPercentage`, `audioPercentage` or `narrationPercentage` for the corresponding action. `durationSeconds` covers the full standalone recording. A null duration means no reliable total is available.

| Request                          | Behavior                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------- |
| `GET /enve/queue`                | Returns `{ books }` in the reader’s chosen order using the same edition contract                  |
| `PUT /enve/queue/{bookId}`       | Append with no body or `{}`. A repeat preserves the current position                              |
| `PUT /enve/queue/{bookId}/order` | Send `{"beforeBookId": 12}` to move before book 12 or `{"beforeBookId": null}` to move to the end |
| `DELETE /enve/queue/{bookId}`    | Remove from this reader’s list. Repeating the request is safe                                     |

Writes return 204. On 404, refresh the list before offering another move. A 409 means all 100 slots hold accessible books. After a change, the authenticated `/scan` socket emits `queue:changed` to the owner without book data. Refresh on this event or reconnect. See [queue types](../packages/types/src/queue.ts).

### Book Clubs

For servers advertising `clubs`, use the signed-in reader’s library session for all club requests. Keep each request and any cached results bound to the same profile, source and user. Drop them on account change. See the [club guide](GUIDE.md#book-club-connections) for mobile navigation and standalone data.

- `GET /clubs`, `GET /clubs/agenda` and `GET /clubs/reading/{bookId}` supply membership, active reads and destinations for sharing a passage. Use `GET /clubs/{id}` for the current discussion, ballot and meeting.
- Create with `POST /clubs` and a `name`. Generate a single-use invitation with `POST /clubs/{id}/invite`. Submit it as `{"code":"…"}` to `POST /clubs/join`. Keep codes out of URLs, logs and analytics.
- Use `POST /clubs/{id}/discuss` with `pickId`, `checkpoint` and the reviewed `body`. Checkpoints are 0, 25, 50, 75 and 100. Reload the room after changes. The server enforces progress, membership and book permissions. Never send a private annotation object.
- On `POST /clubs/{id}/start`, include `expectedCurrentPickId` with the current pick ID or explicit null when there is no read. On 409, reload the ballot and confirm any replacement again. Omission preserves the original behavior for older clients.
- Hosts can page through `GET /clubs/{id}/members`. Each response has up to 25 eligible `members` with `id` and `name`. Use `?after={next}` until `next` is null. After confirmation send `POST /clubs/{id}/transfer` with `{"userId":42}`. On 204 clear cached invitations and reload host controls. On 409 fetch the candidates again.
- Request past reads from `GET /clubs/{id}/archive` and individual discussions from `GET /clubs/{id}/archive/{pickId}`. Paginate posts using `GET /clubs/{id}/reads/{pickId}/posts?checkpoint=50&before={messageId}`. Discard stale pages on rewind or loss of access.

### Listening and export

With `listening-v1`, `GET /enve/listening` returns private `listening`, `saved` and `recent` shelves and seven local `days` of listening time in seconds. Audio positions and chapter boundaries use milliseconds on the book timeline and may be null. Use the playback state and manifest for the exact asset and position.

Use `POST /books/files/{fileId}/sessions` to record listening time. Send `sessionType` set to `listen`, a unique `sessionId`, ISO timestamps `startedAt` and `endedAt`, and cumulative `durationSeconds` of actual playback. Keep the same start, source and ID for checkpoints and the final pause. A track can change within the same book. Shorter or repeated reports do not add seconds. Start a new ID after a pause. The browser checkpoints each minute and on backgrounding.

The authenticated `/scan` socket sends `listening:changed` to the affected account. It contains no book or position data. Refresh any visible listening shelves, coalesce repeated events and fetch the latest playback state on open.

With `m4b-export`, send `POST /audiobooks/{bookId}/export-m4b` to start or rejoin a job. A 202 response includes `id`, `status`, `progress` and `filename`. Poll that path with `/{id}` appended every few seconds while status is `preparing`. On `ready`, stream `/{id}/download` once. Use `DELETE` on the job to cancel. Stop polling on `failed`, on loss of access or when the user signs out. A 429 means the encoder or queue is busy. See [export limits](GUIDE.md#audiobooks).

### Resets and offline changes

A dated position at 0% or 100% can be a real page or track position. Apply it to that format even if the app hides it from Continue reading. For example, an audiobook at 100% and an EPUB at 60% still have two saved places. Use the individual positions for sync and the card percentage for display. A manual book status takes precedence over automatic shelf placement.

On refresh, read `currentlyReading.resets` from the Hearth response even when `books` is empty. The server lists up to 100 recent resets for visible books, newest first. Match the signed-in account, `bookId`, `kind` and `fileIds`. A text event identifies one file. An audio event covers the whole track list. Apply `resetAt` only if the device has no newer or pending edit. An unlisted book may simply be older, filtered or in another library. Fetch the individual position on open.

Playback responses may include the last accepted `operationId`. When a pause follows an unacknowledged save, check that ID before rebasing the pause. A matching ID and the next revision identify the missing acknowledgement. A different ID can indicate activity on another device, even when a clear and restart reuse a revision number.

Keep an offline edit’s original time and file ID. Retrying with the current time can undo a rewind made on a different device. Only remove the pending change after the server accepts it or confirms that it was superseded. A newer local edit takes priority over an older request still in flight.

- To clear one reading position, use `DELETE /reading-progress/{fileId}`. A cleared file returns zero percent and an ISO `resetAt` until the reader makes a new edit. A never-opened file has no reset time. Compare a reset against the time of the last local edit before returning to the beginning.
- To clear listening without moving the page, use `DELETE /audiobooks/{bookId}/playback-state`. A GET without a saved position returns 204. Only an explicit reset covering all current tracks includes the UTC time in the `X-Enve-Playback-Reset-At` response header. Keep this header intact at the reverse proxy. An empty response alone leaves local progress unchanged. A pre-reset save rejected while playback is still cleared returns 409 with `errorCode` set to `PLAYBACK_RESET` and the reset time in `errorMeta.resetAt`. Discard only the matching capture at or before that time.
- For other 409 responses, reload playback state. If the server has a newer capture, use its asset and offset. If the local capture is newer, retry against the current revision with its original operation ID. A failed request gives no evidence of a reset.
- Use one synchronized clock on the host and automatic time on each device. The library limits future edit times to the time it receives the request.
