// Pictures in the browser: decoding whatever the person chose, and writing a JPEG.

/** Decodes picture bytes, upright as the camera meant them. Rejects when they are not a picture. */
export function picture(bytes: Uint8Array, type?: string): Promise<HTMLImageElement> {
  const address = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], type ? { type } : undefined));
  const image = new Image();
  return new Promise<HTMLImageElement>((resolve, reject) => {
    image.onload = () => (image.naturalWidth > 0 && image.naturalHeight > 0 ? resolve(image) : reject(new Error('imagem sem tamanho')));
    image.onerror = () => reject(new Error('não é uma imagem'));
    image.src = address;
  }).finally(() => URL.revokeObjectURL(address));
}

export function sheet(width: number, height: number): { canvas: HTMLCanvasElement; pen: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('este navegador não deixa desenhar');
  pen.imageSmoothingQuality = 'high';
  return { canvas, pen };
}

/**
 * Fills a square with the picture, cropping what does not fit. A tall picture is cropped
 * nearer its top, where a face usually is.
 */
export function cover(pen: CanvasRenderingContext2D, image: HTMLImageElement, left: number, top: number, side: number): void {
  const { naturalWidth: width, naturalHeight: height } = image;
  const crop = Math.min(width, height);
  const fromLeft = (width - crop) / 2;
  const fromTop = height > width ? (height - crop) * 0.3 : 0;
  pen.drawImage(image, fromLeft, fromTop, crop, crop, left, top, side, side);
}

export function jpeg(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('não foi possível gravar a imagem'));
        blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)), reject);
      },
      'image/jpeg',
      quality,
    );
  });
}
