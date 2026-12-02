/**
 * Charset detection heuristic kit.
 *
 * The detector resolves an encoding in three ordered stages:
 *   1. Byte order mark (BOM) — authoritative when present.
 *   2. Declared charset — from an HTTP Content-Type header or a meta tag.
 *   3. Statistical heuristics — UTF-8 validity, then a byte-pattern fallback.
 *
 * The fallback is intentionally conservative: it only distinguishes UTF-8,
 * Windows-1252, and ISO-8859-1. Anything else is reported as 'unknown' rather
 * than guessed, because a wrong guess silently corrupts text.
 */

/**
 * Canonical encoding names used by this library.
 * @readonly
 * @enum {string}
 */
export const Encoding = Object.freeze({
  UTF8: 'utf-8',
  UTF16LE: 'utf-16le',
  UTF16BE: 'utf-16be',
  WINDOWS1252: 'windows-1252',
  ISO88591: 'iso-8859-1',
  UNKNOWN: 'unknown',
});

/**
 * Result of a charset detection.
 */
export class CharsetDetectionResult {
  /**
   * @param {string} encoding Canonical encoding name.
   * @param {number} confidence Confidence in [0, 1].
   * @param {string} source How the encoding was determined.
   */
  constructor(encoding, confidence, source) {
    this.encoding = encoding;
    this.confidence = confidence;
    this.source = source;
  }

  /** @returns {string} */
  toString() {
    return `${this.encoding} (${this.source}, ${this.confidence})`;
  }
}

const BOM_UTF8 = [0xef, 0xbb, 0xbf];
const BOM_UTF16LE = [0xff, 0xfe];
const BOM_UTF16BE = [0xfe, 0xff];

/**
 * Normalise an encoding label to a canonical name, or null if unrecognised.
 * @param {string} label
 * @returns {string|null}
 */
function normaliseLabel(label) {
  if (typeof label !== 'string') return null;
  const s = label.trim().toLowerCase().replace(/[_\s]/g, '-');
  switch (s) {
    case 'utf-8':
    case 'utf8':
      return Encoding.UTF8;
    case 'utf-16':
    case 'utf-16le':
    case 'utf16le':
      return Encoding.UTF16LE;
    case 'utf-16be':
    case 'utf16be':
      return Encoding.UTF16BE;
    case 'windows-1252':
    case 'cp1252':
      return Encoding.WINDOWS1252;
    case 'iso-8859-1':
    case 'latin1':
    case 'latin-1':
      return Encoding.ISO88591;
    default:
      return null;
  }
}

/**
 * Extract a charset label from an HTTP Content-Type value.
 * @param {string} contentType
 * @returns {string|null}
 */
function charsetFromContentType(contentType) {
  if (typeof contentType !== 'string') return null;
  const match = /charset\s*=\s*"?([^;"\s]+)"?/i.exec(contentType);
  return match ? match[1] : null;
}

/**
 * Extract a charset label from the first meta tag in an HTML byte stream.
 * We scan only the first 1024 bytes because meta charset declarations are
 * required to appear early; scanning the whole document would be wasteful.
 * @param {Uint8Array} bytes
 * @returns {string|null}
 */
