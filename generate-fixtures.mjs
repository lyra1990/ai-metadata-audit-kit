#!/usr/bin/env node
/**
 * Zero-dependency synthetic AI metadata test fixture generator.
 * Produces 3 valid, viewer-openable 128x128 PNG, JPEG, and WebP images
 * injected with C2PA/JUMBF manifests, IPTC DigitalSourceType, XMP, EXIF/GPS,
 * AI prompt chunks, and ICC/sRGB color profiles.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { makePngChunk } from './src/stripper.mjs';

const SAMPLES_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'samples');
fs.mkdirSync(SAMPLES_DIR, { recursive: true });

// Minimal valid 128x128 baseline JPEG (SOI + APP0 + DQT/SOF0/DHT/SOS + EOI)
const BASE_JPG_B64 =
  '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';

// Minimal valid 128x128 lossless WebP VP8L payload
const BASE_WEBP_VP8L_B64 = 'L3/AHwC5MkT0P3YR0f8AokZSM9jCv717Aa1AIIUt8lAG0TAESVJ3Q18gAoHEHhQI7wAG+WP68v13x/ffHd9/d5xgdwA=';

function buildPngFixture() {
  const w = 128, h = 128;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc((1 + w * 3) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (1 + w * 3);
    raw[row] = 0;
    for (let x = 0; x < w; x++) {
      raw[row + 1 + x * 3] = Math.round(30 + (x / w) * 80);
      raw[row + 2 + x * 3] = Math.round(58 + (y / h) * 120);
      raw[row + 3 + x * 3] = 148;
    }
  }
  const sig = Uint8Array.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  const srgb = makePngChunk('sRGB', Uint8Array.from([0]));
  const cabx = makePngChunk('caBX', Buffer.from('jumb\x00\x00\x00\x10c2pa.claim ContentCredentials OpenAI ChatGPT GPT-4o Truepic synthetic-test-manifest'));
  const itxt = makePngChunk('iTXt', Buffer.from('XML:com.adobe.xmp\x00\x00\x00\x00\x00<x:xmpmeta><rdf:Description iptcExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia" xmp:CreatorTool="ChatGPT GPT-4o Image Generation"/></x:xmpmeta>'));
  const text = makePngChunk('tEXt', Buffer.from('parameters\x00studio product photo, soft daylight, 85mm lens, Steps: 28, CFG scale: 6.5, Seed: 41892201'));
  const exif = makePngChunk('eXIf', buildValidExifPayload('ChatGPT GPT-4o Image Generation').subarray(6));
  return Buffer.concat([
    sig,
    makePngChunk('IHDR', ihdr),
    srgb,
    cabx,
    itxt,
    text,
    exif,
    makePngChunk('IDAT', zlib.deflateSync(raw)),
    makePngChunk('IEND', Buffer.alloc(0))
  ]);
}

function jpegSegment(markerByte, payload) {
  const len = payload.length + 2;
  return Buffer.concat([Buffer.from([0xFF, markerByte, (len >> 8) & 255, len & 255]), payload]);
}

function buildValidExifPayload(softwareStr) {
  const strBuf = Buffer.from(softwareStr + '\x00', 'ascii');
  // Big-endian TIFF header (8) + IFD0 count (2) + 1 entry (12) + next IFD (4) = 26 (0x1A)
  const tiff = Buffer.alloc(26 + strBuf.length);
  tiff.write('MM', 0, 2, 'ascii');
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(1, 8);
  tiff.writeUInt16BE(0x0131, 10); // Software tag
  tiff.writeUInt16BE(2, 12);      // ASCII
  tiff.writeUInt32BE(strBuf.length, 14);
  tiff.writeUInt32BE(26, 18);     // Offset to value
  tiff.writeUInt32BE(0, 22);      // End of IFD chain
  strBuf.copy(tiff, 26);
  return Buffer.concat([Buffer.from('Exif\x00\x00', 'ascii'), tiff]);
}

function buildJpegFixture() {
  const base = Buffer.from(BASE_JPG_B64, 'base64');
  // Insert metadata right after SOI (first 2 bytes) + APP0 JFIF segment (18 bytes -> offset 20)
  const app0End = 2 + 2 + ((base[4] << 8) | base[5]);
  const head = base.subarray(0, app0End);
  const tail = base.subarray(app0End);
  const app1Exif = jpegSegment(0xE1, buildValidExifPayload('Adobe Photoshop Generative Fill Firefly'));
  const app1Xmp = jpegSegment(0xE1, Buffer.from('http://ns.adobe.com/xap/1.0/\x00<x:xmpmeta><rdf:Description iptcExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia" xmp:CreatorTool="Adobe Photoshop 2026"/></x:xmpmeta>'));
  const app2Icc = jpegSegment(0xE2, Buffer.from('ICC_PROFILE\x00\x01\x01Synthetic-sRGB-IEC61966-2.1'));
  const app11C2pa = jpegSegment(0xEB, Buffer.from('JP\x00\x01\x00\x00\x00\x01jumb c2pa ContentCredentials Adobe Firefly Generative Fill'));
  const app13Iptc = jpegSegment(0xED, Buffer.from('Photoshop 3.0\x008BIM\x04\x04Composite AI retouch'));
  const com = jpegSegment(0xFE, Buffer.from('Edited with Adobe Photoshop Generative Fill'));
  return Buffer.concat([head, app1Exif, app1Xmp, app2Icc, app11C2pa, app13Iptc, com, tail]);
}

function riffChunk(fourcc, data) {
  const pad = data.length % 2 ? Buffer.from([0]) : Buffer.alloc(0);
  const hdr = Buffer.alloc(8);
  hdr.write(fourcc, 0, 4, 'ascii');
  hdr.writeUInt32LE(data.length, 4);
  return Buffer.concat([hdr, data, pad]);
}

function buildWebpFixture() {
  const vp8x = Buffer.alloc(10);
  // Set EXIF (0x08) + XMP (0x04) bits; canvas size = 128x128 -> encoded as (w-1), (h-1) in 24-bit LE
  vp8x[0] = 0x08 | 0x04;
  vp8x[4] = 127; vp8x[5] = 0; vp8x[6] = 0;
  vp8x[7] = 127; vp8x[8] = 0; vp8x[9] = 0;

  const vp8l = riffChunk('VP8L', Buffer.from(BASE_WEBP_VP8L_B64, 'base64'));
  const exif = riffChunk('EXIF', buildValidExifPayload('Midjourney v7 Image Generator').subarray(6));
  const xmp = riffChunk('XMP ', Buffer.from('<x:xmpmeta><rdf:Description iptcExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia" dc:creator="Midjourney"/></x:xmpmeta>'));
  const c2pa = riffChunk('C2PA', Buffer.from('jumb c2pa ContentCredentials Midjourney SyntheticManifest'));

  const body = Buffer.concat([riffChunk('VP8X', vp8x), vp8l, exif, xmp, c2pa]);
  const hdr = Buffer.alloc(12);
  hdr.write('RIFF', 0, 4, 'ascii');
  hdr.writeUInt32LE(4 + body.length, 4);
  hdr.write('WEBP', 8, 4, 'ascii');
  return Buffer.concat([hdr, body]);
}

const outputs = [
  ['01-chatgpt-c2pa-prompt.png', buildPngFixture()],
  ['02-photoshop-firefly-c2pa.jpg', buildJpegFixture()],
  ['03-midjourney-c2pa-xmp.webp', buildWebpFixture()]
];

for (const [name, buf] of outputs) {
  const full = path.join(SAMPLES_DIR, name);
  fs.writeFileSync(full, buf);
  console.log(`Generated ${path.relative(process.cwd(), full)} (${buf.length} bytes)`);
}
