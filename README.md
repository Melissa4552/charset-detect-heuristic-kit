# charset-detect-heuristic-kit

Detects text encoding using byte order mark, declared charset, and statistical heuristics.

```js
import { detectCharset, Encoding } from 'charset-detect-heuristic-kit';

const bytes = new Uint8Array([0x68, 0xc3, 0xa9, 0x6c, 0x6c, 0x6f]); // "héllo"
const result = detectCharset(bytes);
console.log(result.encoding); // 'utf-8'
console.log(result.source);   // 'heuristic'
console.log(result.confidence); // 0.8
```

## Why this exists

When you receive bytes from an untrusted or legacy source, you often do not know
the encoding. Guessing wrong silently corrupts text. This library resolves the
encoding in a fixed order — BOM, then declared charset, then a conservative
statistical fallback — and tells you which stage made the decision.

The trade-off is deliberately narrow: the heuristic only distinguishes UTF-8,
Windows-1252, and ISO-8859-1. It will not guess Shift-JIS or EUC-KR. A wrong
guess is worse than an honest `'unknown'`, so anything outside those three is
reported as unknown rather than approximated.

## The awkward edge

A declared `utf-8` charset is not trusted blindly. If the bytes are not valid
UTF-8, the detector falls back to the heuristic and reports `source: 'heuristic'`
with lower confidence. This means a server that lies about its encoding will not
produce a result full of replacement characters.

## API

### `detectCharset(input, options?)`

- `input`: `Uint8Array`, `ArrayBuffer`, or `number[]`.
- `options.contentType`: an HTTP `Content-Type` string; the `charset` parameter is extracted.
- `options.declaredCharset`: an explicit charset label. Takes precedence over `contentType`.

Returns a `CharsetDetectionResult` with `encoding`, `confidence` (0–1), and
`source` (`'bom'`, `'declared'`, or `'heuristic'`).

### `Encoding`

Frozen object of canonical names: `UTF8`, `UTF16LE`, `UTF16BE`, `WINDOWS1252`,
`ISO88591`, `UNKNOWN`.

### `CharsetDetectionResult`

Class with `encoding`, `confidence`, `source`, and a `toString()` method.
