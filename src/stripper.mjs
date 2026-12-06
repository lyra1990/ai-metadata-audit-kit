/**
 * AI Metadata Wipe — Binary Container Inspector & Lossless Metadata Stripper (Engine v1.0)
 * Zero dependencies. Runs identically in browsers and Node.js.
 * Supports PNG, JPEG, and WebP lossless metadata stripping without re-encoding image pixels.
 */

export const AI_PATTERNS = [
  { re: /c2pa|jumbf|jumb|contentcredentials/i, label: 'C2PA Content Credentials' },
  { re: /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia/i, label: 'IPTC AI DigitalSourceType' },
  { re: /chatgpt|dall[\-\s]?e|openai|gpt[\-\s]?image/i, label: 'OpenAI / ChatGPT Tag' },
  { re: /midjourney/i, label: 'Midjourney Metadata' },
  { re: /stable\s*diffusion|automatic1111|comfyui|invokeai|flux|safetensors/i, label: 'Stable Diffusion / ComfyUI Prompt' },
  { re: /firefly|adobe\s*photoshop|generative\s*fill/i, label: 'Adobe / Firefly XMP' },
  { re: /gemini|imagen|google\s*ai|made\s*with\s*google/i, label: 'Google / Gemini AI Tag' },
  { re: /ideogram|leonardo\.ai|recraft|runway|grok|kling|seedance/i, label: 'AI Generator Signature' },
  { re: /parameters|negative\s*prompt|steps:\s*\d|cfg\s*scale|sampler:/i, label: 'AI Generation Parameters' }
];

