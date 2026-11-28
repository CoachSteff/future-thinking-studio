import qrcode from 'qrcode-generator';

/**
 * The cells of a QR code for `text`, or null when the text is too long for any QR version at this level.
 * Level L holds the most data; M survives more damage and suits short links shown on a projector.
 */
export function qrMatrix(text: string, level: 'L' | 'M' = 'M'): boolean[][] | null {
  try {
    const qr = qrcode(0, level);
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
  } catch {
    return null;
  }
}
