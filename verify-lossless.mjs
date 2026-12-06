#!/usr/bin/env node
/**
 * Automated lossless binary verification suite for AI Metadata Wipe Engine v1.0.
 * Verifies:
 *  1) All injected C2PA/JUMBF, IPTC DigitalSourceType, XMP, EXIF, and prompt chunks are detected before cleaning.
 *  2) After lossless stripping, 0 metadata blocks and 0 AI flags remain.
 *  3) Compressed image streams (PNG IDAT+IHDR+sRGB, JPEG SOS scan stream, WebP VP8L) are 100% bit-identical.
 *  4) Color profiles (PNG sRGB, JPEG APP2 ICC) and WebP VP8X flags are preserved / updated per spec.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { inspectBuffer, stripLossless } from './src/stripper.mjs';

const SAMPLES_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'samples');

function sha256Short(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
}

function pngImageHash(u8) {
  const chunks = [];
  let off = 8;
  while (off + 12 <= u8.length) {
    const len = ((u8[off] << 24) | (u8[off + 1] << 16) | (u8[off + 2] << 8) | u8[off + 3]) >>> 0;
    const type = String.fromCharCode(u8[off + 4], u8[off + 5], u8[off + 6], u8[off + 7]);
    if (type === 'IHDR' || type === 'sRGB' || type === 'iCCP' || type === 'IDAT') {
      chunks.push(u8.subarray(off, off + 12 + len));
    }
    off += 12 + len;
    if (type === 'IEND') break;
  }
  return sha256Short(Buffer.concat(chunks));
}

function jpegSosHash(u8) {
  let off = 2;
  while (off + 4 <= u8.length) {
    if (u8[off] !== 0xFF) break;
    while (off < u8.length && u8[off] === 0xFF) off++;
    const marker = u8[off++];
    if (marker === 0xDA) return sha256Short(u8.subarray(off - 2));
    if (marker === 0xD9) break;
    if (marker >= 0xD0 && marker <= 0xD7) continue;
    const len = (u8[off] << 8) | u8[off + 1];
    off += len;
  }
  throw new Error('JPEG SOS marker not found');
}

function jpegHasApp2Icc(u8) {
  let off = 2;
  while (off + 4 <= u8.length) {
    if (u8[off] !== 0xFF) break;
    while (off < u8.length && u8[off] === 0xFF) off++;
    const marker = u8[off++];
    if (marker === 0xDA || marker === 0xD9) break;
    if (marker >= 0xD0 && marker <= 0xD7) continue;
    const len = (u8[off] << 8) | u8[off + 1];
    if (marker === 0xE2) return true;
    off += len;
  }
  return false;
}

function webpVp8lHash(u8) {
  let off = 12;
  while (off + 8 <= u8.length) {
    const fourcc = String.fromCharCode(u8[off], u8[off + 1], u8[off + 2], u8[off + 3]);
    const len = (u8[off + 4] | (u8[off + 5] << 8) | (u8[off + 6] << 16) | (u8[off + 7] << 24)) >>> 0;
    if (fourcc === 'VP8L' || fourcc === 'VP8 ') return sha256Short(u8.subarray(off, off + 8 + len));
    off += 8 + len + (len % 2);
  }
  throw new Error('WebP bitstream chunk not found');
}

const fixtures = [
  '01-chatgpt-c2pa-prompt.png',
  '02-photoshop-firefly-c2pa.jpg',
  '03-midjourney-c2pa-xmp.webp'
];

let failed = false;
console.log('| Fixture | Format | Before Blocks / AI Flags | Bytes Stripped | After Blocks / AI Flags | Pixel Stream Hash Match | Time |');
console.log('| :--- | :--- | :--- | :--- | :--- | :--- | :--- |');

for (const name of fixtures) {
  const full = path.join(SAMPLES_DIR, name);
  const orig = new Uint8Array(fs.readFileSync(full));
  const t0 = performance.now();
  const before = inspectBuffer(orig);
  const clean = stripLossless(orig);
  const after = inspectBuffer(clean);
  const ms = (performance.now() - t0).toFixed(2);

  let hashBefore = '';
  let hashAfter = '';
  let extraOk = true;

  if (before.format === 'PNG') {
    hashBefore = pngImageHash(orig);
    hashAfter = pngImageHash(clean);
  } else if (before.format === 'JPEG') {
    hashBefore = jpegSosHash(orig);
    hashAfter = jpegSosHash(clean);
    extraOk = jpegHasApp2Icc(clean);
  } else if (before.format === 'WebP') {
    hashBefore = webpVp8lHash(orig);
    hashAfter = webpVp8lHash(clean);
    extraOk = (clean[20] & 0x0C) === 0; // VP8X EXIF & XMP flags cleared
  }

  const ok =
    before.blocks.length > 0 &&
    before.aiFlags.length > 0 &&
    after.blocks.length === 0 &&
    after.aiFlags.length === 0 &&
    hashBefore === hashAfter &&
    extraOk;

  if (!ok) failed = true;
  console.log(
    `| \`${name}\` | ${before.format} | ${before.blocks.length} / ${before.aiFlags.length} | -${orig.length - clean.length} B | ${after.blocks.length} / ${after.aiFlags.length} | ${hashBefore === hashAfter ? `PASS (\`${hashAfter}\`)` : 'FAIL'} | ${ms} ms |`
  );
}

if (failed) {
  console.error('\nVerification FAILED.');
  process.exit(1);
}
console.log('\nAll lossless binary verification checks PASSED.');
