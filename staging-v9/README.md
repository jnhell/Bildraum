# Bildraum 9.0 Alpha — separate Pages entry

Open `/Bildraum/staging-v9.html`. Production `index.html`, its assets,
manifest and service worker remain unchanged.

Staging snapshots local metadata once, in the same browser/origin, then
namespaces localStorage, sessionStorage and IndexedDB. OPFS has a separate
directory. Production data is only read; file handles, private photos and
offline/cache data are not cloned. A browser without an existing local
Bildraum snapshot starts with empty test metadata. This is intentionally
not a cloud migration or live synchronization. A failed isolation/snapshot
stops startup before executing application scripts.

Drive uses the existing OAuth read-only scope, hard-blocks non-GET API
methods and film publishing/revocation, and does not revoke the existing
Google grant. Local tag-file writes and PWA/service-worker registration
are disabled in staging. Local film preview uses an isolated iframe.
Existing functionality is otherwise reused via unchanged assets and
staging copies of the production entry, Drive/film/sync/private modules.

The navigation uses stable account/folder IDs, the existing album
activation path, and the same photo keys. The first favorites set contains
the previously opened Drive albums. Hidden albums are filtered again in
the explorer, and favorites don't change the source library or ratings.
Photo-only folders open directly; mixed folders expose the contained
photos and child folders separately. Shared folders are available under
'Für mich freigegeben'. Folder shortcuts and Workspace shared-drive roots
are not implemented in the alpha. Search is deliberately deferred.

Prewarming is best effort, on a connected/visible home page: at most
eight thumbnail previews per participating favorite, six albums per
batch, and a 12 MiB session budget for downloads. Preview errors and
slow networks don't block navigation. Originals/offline copies are
separate. Refreshing or opening albums reuses a short-lived catalog list.

## 9.0 Beta
The same staging URL and storage namespaces are retained. The Favorites and
Drive views now have distinct history routes and per-layout scroll restoration;
albums use their original stable Drive IDs. The wide library rail is aligned
with the settings drawer; phones switch to a dedicated folder view. Branches
expose direct photo access separately from subfolders. Listings are memoized
in memory (24 recent listings, 45-second fresh window, maximum 10-minute
stale window; bounded row count except a single large listing). Refresh keeps
the last listing visible and navigation cancels obsolete requests. No catalog
data is written to Google. Favorite prewarming pauses on metered/slow
connections, has a session album cap, and limits thumbnail attempts. Cached
home thumbnails are visible before a larger copy is available. The Beta
does not yet implement cloud metadata synchronization, global search, or
shared-drive/shortcut traversal.

## 9.0 RC — performance and migration rehearsal
Same URL, same isolated namespace and previously tested favorites. Visible
Drive thumbnails precede optional high-resolution grid upgrades. On a
detected slow connection, automatic upgrades and neighbor prefetch are
paused; explicit detail and original requests continue. Already cached
screen copies are used for thumbnail generation, and a bounded number
of screen-sized copies are retained when an original had to be downloaded.
Idle preview fill is limited to 16 additional images per album visit
unless explicitly pinned; remote thumbnail fetches and full-file requests
have timeouts. Some formats/Drive files still require an original download
when no small preview is accessible. No claimed real-network benchmark.

On the home screen under Settings / Google account, “Drive-Metadaten
übernehmen” explicitly authorizes appDataFolder access. Only the existing
production metadata packets and checkpoints for the verified account are
read. The import counts differences, asks before applying, verifies no
concurrent edits, saves a local recovery point, and uses the existing
metadata register/album/photo identities. Legacy folder tombstones do not
remove catalog albums. Newly discovered imported albums are favorited;
previously unfavorited records are not repinned. No metadata packets or
checkpoints are uploaded; all Drive API calls remain GET-only, film
publishing remains disabled. No two-way sync of stage edits, favorites,
or film data is enabled. Film drafts and sharing metadata remain in the
existing isolated storage. Real account authorization and device/network
tests are still required before a live promotion.

## 9.0 RC2 — Drive loading investigation
Small thumbnail/cache lookups and original downloads use independent bounded
queues. A stalled original no longer consumes a thumbnail slot. Only
visible/requested original fallbacks are queued; idle work yields to both
queues. Download activity resets an inactivity deadline; both RAW range
reads and original transfers have bounded deadlines. Screen-cache lookup
is bounded and unnecessary concurrent full-size decodes are reduced.
Tap the preview counter or use the album's offline-storage settings to
copy the local loading report. It contains aggregate counts, transferred
bytes and allowlisted error categories (not file names, IDs, links,
account information, pixels or authentication tokens). No telemetry is
uploaded. Production files, OAuth grants and storage namespaces remain
unchanged. This does not guarantee that Google provides CORS-readable
thumbnails: new albums may still require original downloads. Test the
actual account and inspect the report before considering live promotion.

## 9.0 RC3 — HEIC/HEIF display
The RC2 report showed successful original transfers followed by repeated
image decode failures in a mixed JPEG/HEIC album. RC3 lazily decodes HEIC
on-device in a single bounded worker using native decoding where possible
or the pinned, unmodified `libheif-js` WASM library. The result is a JPEG
for thumbnail/screen rendering; original Drive files are never modified.
The screen cache stores the converted JPEG. Full-detail HEIC rendering is
bounded to 4096px and the worker rejects inputs over 48 MiB or 50 megapixels
rather than risking runaway memory use. Deterministic decode errors do not
trigger repeated original downloads; refresh can retry. HEIC file actions
retrieve original bytes when available and label a converted copy as a
JPEG preview otherwise. License and build/source references are under
`vendor/libheif/`. The synthetic fixture in `tests/fixtures/` is generated
from two solid colors; the browser smoke page is `staging-v9-heic-check.html`.
No external image converter, no change to Google permissions, and no live
promotion. Other unsupported HEIF sequence variants may still fail.

## 9.0 RC4 — preview-first loading

Drive grid/album previews use local cache, a simple thumbnail GET, an authenticated
thumbnail GET if needed, or a display-only native Google thumbnail. Native
previews are not persisted, used for pixel analysis, or sent to external services.
The allowed thumbnail hosts are limited to Google. Large (over 4 MiB) or unknown
size originals without available previews are deferred; smaller visible files may
generate a thumbnail from one original at a time. Automatic original downloads
for the home screen, grid enhancement, and detail neighbor preloading are off.
The open photo receives screen quality; explicit zoom/download remains available.
Settings → storage offers opt-in preparation of missing local previews (potentially
large downloads). Offline pinning is still explicit. A diagnostic reports local
versus direct previews and deferred originals. Production is unchanged.

## 9.0 RC5 — home library navigation

The home library uses a lightweight, sticky text-tab row. Favorites and Google
Drive remain independent history destinations with their separate scroll
positions. The single add button on Favorites opens a native action sheet on
phones (compact modal on wider devices). Individual photo imports, existing
device-folder imports and creation of a Bildraum organization folder are
separate actions. Version and test-storage information sit in the footer.
The same storage, Drive access, album identity and RC4 photo loading remain
unchanged.

## 9.0 RC6 — sticky navigation and album hero

The library tab header fades against its scroll viewport and uses an exactly
opaque background when pinned, so album rows never show through it.
The album landing hero receives screen quality independently of the grid
upgrade policy: its small preview can load concurrently, cached screen copies
are reused, only one automatic hero request runs at a time, and rapid shuffles
coalesce. On cache misses, the displayed hero may require one original
download; other originals remain subject to RC4's limits. A compact breadcrumb
uses the actual Favorites or Drive entry route and supports returning to Drive
ancestors through the app's normal history. Production remains unchanged.
