# GIF Search for Asyar

An [Asyar](https://github.com/Xoshbin/asyar) launcher extension for finding an animated GIF and
copying it to the clipboard **as a file**. Pasting into Slack, Discord, Messages or Notes delivers
the animated GIF itself, not a link.

It searches GIPHY or KLIPY, whichever you pick. It runs in Asyar's sandbox and asks for only three
permissions, each explained [below](#permissions).

GIF Search is independently developed. It is not a GIPHY or KLIPY product, and neither GIPHY nor
KLIPY endorses it.

## What it does

- Open **GIF Search** from Asyar and type in Asyar's own search bar.
- With an empty query it shows **Trending** GIFs. As you type, it searches once you stop typing for
  half a second.
- Results appear as a grid of up to 24 animated thumbnails.
- The arrow keys move the selection through the grid. Enter, or a click, copies the selected GIF.
- After a copy, Asyar shows "Copied" and hides, so you can paste right away.
- Escape goes back, as everywhere else in Asyar.

## Requirements

- macOS.
- Asyar 0.1.2 or later (the extension needs Asyar's extension SDK 4.22 or a later 4.x).
- A free API key from [GIPHY](#get-a-giphy-api-key) or [KLIPY](#get-a-klipy-api-key). You bring
  your own key: the extension ships with none.

## Install

### From the Asyar Store

1. Open Asyar and type **store**, then press Enter to open the Extension Store.
2. Find **GIF Search** and install it.
3. The first time you open GIF Search, Asyar shows the permissions it asks for. Review them (see
   [Permissions](#permissions)) and accept.

### From a GitHub Release file

Each release on this repository's Releases page has an `.asyar` file attached, for example
`io.github.edborsa.gifsearch-0.1.0.asyar`. Installing from a file needs Asyar's Developer Mode.

1. Download the `.asyar` file of the release you want.
2. In Asyar, open Settings (`⌘,`), go to **Advanced** and turn on **Developer Mode**.
3. Go to **Settings → Extensions**, click the **+** button in the toolbar and choose
   **Install from File…**.
4. Pick the `.asyar` file, then restart Asyar.
5. The first time you open GIF Search, Asyar shows its permissions. Review and accept them.

## Set up an API key

Asyar doesn't ask for a key when you first open GIF Search. Instead the view says
"Add your GIPHY API key in GIF Search's extension preferences" until you add one.

The preferences live in **Settings → Extensions**: select **GIF Search** and its preferences show
in the detail panel on the right. Asyar stores both key fields encrypted on your Mac and leaves
them out of settings sync. The extension never logs or shows a key.

### Choose the Provider

The **Provider** preference picks the GIF service to search: **GIPHY** (the default) or **KLIPY**.
Only the chosen one is called, and each needs its own key in its own field. You only need a key for
the Provider you use. Changing a preference takes effect right away, without reinstalling.

### Get a GIPHY API key

1. Go to [developers.giphy.com](https://developers.giphy.com/) and log in, or create a free
   account.
2. Open the [Dashboard](https://developers.giphy.com/dashboard/) and click **Create an API Key**
   (or **Create an App**).
3. Choose **API**, not SDK.
4. Give the app a name and a short description (for example "GIF Search for Asyar"), accept the
   terms and create it.
5. Copy the API key shown for the new app.
6. In Asyar, paste it into GIF Search's **GIPHY API key** preference and leave **Provider** on
   **GIPHY**.

New GIPHY keys are beta keys, limited to 100 API calls per hour. See [Limitations](#limitations).

### Get a KLIPY API key

1. Go to the [KLIPY Partner Panel](https://partner.klipy.com/) and sign up, or log in.
2. Create an app there and copy its API key.
3. In Asyar, paste it into GIF Search's **KLIPY API key** preference and set **Provider** to
   **KLIPY**.

A new KLIPY key starts in testing mode, limited to 100 API calls per hour. You can request
production access in the Partner Panel. See [Limitations](#limitations).

### Other preferences

- **Rating**: the most mature content the Provider may return: G, PG, PG-13 (the default) or R.
  These are GIPHY's levels. For KLIPY they map to its content filter: G is high, PG is medium,
  PG-13 is low and R is off.
- **Language**: the language your search queries are written in (default English). GIPHY uses it
  for searches. KLIPY uses it for both searches and Trending.

## Permissions

Asyar lists these for your review the first time you open the extension. Nothing else is
requested: no file access, no storage.

| Permission                          | Why                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `network`                           | To call the chosen Provider's search and Trending API, and to download thumbnails and the GIF you copy. Every request goes through Asyar's network service.                                                                                                                                                            |
| `clipboard:write`                   | To put the copied GIF on the clipboard as a file. The extension never reads the clipboard.                                                                                                                                                                                                                             |
| `shell:spawn` for `/usr/bin/base64` | To write the downloaded GIF to a temporary file, because Asyar gives sandboxed extensions no other way to create a file, and the clipboard needs a file on disk to paste an animated GIF. The extension pipes the GIF's base64 text into macOS's own `base64` tool, which decodes it to `/tmp/asyar-gif-<gif-id>.gif`. |

Why base64 and not something simpler, and what trusting it means, is recorded in
[ADR-0001](docs/adr/0001-copy-gif-file-via-base64-spawn.md). In short:

- A GIF link or a still image is not enough. A link pastes as a link in most apps, and Asyar's image
  clipboard type keeps only the first frame.
- `base64` was chosen over `curl` because it has no network access of its own. Downloads stay inside
  Asyar's network service.
- Asyar trusts a spawned program by its path, not by its arguments, and the trust is permanent
  until you revoke it in Asyar's settings. So trusting `base64` lets this extension read and write
  any file your user account can. The code that calls it is small, so you can audit it:
  [`src/gifCopier.ts`](src/gifCopier.ts). It always runs `/usr/bin/base64 -D -o` with a path built
  from a GIF id that must be a safe file name, and it writes nothing unless the download really is
  a GIF.
- The manifest names only `/usr/bin/base64` for `shell:spawn`, so accepting the permissions trusts
  that one program. The extension never runs any other. If it tried, Asyar would ask you first.
- This is meant to be temporary. Once Asyar offers a way to copy a file from a URL, a change
  proposed upstream, the extension will drop `shell:spawn`.

## Attribution

- With GIPHY, the view shows "Powered by GIPHY", as GIPHY's API terms require.
- With KLIPY, the view shows "Powered by KLIPY" and a "Search KLIPY" heading at the top. KLIPY's
  attribution rules ask for "Search KLIPY" as the search bar's placeholder, which an Asyar extension
  can't set (see [Limitations](#limitations)).
- GIPHY and KLIPY are trademarks of their owners. The extension's name and icon use neither.
- Each Provider's GIFs are shown on their own, in the order the Provider returns them, and are
  never mixed with the other Provider's.

## Limitations

- **10 MiB cap.** Asyar's network service refuses responses over 10 MiB, so a GIF whose Original is
  larger can't be copied. The view says so; pick another GIF. When the Provider doesn't report
  the Original's size, the download itself fails, and the message says the GIF may be over the
  limit.
- **Slow downloads time out.** Asyar gives each request about 10 seconds, so a large GIF on a slow
  connection can fail to download.
- **Copies are temporary files.** A copied GIF is saved as `/tmp/asyar-gif-<gif-id>.gif` for GIPHY
  and `/tmp/asyar-gif-klipy-<id>.gif` for KLIPY. Copying the same GIF again overwrites the same
  file. macOS clears `/tmp` when you restart and removes files older than about 3 days, so pasting
  a GIF copied long ago can fail. Copy it again.
- **No "Search KLIPY" placeholder.** Asyar's search bar always says "Search..." and an extension
  can't change it, so with KLIPY the "Search KLIPY" text appears as a heading in the view instead.
- **Rate limits.** New GIPHY beta keys and KLIPY testing keys allow 100 API calls per hour. Each
  search and each Trending load counts as one call. The extension waits until you stop typing
  before it searches and never refetches when you move the selection, but heavy use can still hit
  the limit. The view then says the Provider is limiting requests; wait and try again.
- **No first-launch key prompt.** Asyar doesn't ask for a key when you first open the extension,
  because neither key is required up front (you only need the one for your Provider). The view
  tells you which key to add.
- **First 24 GIFs only.** There is no scrolling to load more.
- **macOS only.** The copy relies on macOS's `/usr/bin/base64`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, scripts, quality gates and the issue workflow.
Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE) © 2026 Eduardo Borsa
