# AI Metadata Audit Kit — Lossless C2PA, EXIF, XMP & Prompt Stripper + Test Suite

A zero-dependency, MIT-licensed binary inspector, lossless metadata stripper CLI, and synthetic test fixture suite for verifying **C2PA Content Credentials**, **IPTC `DigitalSourceType`**, **EXIF/GPS**, **Adobe XMP**, and **PNG AI generation prompt** removal across **PNG**, **JPEG**, and **WebP** images—without re-encoding pixels.

This repository mirrors the exact client-side binary container engine (`Engine v1.0`) powering **[AI Metadata Wipe](https://aimetadatawipe.com/)**, so anyone can inspect the stripping rules, reproduce lossless pixel-hash verification locally, or audit third-party metadata cleaners.

## Quick Start

Requires Node.js 18+ (zero external npm packages):

```bash
# 1. Regenerate the 3 synthetic AI metadata test fixtures in ./samples/
node generate-fixtures.mjs

# 2. Run automated lossless binary & pixel-stream hash verification
node verify-lossless.mjs

# 3. Inspect any PNG, JPEG, or WebP file for C2PA / XMP / EXIF / AI prompts
node cli.mjs inspect samples/01-chatgpt-c2pa-prompt.png

# 4. Strip all metadata losslessly and verify 0 remaining markers
node cli.mjs strip samples/01-chatgpt-c2pa-prompt.png
```

## Included Synthetic Test Fixtures (`samples/`)

Every fixture in `samples/` is a valid, viewer-openable 128×128 image containing real container metadata structures:

| Fixture | Format | Injected Metadata Headers | Preserved Image Data |
| :--- | :--- | :--- | :--- |
| `01-chatgpt-c2pa-prompt.png` | PNG | `caBX` (C2PA/JUMBF OpenAI), `iTXt` (XMP + IPTC `trainedAlgorithmicMedia`), `tEXt` (`parameters` prompt/steps/seed), `eXIf` (GPS) | `IHDR`, `sRGB`, `IDAT` compressed pixel stream (bit-identical) |
| `02-photoshop-firefly-c2pa.jpg` | JPEG | `APP1` (EXIF/GPS + Adobe XMP `compositeWithTrainedAlgorithmicMedia`), `APP11` (C2PA/JUMBF), `APP13` (IPTC/Photoshop `8BIM`), `COM` | `APP0` (JFIF), `APP2` (ICC color profile), `SOS` entropy stream (bit-identical) |
| `03-midjourney-c2pa-xmp.webp` | WebP | `EXIF`, `XMP ` (`trainedAlgorithmicMedia`), `C2PA` RIFF chunks + `VP8X` extended header flags (`0x0C`) | `VP8L` lossless pixel bitstream (bit-identical) + spec-compliant cleared `VP8X` flags & RIFF size |

## Exact Lossless Container Rules (`src/stripper.mjs`)

- **PNG whitelist:** Preserves `IHDR`, `PLTE`, `IDAT`, `IEND`, `tRNS`, `gAMA`, `cHRM`, `sRGB`, `iCCP`, `bKGD`, `pHYs`, and APNG frames (`acTL`, `fcTL`, `fdAT`). Strips `tEXt`, `iTXt`, `zTXt`, `eXIf`, `tIME`, `caBX`, `c2pa`, and `jUMb`.
- **JPEG segment filter:** Preserves `SOI`, `APP0` (JFIF), `APP2` (ICC profile), quantization/Huffman tables, and the untouched `SOS` compressed image stream. Strips `APP1` (EXIF/XMP), `APP3`–`APP15` (`APP11` C2PA/JUMBF, `APP13` IPTC/Photoshop), and `COM`.
- **WebP RIFF filter:** Drops `EXIF`, `XMP `, `C2PA`, and `JUMB` chunks, clears the EXIF/XMP bits (`0x0C`) in `VP8X` while preserving ICC/alpha/animation chunks, and recalculates the RIFF container length.

> **Scope & Limitations:** Lossless header stripping completely removes file-level metadata (C2PA/JUMBF, EXIF, GPS, XMP, IPTC, PNG prompt text). It does **not** remove invisible pixel-domain watermarks (such as Google SynthID) or alter visual classifier signals. For portrait JPEGs relying on a non-1 EXIF Orientation flag inside `APP1`, use a re-encoding pass to bake upright orientation into pixels.

## Independent Third-Party Verification Commands

Cross-check cleaned outputs using standard forensic tools:

```bash
# Confirm zero EXIF, XMP, IPTC, or PNG text fields remain
exiftool -a -u -g1 samples/01-chatgpt-c2pa-prompt-clean.png

# Confirm no embedded C2PA Content Credentials manifest remains
c2patool samples/02-photoshop-firefly-c2pa-clean.jpg

# Confirm 0 differing decoded pixels (100% lossless)
compare -metric AE samples/01-chatgpt-c2pa-prompt.png samples/01-chatgpt-c2pa-prompt-clean.png null:
```

## Free 100% Browser-Local Web Tool (No CLI Required)

Need a drag-and-drop interface with instant before-and-after metadata diff, batch cleaning, and offline Airplane Mode support on desktop, iPhone Safari, and Android Chrome?

- **[AI Metadata Wipe — Free Browser-Local AI Metadata Remover](https://aimetadatawipe.com/)**
- **[Free Online C2PA Content Credentials Remover](https://aimetadatawipe.com/c2pa-remover)**
- **[Remove Photoshop Generative Fill & Firefly AI Metadata](https://aimetadatawipe.com/photoshop-generative-fill)**
- **[ChatGPT Image Metadata & C2PA Remover](https://aimetadatawipe.com/chatgpt)**
- **[Midjourney Metadata & Prompt Remover](https://aimetadatawipe.com/midjourney)**
- **[Remove "AI Info" Label on Instagram](https://aimetadatawipe.com/instagram)**

## License

MIT
