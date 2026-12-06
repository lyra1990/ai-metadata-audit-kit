#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fmtBytes, inspectBuffer, stripLossless } from './src/stripper.mjs';

const [cmd, inputPath, outputPath] = process.argv.slice(2);

function usage() {
  console.log(`Usage:
  node cli.mjs inspect <image.(png|jpg|webp)>
  node cli.mjs strip   <input.(png|jpg|webp)> [output]
`);
}

if (!cmd || !inputPath || (cmd !== 'inspect' && cmd !== 'strip')) {
  usage();
  process.exit(1);
}

const u8 = new Uint8Array(fs.readFileSync(inputPath));
const before = inspectBuffer(u8);

if (cmd === 'inspect') {
  console.log(JSON.stringify({ file: inputPath, size: fmtBytes(u8.length), ...before }, null, 2));
  process.exit(0);
}

const clean = stripLossless(u8);
const after = inspectBuffer(clean);
const ext = path.extname(inputPath);
const target = outputPath || `${inputPath.slice(0, inputPath.length - ext.length)}-clean${ext}`;
fs.writeFileSync(target, clean);

console.log(JSON.stringify({
  input: inputPath,
  output: target,
  format: before.format,
  beforeBytes: u8.length,
  afterBytes: clean.length,
  bytesRemoved: u8.length - clean.length,
  beforeBlocks: before.blocks.length,
  beforeAiFlags: before.aiFlags,
  afterBlocks: after.blocks.length,
  afterAiFlags: after.aiFlags,
  verifiedClean: after.blocks.length === 0 && after.aiFlags.length === 0
}, null, 2));
