# Draft PR: `clipboard.writeFileFromUrl`

> **Local draft. Not posted.** Open only after the maintainer agrees on the shape in the issue
> ([copy-file-from-url-issue.md](copy-file-from-url-issue.md)). Base: `main` of
> [Xoshbin/asyar](https://github.com/Xoshbin/asyar). Branch: `feat/clipboard-write-file-from-url`.
> Line numbers below are at commit
> [`29fa9d8`](https://github.com/Xoshbin/asyar/commit/29fa9d8ce04ee63733a0cb73c812310e3682c6ef)
> (`chore: release 0.1.3-1`). The body follows `.github/PULL_REQUEST_TEMPLATE.md`; validate it with
> `node scripts/check-pr.mjs --body-file <file>` before posting. Tick boxes only once they are true.

**Title:** `feat(clipboard,sdk): let extensions copy a downloaded file to the clipboard`

---

## What changed

Extensions can now put a file from the web on the clipboard with one call:

```ts
const clipboard = context.getService<IClipboardHistoryService>('clipboard');
await clipboard.writeFileFromUrl('https://media.giphy.com/media/<id>/giphy.gif');
```

Asyar downloads the URL in Rust, through the same scoped network path as remote icons, saves it
under `$APPDATA/clipboard_downloads/`, and writes it as a `files` clipboard item. The extension
needs `clipboard:write` and `network`. Nothing new goes in the manifest.

- **Before (issue / current behavior):** an extension could not copy an animated GIF. The `image`
  type pastes a still frame, and the `files` type needs a file on disk that the extension has no
  way to write. The only workaround was `shell:spawn`. Closes #<issue>.
- **After (fix / new behavior):** `writeFileFromUrl(url)` puts the real file on the clipboard.
  Pasting into Finder, Messages or Slack gives the animated GIF. Files up to 50 MiB are accepted;
  bigger files, non-HTTPS URLs, other content types and blocked hosts are rejected with an error.

## Affected areas

- [ ] Launcher UI / UX (visuals, interactions, keyboard shortcuts, settings)
- [ ] SDK / Extensions (`asyar-sdk`, extension runtime, IPC contracts, manifest)
- [ ] Rust Backend / Platform (Tauri commands, search, storage, OS integration)
- [ ] Docs / Tooling / Other (docs, CI, build scripts, locales)

(Tick SDK, Rust and Docs.)

## Manual smoke test & Validation

- [ ] I manually smoke-tested this in the running app (`pnpm dev`) and visually verified the fix/feature works.

Plan: in `pnpm dev`, a test extension copies a GIPHY GIF; paste into Finder, Messages and Slack
and check it animates. Then try an `http://` URL, a 60 MiB file, a `text/html` URL, and an
extension without `network`, and check each one is refused. Run `pnpm check:ci`.

## AI usage

- [ ] AI tools helped produce this change.
- [ ] I ran the `asyar-contribution` skill (`.agents/skills/asyar-contribution/SKILL.md`), followed it, and reviewed every generated line.

(Both will be true. CI fails if only the first is ticked.)

## Boundaries

- [ ] Zero-hardcoded-strings i18n policy respected (if UI strings were added/changed).
- [ ] Third-party extension compatibility preserved (no breaking changes to published extension contracts without deprecation/boundary adapter).
- [ ] Hot paths remain fast and unblocked (window reveal, keystroke search, and 120 FPS UI responsiveness).
- [ ] `pnpm check:ci` (or the relevant inner-loop checks) passes locally.

(No UI strings. Additive API only. The download runs off the UI thread, and the file write runs in
`spawn_blocking`.)

---

## Diff sketch (not part of the PR body)

A sketch to agree on the shape, not a finished patch. It reuses the remote-icon pieces:
`fetch_scoped_bytes` ([`network/service.rs` L207-244][fetch-bytes]), `cache_key`,
`validate_owner` and `write_cache_file` ([`icons/remote.rs` L67-80, L254-264, L351-359][remote]),
and `build_lan_policy` ([`commands/system.rs` L203-221][system]).

### Rust: new `clipboard_cache/downloads.rs`

A sibling folder (`clipboard_downloads/`), not a subfolder of `clipboard_cache/`, so
`forget_image` and the history-row cleanup never touch these files
([`clipboard_cache/mod.rs` L48-54][cache-mod]).

```rust
//! Files an extension asks the host to download and put on the clipboard.
//! The extension can't write files itself, so the host fetches the URL through
//! the scoped network path and keeps the bytes under `clipboard_downloads/`.

use crate::error::AppError;
use crate::icons::remote::{cache_key, validate_owner, write_cache_file};
use crate::network::client_pool::ScopedHttpClientPool;
use crate::network::lan_policy::LanPolicy;
use crate::network::service::{fetch_scoped_bytes, FetchRequest};
use std::path::{Path, PathBuf};
use std::time::Duration;

/// Largest download accepted. The bytes stay in Rust, so this is not tied to
/// `MAX_RESPONSE_BYTES`, which bounds what crosses IPC.
pub const MAX_DOWNLOAD_BYTES: usize = 50 * 1024 * 1024;

/// Downloads older than this are deleted on the next call.
const MAX_AGE: Duration = Duration::from_secs(7 * 24 * 60 * 60);

pub fn downloads_dir(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("clipboard_downloads")
}

/// Maps the declared type to a file extension, and refuses the body unless
/// its first bytes match that type.
pub fn file_extension(content_type: Option<&str>, bytes: &[u8]) -> Result<&'static str, AppError> {
    let mime = content_type
        .and_then(|value| value.split(';').next())
        .map(|value| value.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let (extension, matches) = match mime.as_str() {
        "image/gif" => ("gif", bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a")),
        "image/png" => ("png", bytes.starts_with(b"\x89PNG\r\n\x1a\n")),
        "image/jpeg" => ("jpg", bytes.starts_with(b"\xff\xd8\xff")),
        "image/webp" => ("webp", bytes.len() > 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP"),
        _ => return Err(AppError::Validation(format!("Unsupported file type '{mime}'"))),
    };
    if !matches {
        return Err(AppError::Validation("File content does not match its type".into()));
    }
    Ok(extension)
}

pub async fn download(
    extension_id: &str,
    url: &str,
    dir: &Path,
    lan_policy: Option<&LanPolicy>,
    client_pool: &ScopedHttpClientPool,
) -> Result<PathBuf, AppError> {
    validate_owner(extension_id)?;
    let parsed = url::Url::parse(url).map_err(|_| AppError::Validation("URL is invalid".into()))?;
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(AppError::Validation("URL cannot contain credentials".into()));
    }

    // require_https = true: every hop, redirects included, must stay on HTTPS.
    let fetched = fetch_scoped_bytes(
        FetchRequest { url: url.to_string(), method: None, headers: None, body: None, timeout_ms: Some(30_000) },
        MAX_DOWNLOAD_BYTES,
        true,
        lan_policy,
        Some(extension_id),
        client_pool,
    )
    .await?;
    if !(200..300).contains(&fetched.status) {
        return Err(AppError::Validation(format!("Download returned HTTP {}", fetched.status)));
    }
    let extension = file_extension(fetched.content_type.as_deref(), &fetched.bytes)?;
    let filename = format!("{}.{extension}", cache_key(extension_id, url));

    let dir = dir.to_path_buf();
    tokio::task::spawn_blocking(move || -> Result<PathBuf, AppError> {
        prune_older_than(&dir, MAX_AGE); // best effort, errors ignored
        write_cache_file(&dir, &filename, &fetched.bytes)?; // temp file + rename
        Ok(dir.join(filename))
    })
    .await
    .map_err(|error| AppError::Other(format!("Download worker failed: {error}")))?
}

// fn prune_older_than(dir: &Path, max_age: Duration) { ... }  // removes stale files by mtime
// #[cfg(test)] mod tests { type/magic table, credentials, owner, HTTP status, size cap, prune }
```

### Rust: wiring

```diff
--- a/asyar-launcher/src-tauri/src/clipboard_cache/mod.rs
+++ b/asyar-launcher/src-tauri/src/clipboard_cache/mod.rs
@@ -24 +24,2 @@
 pub mod commands;
+pub mod downloads;

--- a/asyar-launcher/src-tauri/src/icons/remote.rs
+++ b/asyar-launcher/src-tauri/src/icons/remote.rs
@@ -351 +351 @@
-fn write_cache_file(cache_dir: &Path, filename: &str, bytes: &[u8]) -> Result<(), AppError> {
+pub(crate) fn write_cache_file(cache_dir: &Path, filename: &str, bytes: &[u8]) -> Result<(), AppError> {

--- a/asyar-launcher/src-tauri/src/commands/system.rs
+++ b/asyar-launcher/src-tauri/src/commands/system.rs
@@ -294,0 +295,27 @@
+/// Downloads `url` for an extension and returns the local path. The frontend
+/// then writes it as a `files` clipboard item. Needs `clipboard:write` (also
+/// checked by the IPC gate) and `network`, like `fetch_url_with_secrets` checks two.
+#[tauri::command]
+pub async fn clipboard_download_file(
+    caller_extension_id: String,
+    url: String,
+    registry: tauri::State<'_, crate::permissions::ExtensionPermissionRegistry>,
+    store: tauri::State<'_, DataStore>,
+    client_pool: tauri::State<'_, crate::network::client_pool::ScopedHttpClientPool>,
+    app_handle: tauri::AppHandle,
+) -> Result<String, AppError> {
+    crate::icons::remote::validate_owner(&caller_extension_id)?;
+    let caller = Some(caller_extension_id.clone());
+    registry.check(&caller, "clipboard:write")?;
+    registry.check(&caller, "network")?;
+    let lan_policy = build_lan_policy(&registry, &store, Some(&caller_extension_id))?;
+    let app_data = tauri::Manager::path(&app_handle)
+        .app_data_dir()
+        .map_err(|error| AppError::Other(format!("app data dir unavailable: {error}")))?;
+    let dir = crate::clipboard_cache::downloads::downloads_dir(&app_data);
+    let path = crate::clipboard_cache::downloads::download(
+        &caller_extension_id, &url, &dir, lan_policy.as_ref(), client_pool.inner(),
+    )
+    .await?;
+    Ok(path.to_string_lossy().into_owned())
+}

--- a/asyar-launcher/src-tauri/src/commands/handlers.rs
+++ b/asyar-launcher/src-tauri/src/commands/handlers.rs
@@ -464 +464,2 @@
                 $crate::commands::fetch_remote_icon,
+                $crate::commands::clipboard_download_file,

--- a/asyar-launcher/src-tauri/src/permissions.rs
+++ b/asyar-launcher/src-tauri/src/permissions.rs
@@ -212 +212,2 @@
         "asyar:api:clipboard:writeToClipboard" => Some("clipboard:write"),
+        "asyar:api:clipboard:writeFileFromUrl" => Some("clipboard:write"),
```

Plus tests: the permission mapping (next to `test_get_required_permission_known_call`), and that
the command refuses an extension without `network` (next to
`remote_icons_require_a_real_extension_with_network`).

### Launcher (TypeScript)

The `clipboard` namespace doesn't inject the caller id
([`ExtensionIpcRouter.ts` L37-77][router-sets]), so this method gets the same kind of special case
`subscribeCapture` has ([L633-647][router-capture]). The id comes from the iframe, never the
payload.

```diff
--- a/asyar-launcher/src/services/extension/ExtensionIpcRouter.ts
+++ b/asyar-launcher/src/services/extension/ExtensionIpcRouter.ts
@@ -111 +111,2 @@
   'clipboard:writeToClipboard': ['item'],
+  'clipboard:writeFileFromUrl': ['url'],
@@ -647,2 +648,8 @@
       args = [callerId];
     }
+    if (ns === 'clipboard' && methodName === 'writeFileFromUrl') {
+      // The download is checked and cached per extension, so the id must come
+      // from the calling iframe.
+      if (!extensionId) throw new Error(`Caller identity missing for ${type}`);
+      args = [extensionId, ...args];
+    }

--- a/asyar-launcher/src/lib/ipc/clipboardCacheCommands.ts
+++ b/asyar-launcher/src/lib/ipc/clipboardCacheCommands.ts
@@ -1 +1 @@
-import { invokeSafe, invokeSafeVoid } from './invokeSafe';
+import { invokeRaw, invokeSafe, invokeSafeVoid } from './invokeSafe';
@@ end of file @@
+/**
+ * Downloads `url` for an extension into `$APPDATA/clipboard_downloads/` and
+ * resolves to the file's path. `invokeRaw`, like `fetchRemoteIcon`: the
+ * extension shows its own error, so no host diagnostic is raised.
+ */
+export async function clipboardDownloadFile(callerExtensionId: string, url: string): Promise<string> {
+  return invokeRaw<string>('clipboard_download_file', { callerExtensionId, url });
+}

--- a/asyar-launcher/src/services/clipboard/clipboardHistoryService.ts
+++ b/asyar-launcher/src/services/clipboard/clipboardHistoryService.ts
@@ -25 +25,5 @@
-import { clipboardAdoptImage, clipboardForgetImage } from '../../lib/ipc/clipboardCacheCommands';
+import {
+  clipboardAdoptImage,
+  clipboardDownloadFile,
+  clipboardForgetImage,
+} from '../../lib/ipc/clipboardCacheCommands';
@@ -683,0 +684,9 @@
+  /**
+   * Download `url` for an extension and put the file on the clipboard.
+   * Rust does the fetch, checks and caching; the webview only sees the path.
+   */
+  public async writeFileFromUrl(callerExtensionId: string, url: string): Promise<void> {
+    const path = await clipboardDownloadFile(callerExtensionId, url);
+    await writeFiles([path]);
+  }
```

Plus a router test that the id is injected from the iframe and that a call without one is refused.

### SDK

The default IPC timeout is 10 s ([`MessageBroker.ts` L168-173][broker]). A 50 MiB download can
take longer, so the proxy passes its own timeout through `BaseServiceProxy.invoke`
([L26-32][base-proxy]).

```diff
--- a/asyar-sdk/src/services/IClipboardHistoryService.ts
+++ b/asyar-sdk/src/services/IClipboardHistoryService.ts
@@ -32 +32,7 @@
   writeToClipboard(item: ClipboardHistoryItem): Promise<void>;
+  /**
+   * Download an HTTPS URL (GIF, PNG, JPEG or WebP, up to 50 MiB) and put it on
+   * the clipboard as a file. Requires `clipboard:write` and `network`.
+   */
+  writeFileFromUrl(url: string): Promise<void>;

--- a/asyar-sdk/src/services/ClipboardHistoryServiceProxy.ts
+++ b/asyar-sdk/src/services/ClipboardHistoryServiceProxy.ts
@@ -63 +63,5 @@
   }
+
+  writeFileFromUrl(url: string): Promise<void> {
+    return this.invoke<void>('clipboard:writeFileFromUrl', { url }, 45_000);
+  }
```

Plus a proxy test, and a short section with an example in
`docs/reference/sdk/clipboard-history-service.md` (its permission list on L9 gains
`writeFileFromUrl`).

### Not in this PR

- Choosing the file name. The file is named by hash, which some apps show on paste.
- Other content types (video, PDF). The allowlist is easy to extend later.

[fetch-bytes]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src-tauri/src/network/service.rs#L207-L244
[remote]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src-tauri/src/icons/remote.rs#L67-L359
[system]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src-tauri/src/commands/system.rs#L203-L221
[cache-mod]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src-tauri/src/clipboard_cache/mod.rs#L48-L54
[router-sets]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src/services/extension/ExtensionIpcRouter.ts#L37-L77
[router-capture]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src/services/extension/ExtensionIpcRouter.ts#L633-L647
[broker]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-sdk/src/ipc/MessageBroker.ts#L168-L173
[base-proxy]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-sdk/src/services/BaseServiceProxy.ts#L26-L32
