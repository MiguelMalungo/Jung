// Symbolic image of the day as a picture, in the build that runs inside the browser (in
// place of server/media/art.ts). Without a portrait no picture is needed: the app draws
// the image live from the same numbers. With one, the portrait is set at the centre in a
// single gold tone, inside the inner orbit, exactly as the server does it.
import { MANDALA_PORTRAIT_RADIUS, MANDALA_SIZE, mandalaGroundSvg, mandalaSvg, type MandalaInput } from '../shared/art/mandala';
import { cover, jpeg, picture, sheet } from './canvas';

interface ArtInput extends Omit<MandalaInput, 'photo'> {
  photo?: Uint8Array | null;
}

const TINT = [214, 188, 132] as const;

// ---- one gold tone: the picture's lightness, the tint's colour (CIE L*a*b*, D65) ----

const WHITE = [0.95047, 1, 1.08883] as const;
const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toScreen = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const curve = (t: number): number => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29);
const uncurve = (t: number): number => (t > 6 / 29 ? t ** 3 : (108 / 841) * (t - 4 / 29));

function labOf([red, green, blue]: readonly [number, number, number]): [number, number, number] {
  const [r, g, b] = [toLinear(red / 255), toLinear(green / 255), toLinear(blue / 255)];
  const x = curve((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / WHITE[0]);
  const y = curve((0.2126729 * r + 0.7151522 * g + 0.072175 * b) / WHITE[1]);
  const z = curve((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / WHITE[2]);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function rgbOf(lightness: number, a: number, b: number): [number, number, number] {
  const fy = (lightness + 16) / 116;
  const x = WHITE[0] * uncurve(fy + a / 500);
  const y = WHITE[1] * uncurve(fy);
  const z = WHITE[2] * uncurve(fy - b / 200);
  const channel = (v: number): number => Math.round(255 * Math.min(1, Math.max(0, toScreen(v))));
  return [channel(3.2404542 * x - 1.5371385 * y - 0.4985314 * z), channel(-0.969266 * x + 1.8760108 * y + 0.041556 * z), channel(0.0556434 * x - 0.2040259 * y + 1.0572252 * z)];
}

/** For every grey from 0 to 255, the gold it becomes. */
function goldScale(): Uint8ClampedArray {
  const [, a, b] = labOf(TINT);
  const scale = new Uint8ClampedArray(256 * 3);
  for (let grey = 0; grey < 256; grey++) {
    // A little softer and darker first, so the portrait sits inside the drawing instead of on top of it.
    const softened = Math.min(255, Math.max(0, grey * 0.92 - 6));
    const [lightness] = labOf([softened, softened, softened]);
    scale.set(rgbOf(lightness, a, b), grey * 3);
  }
  return scale;
}

function drawing(svg: string): Promise<HTMLImageElement> {
  return picture(new TextEncoder().encode(svg), 'image/svg+xml');
}

/** Returns JPEG bytes, 1024 x 1024, or no bytes at all when there is no portrait to set in the image. */
export async function symbolicImage(input: ArtInput): Promise<Uint8Array> {
  if (!input.photo) return new Uint8Array(0);
  try {
    const side = MANDALA_PORTRAIT_RADIUS * 2;
    const corner = MANDALA_SIZE / 2 - MANDALA_PORTRAIT_RADIUS;

    const face = sheet(side, side);
    cover(face.pen, await picture(input.photo), 0, 0, side);
    const pixels = face.pen.getImageData(0, 0, side, side);
    const gold = goldScale();
    const { data } = pixels;
    for (let i = 0; i < data.length; i += 4) {
      const grey = Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) * 3;
      data[i] = gold[grey];
      data[i + 1] = gold[grey + 1];
      data[i + 2] = gold[grey + 2];
    }
    face.pen.putImageData(pixels, 0, 0);

    const whole = sheet(MANDALA_SIZE, MANDALA_SIZE);
    whole.pen.drawImage(await drawing(mandalaGroundSvg()), 0, 0, MANDALA_SIZE, MANDALA_SIZE);
    whole.pen.save();
    whole.pen.beginPath();
    whole.pen.arc(MANDALA_SIZE / 2, MANDALA_SIZE / 2, MANDALA_PORTRAIT_RADIUS, 0, Math.PI * 2);
    whole.pen.clip();
    whole.pen.drawImage(face.canvas, corner, corner);
    whole.pen.restore();
    const lines = mandalaSvg({ seed: input.seed, marks: input.marks, sky: input.sky, photo: true }, { background: 'none' });
    whole.pen.drawImage(await drawing(lines), 0, 0, MANDALA_SIZE, MANDALA_SIZE);
    return await jpeg(whole.canvas, 0.9);
  } catch (e) {
    console.warn('[arte] fotografia não utilizável:', (e as Error).message);
    return new Uint8Array(0);
  }
}
