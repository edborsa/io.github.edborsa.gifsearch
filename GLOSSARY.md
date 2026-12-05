# GIF Search

An Asyar extension for finding an animated GIF from a **Provider** by typing a query, and putting it on the clipboard to paste elsewhere.

## Language

**Provider**:
The external service that hosts **GIFs** and answers searches: GIPHY or KLIPY. The user picks one in the preferences, and only that one is called.
_Avoid_: Source, backend, API

**GIF**:
One animated image as the **Provider** knows it, with one identity and several **Renditions**.
_Avoid_: Result, item, media

**Rendition**:
One size or format of a **GIF** served by the **Provider**; the same **GIF** has many.
_Avoid_: Version, variant, image

**Thumbnail**:
The small animated **Rendition** shown in the grid while browsing.
_Avoid_: Preview, still

**Original**:
The `.gif` **Rendition** of a **GIF** at the **Provider**'s highest quality, the one that gets copied.
_Avoid_: Full, download

**Trending**:
The **Provider**'s current list of popular **GIFs**, shown when the query is empty.
_Avoid_: Popular, featured, home

**Rating**:
The content-maturity level (G, PG, PG-13, R), used to filter which **GIFs** a search returns. GIPHY's levels; other **Providers** map them to their own (KLIPY: high, medium, low, off).
_Avoid_: Filter, safety level