export function fmtBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1048576).toFixed(2)} MB`;
}

function decodeAsciiSafe(u8, maxLen = 6000) {
  const len = Math.min(u8.length, maxLen);
  const out = [];
  for (let i = 0; i < len; i++) {
    const b = u8[i];
    if ((b >= 32 && b <= 126) || b === 9 || b === 10 || b === 13) {
      out.push(String.fromCharCode(b));
    } else if (b === 0) {
      out.push(' ');
    }
  }
  return out.join('').replace(/\s+/g, ' ').trim();
}

function detectAiFlags(text) {
  const flags = [];
  for (const pat of AI_PATTERNS) {
    if (pat.re.test(text)) flags.push(pat.label);
  }
  return flags;
}

function uniq(arr) {
  return [...new Set(arr)];
}

function readU32BE(u8, off) {
  return ((u8[off] << 24) | (u8[off + 1] << 16) | (u8[off + 2] << 8) | u8[off + 3]) >>> 0;
}

function readU32LE(u8, off) {
  return (u8[off] | (u8[off + 1] << 8) | (u8[off + 2] << 16) | (u8[off + 3] << 24)) >>> 0;
}

function concatUint8Arrays(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

export function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xEDB88320 & (-(c & 1)));
    }
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

export function makePngChunk(typeStr, dataU8) {
  const len = dataU8.length;
  const chunk = new Uint8Array(12 + len);
  chunk[0] = (len >>> 24) & 255;
  chunk[1] = (len >>> 16) & 255;
  chunk[2] = (len >>> 8) & 255;
  chunk[3] = len & 255;
  for (let i = 0; i < 4; i++) chunk[4 + i] = typeStr.charCodeAt(i);
  chunk.set(dataU8, 8);
  const crc = crc32(chunk.subarray(4, 8 + len));
  chunk[8 + len] = (crc >>> 24) & 255;
  chunk[9 + len] = (crc >>> 16) & 255;
  chunk[10 + len] = (crc >>> 8) & 255;
  chunk[11 + len] = crc & 255;
  return chunk;
}

export function parsePng(u8) {
  const blocks = [];
  const aiFlags = [];
  const details = [];
  let offset = 8;
  const metaTypes = { tEXt: 1, iTXt: 1, zTXt: 1, eXIf: 1, tIME: 1, caBX: 1, c2pa: 1, jUMb: 1 };
  while (offset + 12 <= u8.length) {
    const len = readU32BE(u8, offset);
    const type = String.fromCharCode(u8[offset + 4], u8[offset + 5], u8[offset + 6], u8[offset + 7]);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > u8.length) break;
    if (metaTypes[type]) {
      const txt = decodeAsciiSafe(u8.subarray(dataStart, dataEnd), 8000);
      aiFlags.push(...detectAiFlags(`${type} ${txt}`));
      blocks.push(`PNG ${type} (${fmtBytes(len)})`);
      details.push(`${type}: ${txt.slice(0, 140) || `[binary ${fmtBytes(len)}]`}`);
    }
    offset = dataEnd + 4;
    if (type === 'IEND') break;
  }
  return { format: 'PNG', blocks, aiFlags: uniq(aiFlags), details };
}

export function parseJpeg(u8) {
  const blocks = [];
  const aiFlags = [];
  const details = [];
  let offset = 2;
  while (offset + 4 <= u8.length) {
    if (u8[offset] !== 0xFF) break;
    while (offset < u8.length && u8[offset] === 0xFF) offset++;
    if (offset >= u8.length) break;
    const marker = u8[offset++];
    if (marker === 0xD9 || marker === 0xDA) break;
    if (marker >= 0xD0 && marker <= 0xD7) continue;
    if (offset + 2 > u8.length) break;
    const segLen = (u8[offset] << 8) | u8[offset + 1];
    if (segLen < 2 || offset + segLen > u8.length) break;
    const payload = u8.subarray(offset + 2, offset + segLen);
    const isMeta = (marker >= 0xE1 && marker <= 0xEF && marker !== 0xE2) || marker === 0xFE;
    if (isMeta) {
      let name = marker === 0xFE ? 'COM' : `APP${marker - 0xE0}`;
      const txt = decodeAsciiSafe(payload, 10000);
      if (marker === 0xE1 && /^Exif/i.test(txt)) name = 'EXIF (APP1)';
      else if (marker === 0xE1 && /adobe\.com\/xap|xmp/i.test(txt)) name = 'XMP (APP1)';
      else if (marker === 0xEB && /jumb|c2pa/i.test(txt)) name = 'C2PA / JUMBF (APP11)';
      else if (marker === 0xED) name = 'IPTC / Photoshop (APP13)';
      aiFlags.push(...detectAiFlags(`${name} ${txt}`));
      blocks.push(`${name} (${fmtBytes(segLen)})`);
      details.push(`${name}: ${txt.slice(0, 140) || `[binary ${fmtBytes(segLen)}]`}`);
    }
    offset += segLen;
  }
  return { format: 'JPEG', blocks, aiFlags: uniq(aiFlags), details };
}

export function parseWebp(u8) {
  const blocks = [];
  const aiFlags = [];
  const details = [];
  let offset = 12;
  while (offset + 8 <= u8.length) {
    const fourcc = String.fromCharCode(u8[offset], u8[offset + 1], u8[offset + 2], u8[offset + 3]);
    const len = readU32LE(u8, offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd > u8.length) break;
    if (fourcc === 'EXIF' || fourcc === 'XMP ' || fourcc === 'C2PA' || fourcc === 'JUMB') {
      const txt = decodeAsciiSafe(u8.subarray(dataStart, dataEnd), 10000);
      aiFlags.push(...detectAiFlags(`${fourcc} ${txt}`));
      blocks.push(`WebP ${fourcc.trim()} (${fmtBytes(len)})`);
      details.push(`${fourcc.trim()}: ${txt.slice(0, 140) || `[binary ${fmtBytes(len)}]`}`);
    }
    offset = dataEnd + (len % 2);
  }
  return { format: 'WebP', blocks, aiFlags: uniq(aiFlags), details };
}

export function inspectBuffer(u8) {
  if (u8.length >= 8 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4E && u8[3] === 0x47) {
    return parsePng(u8);
  }
  if (u8.length >= 3 && u8[0] === 0xFF && u8[1] === 0xD8) {
    return parseJpeg(u8);
  }
  if (
    u8.length >= 12 &&
    u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 &&
    u8[8] === 0x57 && u8[9] === 0x45 && u8[10] === 0x42 && u8[11] === 0x50
  ) {
    return parseWebp(u8);
  }
  return { format: 'Unknown', blocks: [], aiFlags: [], details: ['Unsupported binary header.'] };
}

export function stripPngLossless(u8) {
  const keep = {
    IHDR: 1, PLTE: 1, IDAT: 1, IEND: 1,
    tRNS: 1, gAMA: 1, cHRM: 1, sRGB: 1, iCCP: 1, bKGD: 1, pHYs: 1,
    acTL: 1, fcTL: 1, fdAT: 1
  };
  const parts = [u8.subarray(0, 8)];
  let offset = 8;
  while (offset + 12 <= u8.length) {
    const len = readU32BE(u8, offset);
    const type = String.fromCharCode(u8[offset + 4], u8[offset + 5], u8[offset + 6], u8[offset + 7]);
    const total = 12 + len;
    if (offset + total > u8.length) break;
    if (keep[type]) parts.push(u8.subarray(offset, offset + total));
    offset += total;
    if (type === 'IEND') break;
  }
  return concatUint8Arrays(parts);
}

export function stripJpegLossless(u8) {
  const parts = [u8.subarray(0, 2)];
  let offset = 2;
  while (offset + 2 <= u8.length) {
    const start = offset;
    if (u8[offset] !== 0xFF) {
      parts.push(u8.subarray(offset));
      break;
    }
    while (offset < u8.length && u8[offset] === 0xFF) offset++;
    if (offset >= u8.length) break;
    const marker = u8[offset++];
    if (marker === 0xDA) {
      parts.push(u8.subarray(start));
      break;
    }
    if (marker === 0xD9) {
      parts.push(u8.subarray(start, offset));
      break;
    }
    if (marker >= 0xD0 && marker <= 0xD7) {
      parts.push(u8.subarray(start, offset));
      continue;
    }
    if (offset + 2 > u8.length) break;
    const segLen = (u8[offset] << 8) | u8[offset + 1];
    const segEnd = offset + segLen;
    if (segEnd > u8.length) break;
    const isMeta = (marker >= 0xE1 && marker <= 0xEF && marker !== 0xE2) || marker === 0xFE;
    if (!isMeta) parts.push(u8.subarray(start, segEnd));
    offset = segEnd;
  }
  return concatUint8Arrays(parts);
}

export function stripWebpLossless(u8) {
  const bodyChunks = [];
  let offset = 12;
  let stripped = false;
  while (offset + 8 <= u8.length) {
    const fourcc = String.fromCharCode(u8[offset], u8[offset + 1], u8[offset + 2], u8[offset + 3]);
    const len = readU32LE(u8, offset + 4);
    const total = 8 + len + (len % 2);
    if (offset + total > u8.length) break;
    if (fourcc === 'EXIF' || fourcc === 'XMP ' || fourcc === 'C2PA' || fourcc === 'JUMB') {
      stripped = true;
    } else {
      const chunkCopy = new Uint8Array(u8.subarray(offset, offset + total));
      if (fourcc === 'VP8X' && chunkCopy.length >= 12) {
        chunkCopy[8] = chunkCopy[8] & (~0x0C);
      }
      bodyChunks.push(chunkCopy);
    }
    offset += total;
  }
  if (!stripped) return new Uint8Array(u8);
  let bodySize = 4;
  for (const c of bodyChunks) bodySize += c.length;
  const header = new Uint8Array(12);
  header.set([
    0x52, 0x49, 0x46, 0x46,
    bodySize & 255, (bodySize >> 8) & 255, (bodySize >> 16) & 255, (bodySize >> 24) & 255,
    0x57, 0x45, 0x42, 0x50
  ]);
  return concatUint8Arrays([header, ...bodyChunks]);
}

export function stripLossless(u8) {
  const info = inspectBuffer(u8);
  if (info.format === 'PNG') return stripPngLossless(u8);
  if (info.format === 'JPEG') return stripJpegLossless(u8);
  if (info.format === 'WebP') return stripWebpLossless(u8);
  throw new Error(`Unsupported format: ${info.format}. Supported formats: PNG, JPEG, WebP.`);
}
