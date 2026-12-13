const MAX_SIDE = 1600;
const MAX_ORIGINAL_BYTES = 6 * 1024 * 1024;

const toBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/**
 * Prepares a camera photo for upload: shrinks it so a phone photo does not take minutes on mobile data. The server
 * hashes exactly the bytes it receives, so that hash is what goes into the sealed record.
 */
export async function preparePhoto(file: File): Promise<{ base64: string; previewUrl: string }> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (blob) return { base64: await toBase64(blob), previewUrl: URL.createObjectURL(blob) };
  } catch {
    /* fall back to the original below */
  }
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > MAX_ORIGINAL_BYTES) {
    throw new Error('Use a JPEG, PNG or WebP photo under 6 MB.');
  }
  return { base64: await toBase64(file), previewUrl: URL.createObjectURL(file) };
}
