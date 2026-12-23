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
