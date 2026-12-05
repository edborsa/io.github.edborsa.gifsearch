# Draft issue: copy a file from a URL to the clipboard

> **Local draft. Not posted.** Target: [Xoshbin/asyar](https://github.com/Xoshbin/asyar) issues,
> using the **Feature Request** template (`.github/ISSUE_TEMPLATE/feature_request.yml`). CONTRIBUTING
> asks for an issue before any cross-cutting feature, so this goes first and the PR waits for a
> reply. All code links point at commit
> [`29fa9d8`](https://github.com/Xoshbin/asyar/commit/29fa9d8ce04ee63733a0cb73c812310e3682c6ef)
> (`chore: release 0.1.3-1`, 5 Dec 2026). A search of open and closed issues found nothing similar.

**Title:** `[Feature]: Let extensions copy a downloaded file (e.g. an animated GIF) to the clipboard`

**Labels (set by the template):** `enhancement`

---

### Is your feature request related to a problem?

I'm building a GIF search extension. When the user picks a GIF, it should go on the clipboard as
an animated GIF file, so pasting into Messages, Slack or Mail sends the GIF itself. A sandboxed
extension can't do that today:

- **The `image` clipboard type loses the animation.** `writeToClipboard` sends `image` items to the
  clipboard plugin's `writeImage`, which writes a still image, so only the first frame is pasted
  ([`clipboardHistoryService.ts` L668-670, L699-710][write-image]).
- **The `files` type needs a file that already exists.** It parses `content` as a list of paths and
  calls `writeFiles` ([L676-678, L723-731][write-files]). The extension can download the GIF with
  `network.fetch`, but there is no API to save those bytes to disk: the `files` permissions are
  read-only, `fs:write` only covers `fs:trash`, and `cache:*` is a key-value store
  ([`permissions.rs` L250-252, L365-380][perm-files]).
- **`network.fetch` caps responses at 10 MiB** and returns binary bodies as base64 over IPC
  ([`network/service.rs` L12-15, L505][fetch-cap]). The SDK's default IPC timeout is 10 s
  ([`MessageBroker.ts` L168-173][broker-timeout]). Larger GIFs can't be copied at all, and big
  ones are slow to send.

The only workaround I found is `shell:spawn`: fetch the GIF as base64, pipe it into
`/usr/bin/base64 -D -o /tmp/<id>.gif`, then copy that path with the `files` type. It works, but
the user has to trust a binary that can read and write any file they own, just to copy a GIF.

### Proposed Solution

A host-side clipboard method that downloads a URL into Asyar's own storage and puts the file on the
clipboard:

```ts
// asyar-sdk: IClipboardHistoryService
writeFileFromUrl(url: string): Promise<void>;
```

Asyar already does almost exactly this for remote extension icons. It fetches them in Rust through
the scoped network path (`network` permission, SSRF, LAN and redirect checks, an HTTPS-only
option), caps the size, and writes the bytes to a cache file keyed by extension and URL
([`icons/remote.rs` L67-80, L106-161, L351-359][remote-icon];
[`fetch_scoped_bytes`, `network/service.rs` L207-244][fetch-bytes]). The new method would reuse
those pieces:

1. Require both `clipboard:write` and `network`, and a real extension caller (no `None`/`asyar`),
   like `fetch_url_with_secrets` checks two permissions
   ([`commands/system.rs` L12-24][two-perms]).
2. Download with `fetch_scoped_bytes`, HTTPS only, with its own size cap. The bytes never cross
   IPC, so the cap can be larger than 10 MiB (I'd suggest 50 MiB).
3. Accept only a short list of content types (GIF, PNG, JPEG, WebP) and check the file's magic
   bytes, so the extension can't put an arbitrary executable on the clipboard.
4. Write the file atomically into an app-owned folder such as `$APPDATA/clipboard_downloads/`,
   named by a hash of the extension id and URL. The extension never chooses a path.
5. Call `writeFiles([path])` and resolve.

No new permission and no manifest change. Existing extensions are unaffected.

I'm happy to send the PR. I have a sketch ready, but would like a yes on the shape first.

**Open questions**

- Size cap: 50 MiB, or something else?
- Clean-up: delete files older than, say, 7 days on each call? Clipboard History may still point at
  a file after that.
- Should the caller be able to choose a file name? Some apps show it on paste. It would need
  strict sanitising.

### Alternatives Considered

- **Paste the URL instead of the file.** Most apps then send a link, not the GIF.
- **Keep the animation in the `image` type.** That depends on the clipboard plugin and each OS's
  image formats, and would still need the bytes on disk.
- **A general file-write API for extensions** (e.g. `fs:write` into an extension folder). Much wider
  than this need, and a larger review.
- **`shell:spawn` of `base64` or `curl`**, which is what I do today. `curl` also skips Asyar's
  network checks.
- **Reusing the remote-icon cache.** Icons are capped at 2 MiB and the extension gets an
  `asyar-icon://` URL, not a path ([`icons/remote.rs` L26-27][icon-cap]).

[write-image]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src/services/clipboard/clipboardHistoryService.ts#L668-L710
[write-files]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src/services/clipboard/clipboardHistoryService.ts#L676-L731
[perm-files]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src-tauri/src/permissions.rs#L250-L380
[fetch-cap]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src-tauri/src/network/service.rs#L12-L15
[broker-timeout]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-sdk/src/ipc/MessageBroker.ts#L168-L173
[remote-icon]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src-tauri/src/icons/remote.rs#L67-L161
[fetch-bytes]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src-tauri/src/network/service.rs#L207-L244
[two-perms]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src-tauri/src/commands/system.rs#L12-L24
[icon-cap]: https://github.com/Xoshbin/asyar/blob/29fa9d8ce04ee63733a0cb73c812310e3682c6ef/asyar-launcher/src-tauri/src/icons/remote.rs#L26-L27