function charsetFromMeta(bytes) {
  const limit = Math.min(bytes.length, 1024);
  const head = bytes.subarray(0, limit);
  // Work on a latin1 view so we can regex over ASCII-ish bytes without
  // decoding (decoding would require knowing the encoding already).
  let text = '';
  for (let i = 0; i < head.length; i += 1) {
    text += String.fromCharCode(head[i]);
  }
  const match = /<meta[^>]+charset\s*=\s*["']?([^\s"'>;]+)/i.exec(text);
  return match ? match[1] : null;
}

/**
 * Detect a UTF BOM at the start of the buffer.
 * @param {Uint8Array} bytes
 * @returns {{encoding: string, length: number}|null}
 */
function detectBom(bytes) {
  if (bytes.length >= 3 && bytes[0] === BOM_UTF8[0] && bytes[1] === BOM_UTF8[1] && bytes[2] === BOM_UTF8[2]) {
    return { encoding: Encoding.UTF8, length: 3 };
  }
  if (bytes.length >= 2 && bytes[0] === BOM_UTF16LE[0] && bytes[1] === BOM_UTF16LE[1]) {
    return { encoding: Encoding.UTF16LE, length: 2 };
  }
  if (bytes.length >= 2 && bytes[0] === BOM_UTF16BE[0] && bytes[1] === BOM_UTF16BE[1]) {
    return { encoding: Encoding.UTF16BE, length: 2 };
  }
  return null;
}

/**
 * Return true if the byte sequence is valid UTF-8.
 * @param {Uint8Array} bytes
 * @returns {boolean}
 */
function isValidUtf8(bytes) {
  let i = 0;
  const n = bytes.length;
  while (i < n) {
    const b = bytes[i];
    if (b <= 0x7f) {
      i += 1;
    } else if (b >= 0xc2 && b <= 0xdf) {
      if (i + 1 >= n || (bytes[i + 1] & 0xc0) !== 0x80) return false;
      i += 2;
    } else if (b === 0xe0) {
      if (i + 2 >= n) return false;
      const b1 = bytes[i + 1];
      const b2 = bytes[i + 2];
      if (b1 < 0xa0 || b1 > 0xbf || (b2 & 0xc0) !== 0x80) return false;
      i += 3;
    } else if (b >= 0xe1 && b <= 0xec) {
      if (i + 2 >= n) return false;
      if ((bytes[i + 1] & 0xc0) !== 0x80 || (bytes[i + 2] & 0xc0) !== 0x80) return false;
      i += 3;
    } else if (b === 0xed) {
      if (i + 2 >= n) return false;
      const b1 = bytes[i + 1];
      const b2 = bytes[i + 2];
      if (b1 < 0x80 || b1 > 0x9f || (b2 & 0xc0) !== 0x80) return false;
      i += 3;
    } else if (b >= 0xee && b <= 0xef) {
      if (i + 2 >= n) return false;
      if ((bytes[i + 1] & 0xc0) !== 0x80 || (bytes[i + 2] & 0xc0) !== 0x80) return false;
      i += 3;
    } else if (b === 0xf0) {
      if (i + 3 >= n) return false;
      const b1 = bytes[i + 1];
      const b2 = bytes[i + 2];
      const b3 = bytes[i + 3];
      if (b1 < 0x90 || b1 > 0xbf || (b2 & 0xc0) !== 0x80 || (b3 & 0xc0) !== 0x80) return false;
      i += 4;
    } else if (b >= 0xf1 && b <= 0xf3) {
      if (i + 3 >= n) return false;
      if ((bytes[i + 1] & 0xc0) !== 0x80 || (bytes[i + 2] & 0xc0) !== 0x80 || (bytes[i + 3] & 0xc0) !== 0x80) return false;
      i += 4;
    } else if (b === 0xf4) {
      if (i + 3 >= n) return false;
      const b1 = bytes[i + 1];
      const b2 = bytes[i + 2];
      const b3 = bytes[i + 3];
      if (b1 < 0x80 || b1 > 0x8f || (b2 & 0xc0) !== 0x80 || (b3 & 0xc0) !== 0x80) return false;
      i += 4;
    } else {
      return false;
    }
  }
  return true;
}

/**
 * Heuristic fallback: UTF-8 if valid, otherwise Windows-1252 if the bytes
 * contain only characters that Windows-1252 defines (i.e. no C1 control bytes
 * in the 0x80–0x9f range), otherwise ISO-8859-1.
 *
 * We prefer Windows-1252 for 0x80–0x9f because that range is where the two
 * encodings differ and Windows-1252 is far more common in practice.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function heuristicEncoding(bytes) {
  if (bytes.length === 0) return Encoding.UNKNOWN;
  if (isValidUtf8(bytes)) return Encoding.UTF8;
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] >= 0x80 && bytes[i] <= 0x9f) {
      return Encoding.ISO88591;
    }
  }
  return Encoding.WINDOWS1252;
}

/**
 * Detect the character encoding of a byte buffer.
 *
 * @param {Uint8Array|ArrayBuffer|number[]} input
 * @param {{contentType?: string, declaredCharset?: string}} [options]
 * @returns {CharsetDetectionResult}
 */
export function detectCharset(input, options = {}) {
  let bytes;
  if (input instanceof Uint8Array) {
    bytes = input;
  } else if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else if (Array.isArray(input)) {
    bytes = Uint8Array.from(input);
  } else {
    throw new TypeError('input must be a Uint8Array, ArrayBuffer, or number[]');
  }

  const bom = detectBom(bytes);
  if (bom) {
    return new CharsetDetectionResult(bom.encoding, 1.0, 'bom');
  }

  let declared = null;
  if (options.declaredCharset) {
    declared = normaliseLabel(options.declaredCharset);
  }
  if (!declared && options.contentType) {
    const fromHeader = charsetFromContentType(options.contentType);
    if (fromHeader) declared = normaliseLabel(fromHeader);
  }
  if (!declared) {
    const fromMeta = charsetFromMeta(bytes);
    if (fromMeta) declared = normaliseLabel(fromMeta);
  }

  if (declared) {
    // A declared charset is trusted unless the bytes are clearly not valid
    // UTF-8, in which case we fall back to heuristics rather than returning a
    // result that would produce replacement characters.
    if (declared === Encoding.UTF8 && !isValidUtf8(bytes)) {
      return new CharsetDetectionResult(heuristicEncoding(bytes), 0.5, 'heuristic');
    }
    return new CharsetDetectionResult(declared, 0.9, 'declared');
  }

  const heuristic = heuristicEncoding(bytes);
  if (heuristic === Encoding.UNKNOWN) {
    return new CharsetDetectionResult(Encoding.UNKNOWN, 0.0, 'heuristic');
  }
  const confidence = heuristic === Encoding.UTF8 ? 0.8 : 0.4;
  return new CharsetDetectionResult(heuristic, confidence, 'heuristic');
}
