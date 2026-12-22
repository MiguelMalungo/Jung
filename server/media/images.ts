// Pictures people upload, made uniform before they are kept. Here that is done with sharp;
// the build that runs in a browser (see browser/) does the same work on a canvas.
import sharp from 'sharp';

/** The person's photo: upright, square, 768 px, JPEG. Rejects when the bytes are not a picture. */
export function portraitJpeg(bytes: Uint8Array): Promise<Uint8Array> {
  return sharp(bytes).rotate().resize(768, 768, { fit: 'cover', position: 'attention' }).jpeg({ quality: 86 }).toBuffer();
}

/** A screenshot sent in the conversation: upright, at most 1568 px on its longer side, JPEG. */
export function screenshotJpeg(bytes: Uint8Array): Promise<Uint8Array> {
  return sharp(bytes).rotate().resize(1568, 1568, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
}
