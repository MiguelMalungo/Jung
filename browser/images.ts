// Pictures people upload, made uniform before they are kept, in the build that runs inside
// the browser (in place of server/media/images.ts): the same result, drawn on a canvas.
import { cover, jpeg, picture, sheet } from './canvas';

/** The person's photo: upright, square, 768 px, JPEG. Rejects when the bytes are not a picture. */
export async function portraitJpeg(bytes: Uint8Array): Promise<Uint8Array> {
  const image = await picture(bytes);
  const { canvas, pen } = sheet(768, 768);
  cover(pen, image, 0, 0, 768);
  return jpeg(canvas, 0.86);
}

/** A screenshot sent in the conversation: upright, at most 1568 px on its longer side, JPEG. */
export async function screenshotJpeg(bytes: Uint8Array): Promise<Uint8Array> {
  const image = await picture(bytes);
  const scale = Math.min(1, 1568 / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const { canvas, pen } = sheet(width, height);
  // JPEG has no transparency: what was see-through becomes white, as on a screen.
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, width, height);
  pen.drawImage(image, 0, 0, width, height);
  return jpeg(canvas, 0.82);
}
