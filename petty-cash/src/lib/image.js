// Phones send large HEIC/JPEG photos. The server only needs an ordinary JPEG, so shrink in the browser
// (long edge 2000 px). PDFs and anything the browser cannot decode are sent as they are.
import { fitSize } from './pcrf.js';
export async function normaliseImage(file) {
  if (!/^image\//.test(file.type) && !/\.(jpe?g|png|heic|webp)$/i.test(file.name)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const { width, height } = fitSize(bmp.width, bmp.height);
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    canvas.getContext('2d').drawImage(bmp, 0, 0, width, height);
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { return file; }
}
