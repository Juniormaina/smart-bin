import type { Hex } from '../../types';
import { keccakBytes } from './hash';

/** Hash of the original photo bytes, plus a small preview that stays on this device. */
export async function processPhoto(file: File): Promise<{ hash: Hex; thumb?: string }> {
  const hash = keccakBytes(new Uint8Array(await file.arrayBuffer()));
  let thumb: string | undefined;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 160 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    thumb = canvas.toDataURL('image/jpeg', 0.6);
  } catch { /* preview is optional */ }
  return { hash, thumb };
}
