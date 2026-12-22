// Symbolic image of the day as a picture, drawn by the app itself: costs nothing and
// needs no outside service. The drawing is in shared/art/mandala.ts, where the app also
// reads it to draw the same image live. Here it becomes a JPEG, for earlier days and for
// the version with the person's photo: when they allowed it, their portrait sits at the
// centre in a single gold tone, inside the inner orbit.
import sharp from 'sharp';
import { MANDALA_PORTRAIT_RADIUS, MANDALA_SIZE, mandalaGroundSvg, mandalaSvg, type MandalaInput } from '../../shared/art/mandala';

interface ArtInput extends Omit<MandalaInput, 'photo'> {
  photo?: Uint8Array | null;
}

/** Returns JPEG bytes, 1024 x 1024. */
export async function symbolicImage(input: ArtInput): Promise<Uint8Array> {
  const drawing = { seed: input.seed, marks: input.marks, sky: input.sky };
  if (!input.photo) {
    return sharp(Buffer.from(mandalaSvg({ ...drawing, photo: false }, { background: 'square' })))
      .jpeg({ quality: 90 })
      .toBuffer();
  }
  const d = MANDALA_PORTRAIT_RADIUS * 2;
  const corner = MANDALA_SIZE / 2 - MANDALA_PORTRAIT_RADIUS;
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${d}" height="${d}"><circle cx="${d / 2}" cy="${d / 2}" r="${d / 2}" fill="#fff"/></svg>`);
  try {
    const portrait = await sharp(input.photo)
      .rotate()
      .resize(d, d, { fit: 'cover', position: 'attention' })
      .grayscale()
      .linear(0.92, -6)
      .tint({ r: 214, g: 188, b: 132 })
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer();
    return await sharp(Buffer.from(mandalaGroundSvg()))
      .composite([
        { input: portrait, left: corner, top: corner },
        { input: Buffer.from(mandalaSvg({ ...drawing, photo: true }, { background: 'none' })) },
      ])
      .jpeg({ quality: 90 })
      .toBuffer();
  } catch (e) {
    console.warn('[arte] fotografia não utilizável:', (e as Error).message);
    return symbolicImage({ ...input, photo: null });
  }
}
