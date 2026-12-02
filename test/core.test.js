import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectCharset, CharsetDetectionResult, Encoding } from '../src/index.js';

test('BOM takes precedence over declared charset', () => {
  const bytes = Uint8Array.from([0xef, 0xbb, 0xbf, 0x68, 0x69]);
  const result = detectCharset(bytes, { declaredCharset: 'windows-1252' });
  assert.equal(result.encoding, Encoding.UTF8);
  assert.equal(result.source, 'bom');
  assert.equal(result.confidence, 1.0);
});

test('UTF-16LE BOM is detected', () => {
  const bytes = Uint8Array.from([0xff, 0xfe, 0x68, 0x00]);
  const result = detectCharset(bytes);
  assert.equal(result.encoding, Encoding.UTF16LE);
  assert.equal(result.source, 'bom');
});

test('UTF-16BE BOM is detected', () => {
  const bytes = Uint8Array.from([0xfe, 0xff, 0x00, 0x68]);
  const result = detectCharset(bytes);
  assert.equal(result.encoding, Encoding.UTF16BE);
  assert.equal(result.source, 'bom');
});

test('declared charset from options is honoured', () => {
  const bytes = Uint8Array.from([0x68, 0x69]);
  const result = detectCharset(bytes, { declaredCharset: 'ISO-8859-1' });
  assert.equal(result.encoding, Encoding.ISO88591);
  assert.equal(result.source, 'declared');
  assert.equal(result.confidence, 0.9);
});

test('charset is extracted from Content-Type header', () => {
  const bytes = Uint8Array.from([0x68, 0x69]);
  const result = detectCharset(bytes, { contentType: 'text/html; charset=windows-1252' });
  assert.equal(result.encoding, Encoding.WINDOWS1252);
  assert.equal(result.source, 'declared');
});

test('charset is extracted from a meta tag', () => {
  const html = '<html><head><meta charset="utf-8"></head></html>';
  const bytes = Uint8Array.from(html, (c) => c.charCodeAt(0));
  const result = detectCharset(bytes);
  assert.equal(result.encoding, Encoding.UTF8);
  assert.equal(result.source, 'declared');
});

test('invalid UTF-8 with declared UTF-8 falls back to heuristic', () => {
  const bytes = Uint8Array.from([0xc3, 0x28]); // invalid continuation byte
  const result = detectCharset(bytes, { declaredCharset: 'utf-8' });
  assert.equal(result.source, 'heuristic');
  assert.notEqual(result.encoding, Encoding.UTF8);
});

test('valid UTF-8 without declaration is detected heuristically', () => {
  const bytes = Uint8Array.from([0x68, 0xc3, 0xa9, 0x6c, 0x6c, 0x6f]); // "héllo"
  const result = detectCharset(bytes);
  assert.equal(result.encoding, Encoding.UTF8);
  assert.equal(result.source, 'heuristic');
  assert.equal(result.confidence, 0.8);
});

test('non-UTF-8 bytes without C1 controls default to windows-1252', () => {
  const bytes = Uint8Array.from([0xe9, 0x74, 0x65]); // "été" in latin1
  const result = detectCharset(bytes);
  assert.equal(result.encoding, Encoding.WINDOWS1252);
  assert.equal(result.confidence, 0.4);
});

test('bytes with C1 control range fall back to iso-8859-1', () => {
  const bytes = Uint8Array.from([0x91, 0x92]); // smart quotes in windows-1252
  const result = detectCharset(bytes);
  assert.equal(result.encoding, Encoding.ISO88591);
});

test('empty input yields unknown', () => {
  const result = detectCharset(new Uint8Array(0));
  assert.equal(result.encoding, Encoding.UNKNOWN);
  assert.equal(result.confidence, 0.0);
});

test('ArrayBuffer input is accepted', () => {
  const buf = new ArrayBuffer(3);
  const view = new Uint8Array(buf);
  view.set([0x68, 0x69, 0x21]);
  const result = detectCharset(buf);
  assert.equal(result.encoding, Encoding.UTF8);
});

test('plain array input is accepted', () => {
  const result = detectCharset([0x68, 0x69]);
  assert.equal(result.encoding, Encoding.UTF8);
});

test('invalid input type throws TypeError', () => {
  assert.throws(() => detectCharset('not bytes'), TypeError);
});

test('result toString includes encoding and source', () => {
  const result = new CharsetDetectionResult(Encoding.UTF8, 0.8, 'heuristic');
  assert.match(result.toString(), /utf-8/);
  assert.match(result.toString(), /heuristic/);
});
