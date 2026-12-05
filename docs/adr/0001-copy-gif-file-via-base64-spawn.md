# Copy the GIF file by writing it with a spawned `/usr/bin/base64`

Copying a GIF must put the actual animated file on the clipboard. A URL is not useful here, because most apps then paste a link instead of the GIF. Asyar (v0.1.2) gives sandboxed extensions no way to write a file. The clipboard `image` type keeps only the first frame and re-encodes it to PNG, while the `files` type needs a path that already exists on disk. So the extension downloads the **Original** through Asyar's `network` service, which returns it base64-encoded. It then pipes that text into `shell:spawn` of `/usr/bin/base64 -D -o /tmp/asyar-gif/<gif-id>.gif` and copies that path with the clipboard `files` type. This is a deliberate, temporary exception to building with no shell: once Asyar has a host-side "copy file from URL" API (to be proposed upstream), we drop `shell:spawn`.

## Considered Options

- **Copy the URL only.** Fully sandboxed, but the user rejected it because it pastes a link, not the GIF.
- **`shell:spawn` of `/usr/bin/curl`.** Simpler, but trusting curl grants unrestricted network access outside Asyar's network gate on top of file read/write. base64 has no network access of its own, and downloads stay inside Asyar's gate.
- **A user-installed macOS Shortcut via `shortcuts:run`.** Needs no shell, but every user would have to install a Shortcut by hand.
- **Asyar's remote-icon cache as a side channel.** Relies on undocumented behaviour, is limited to 2 MB, and can't check whether the file exists.
- **Wait for an upstream API first.** The extension would be useless to its user until a future Asyar release.

## Consequences

- Asyar's trust prompt for `shell:spawn` shows only the binary, never its arguments, and the trust is permanent. Trusting `base64` lets this extension read and write any file the user owns. The code that calls it must stay small and auditable.
- **Originals** larger than Asyar's 10 MiB network response cap cannot be copied.
- Temp files are named by GIF id, so copying the same GIF again overwrites one file. macOS clears `/tmp` on reboot and removes old files after about 3 days, so a copy pasted much later can fail.
