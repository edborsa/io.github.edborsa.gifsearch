/**
 * The GIF copier: the single copy function of ADR-0001.
 *
 * All file-and-clipboard work lives here, so swapping the base64 route for an
 * upstream Asyar "copy file from URL" API later is a one-place change.
 */
import type { Host, HostError } from './host/host';
import type { Gif } from './provider';

/** The only program the extension spawns (pre-trusted in manifest.json). */
export const BASE64_PROGRAM = '/usr/bin/base64';

/** Asyar's network service refuses responses larger than this many bytes. */
export const MAX_ORIGINAL_BYTES = 10 * 1024 * 1024;

/** "GIF8" in base64: every GIF87a/GIF89a body starts with it. */
const GIF_BASE64_PREFIX = 'R0lGOD';

/** Why a copy failed. Nothing reaches the clipboard in any of these cases. */
export type CopyFailure =
  /** The **GIF** id isn't a safe file name, so no path was built. */
  | 'unsafe-id'
  /** The **Original** is over {@link MAX_ORIGINAL_BYTES}, so it wasn't downloaded. */
  | 'too-large'
  /** The download failed, timed out or got an error status. */
  | 'download'
  /**
   * The download failed and the Provider didn't report the **Original**'s size, so
   * it may be over {@link MAX_ORIGINAL_BYTES}: Asyar fails such a download like any other.
   */
  | 'download-unknown-size'
  /** The download wasn't a GIF, so nothing was written. */
  | 'not-a-gif'
  /** base64 couldn't run, or didn't exit cleanly. */
  | 'write'
  /** The file was written, but the clipboard write failed. */
  | 'clipboard';

/** The outcome of {@link copyGif}. */
export type CopyResult =
  { readonly ok: true } | { readonly ok: false; readonly failure: CopyFailure };

/**
 * Whether a **GIF** id is safe to put in a file name: 1 to 64 ASCII letters,
 * digits, `_` or `-`. That rules out `/`, `.`, whitespace and control characters,
 * so no id can escape `/tmp` or change the path's shape.
 */
export function isSafeGifId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

/** Where a copied GIF is written: flat in /tmp, named by GIF id (ADR-0001). Validate the id first. */
export function copyPath(gifId: string): string {
  return `/tmp/asyar-gif-${gifId}.gif`;
}

const failed = (failure: CopyFailure): CopyResult => ({ ok: false, failure });

/** Downloads the **Original** as base64, or says why it can't be used. */
async function download(
  host: Host,
  gif: Gif,
): Promise<{ readonly body: string } | { readonly failure: CopyFailure }> {
  try {
    const response = await host.fetchBase64(gif.originalUrl);
    if (!response.ok) return { failure: 'download' };
    // base64 -D exits 0 on input that isn't base64, so its exit code proves nothing.
    if (!response.body.startsWith(GIF_BASE64_PREFIX)) return { failure: 'not-a-gif' };
    return { body: response.body };
  } catch (error) {
    // The host rejects only with HostError; `unexpected-body` means a text response.
    return { failure: (error as HostError).kind === 'unexpected-body' ? 'not-a-gif' : 'download' };
  }
}

/** Decodes `body` into `path` with the trusted base64. Resolves whether it worked. */
async function writeFile(host: Host, path: string, body: string): Promise<boolean> {
  try {
    const result = await host.spawn({
      program: BASE64_PROGRAM,
      args: ['-D', '-o', path],
      stdin: body,
    });
    return result.exitCode === 0;
  } catch {
    return false;
  }
}

/**
 * Copies a **GIF**'s **Original** to the clipboard as a file (ADR-0001), then
 * confirms with a "Copied" HUD, which hides the launcher.
 *
 * In order: validates the id, rejects an **Original** over 10 MiB, downloads it
 * through the host, checks it is a GIF, has `/usr/bin/base64` write it to
 * `/tmp/asyar-gif-<id>.gif`, and puts that path on the clipboard. Each step runs
 * only if the one before it worked. Never rejects.
 */
export async function copyGif(host: Host, gif: Gif): Promise<CopyResult> {
  if (!isSafeGifId(gif.id)) return failed('unsafe-id');
  if (gif.originalSize !== undefined && gif.originalSize > MAX_ORIGINAL_BYTES) {
    return failed('too-large');
  }

  const original = await download(host, gif);
  if ('failure' in original) {
    const sizeUnknown = original.failure === 'download' && gif.originalSize === undefined;
    return failed(sizeUnknown ? 'download-unknown-size' : original.failure);
  }

  const path = copyPath(gif.id);
  if (!(await writeFile(host, path, original.body))) return failed('write');

  try {
    await host.writeClipboardFiles([path]);
  } catch {
    return failed('clipboard');
  }

  try {
    await host.showHud('Copied');
  } catch {
    // The GIF is on the clipboard: hide the launcher anyway, so the user can paste.
    host.hideLauncher();
  }
  return { ok: true };
}
