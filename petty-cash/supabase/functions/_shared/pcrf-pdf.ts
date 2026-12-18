// Builds the Petty Cash Request Form (PCRF) as a PDF, and the "payment pack": PCRF + PCV + every receipt in one file.
// The same code makes the preview, the signed form and the pack, so there is one layout to maintain.
import { LOGO_B64, LOGO_ASPECT } from './logo.ts';
import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage } from 'https://esm.sh/pdf-lib@1.17.1';

type Req = Record<string, any>;
const W = 595.28, H = 841.89, M = 40;
const INK = rgb(0.1, 0.1, 0.1), GREY = rgb(0.45, 0.45, 0.45), LINE = rgb(0.55, 0.55, 0.55), HEAD = rgb(0.9, 0.93, 0.92);
// Standard PDF fonts only cover Latin-1; anything else would throw, so swap it for '?'.
const clean = (s: unknown) => String(s ?? '').replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
const rm = (n: number) => Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDay = (iso: string) => { if (!iso) return ''; const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}-${MON[Number(m) - 1]}-${y}`; };
// "18-Dec-2026 14:05" in Malaysia time (UTC+08:00), independent of the server's clock zone.
export const fmtStamp = (iso: string) => {
  const t = new Date(new Date(iso).getTime() + 8 * 3600e3);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(t.getUTCDate())}-${MON[t.getUTCMonth()]}-${t.getUTCFullYear()} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`;
};
const pngBytes = (dataUrl: string) => Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0));

function fit(font: PDFFont, text: string, size: number, maxW: number) {
  let t = clean(text);
  while (t.length > 1 && font.widthOfTextAtSize(t, size) > maxW) t = t.slice(0, -1);
  return t === clean(text) ? t : t.slice(0, -1) + '.';
}

export async function buildPcrf(request: Req, lines: Req[], sigs: Req[], opts: { preview?: boolean } = {}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([W, H]);
  const reg = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const txt = (t: unknown, x: number, y: number, o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; maxW?: number; right?: boolean } = {}) => {
    const size = o.size ?? 9, font = o.font ?? reg;
    const s = o.maxW ? fit(font, String(t ?? ''), size, o.maxW) : clean(t);
    const w = font.widthOfTextAtSize(s, size);
    page.drawText(s, { x: o.right ? x - w : x, y, size, font, color: o.color ?? INK });
  };
  const box = (x: number, y: number, w: number, h: number, fill?: ReturnType<typeof rgb>) =>
    page.drawRectangle({ x, y, width: w, height: h, borderColor: LINE, borderWidth: 0.7, color: fill });

  // header: logo icon, then company name and address
  const logoW = 40, logoH = logoW * LOGO_ASPECT;
  const logo = await pdf.embedPng(Uint8Array.from(atob(LOGO_B64), (c) => c.charCodeAt(0)));
  page.drawImage(logo, { x: M, y: H - 36 - logoH, width: logoW, height: logoH });
  const hx = M + logoW + 10;
  txt('PR1MA FACILITIES MANAGEMENT SDN BHD', hx, H - 50, { font: bold, size: 11 });
  ['Level 3, Block F, No. 2, Jalan PJU 1A/7A, Oasis Square,', 'Oasis Damansara, 47301 Petaling Jaya, Selangor'].forEach((l, i) => txt(l, hx, H - 63 - i * 10, { size: 8, color: GREY }));
  txt('PETTY CASH REQUEST FORM', W - M, H - 50, { font: bold, size: 14, right: true });
  txt(request.pcrf_no, W - M, H - 66, { size: 10, right: true, color: GREY });
  if (opts.preview) txt('PREVIEW - not sent yet', W - M, H - 80, { size: 9, right: true, font: bold, color: rgb(0.75, 0.15, 0.1) });
  page.drawLine({ start: { x: M, y: H - 100 }, end: { x: W - M, y: H - 100 }, thickness: 1, color: INK });

  // who / when
  let y = H - 120;
  const field = (label: string, value: string) => { txt(label, M, y, { font: bold }); txt(':', M + 85, y); txt(value, M + 95, y, { maxW: 380 }); y -= 16; };
  field('Date Request', fmtDay(request.request_date));
  field('Requestor', request.requestor_name);
  field('Department', request.requestor_department);

  // receipts table (room for 7 rows, as on the printed form)
  y -= 8;
  const cols = [{ t: 'No.', w: 30 }, { t: 'Date of receipt', w: 85 }, { t: 'Receipt No', w: 95 }, { t: 'Purpose', w: 215 }, { t: 'Amount (RM)', w: 90.28 }];
  const rowH = 24;
  let x = M;
  cols.forEach((c) => { box(x, y - rowH, c.w, rowH, HEAD); txt(c.t, x + 5, y - 15, { font: bold, size: 8.5 }); x += c.w; });
  y -= rowH;
  for (let i = 0; i < 7; i++) {
    const l = lines[i]; x = M;
    cols.forEach((c, k) => {
      box(x, y - rowH, c.w, rowH);
      if (l) {
        if (k === 0) txt(String(i + 1), x + 5, y - 15);
        if (k === 1) txt(fmtDay(l.receipt_date), x + 5, y - 15, { maxW: c.w - 8 });
        if (k === 2) txt(l.receipt_no, x + 5, y - 15, { maxW: c.w - 8 });
        if (k === 3) txt(l.purpose, x + 5, y - 15, { maxW: c.w - 8 });
        if (k === 4) txt(rm(l.amount), x + c.w - 6, y - 15, { right: true });
      } else if (k === 0) txt(String(i + 1), x + 5, y - 15, { color: GREY });
      x += c.w;
    });
    y -= rowH;
  }
  const totalW = cols.slice(0, 4).reduce((s, c) => s + c.w, 0);
  box(M, y - rowH, totalW, rowH, HEAD); txt('TOTAL (RM)', M + totalW - 6, y - 15, { font: bold, right: true });
  box(M + totalW, y - rowH, cols[4].w, rowH, HEAD); txt(rm(request.total), W - M - 6, y - 15, { font: bold, right: true });
  y -= rowH + 22;

  // signatures
  const bw = (W - 2 * M) / 2, bh = 128;
  const sigBox = (x0: number, title: string, role: 'requestor' | 'approver', fallback: string) => {
    box(x0, y - bh, bw, bh); box(x0, y - 20, bw, 20, HEAD);
    txt(title, x0 + 6, y - 14, { font: bold, size: 9 });
    const s = sigs.find((v) => v.role === role);
    if (!s) { txt(fallback, x0 + 6, y - 60, { color: GREY, size: 10 }); return s; }
    return s;
  };
  const drawSig = async (x0: number, s: Req | undefined) => {
    if (!s) return;
    try {
      const img = await pdf.embedPng(pngBytes(s.signature_png));
      const k = Math.min(150 / img.width, 48 / img.height, 1);
      page.drawImage(img, { x: x0 + 8, y: y - 24 - img.height * k - 2, width: img.width * k, height: img.height * k });
    } catch { txt('(signature image unreadable)', x0 + 8, y - 50, { color: GREY, size: 8 }); }
    txt(`${s.signer_name}  ${fmtStamp(s.signed_at)}(UTC+08:00)`, x0 + 6, y - 82, { size: 7.5, color: GREY, maxW: bw - 12 });
    txt('Name', x0 + 6, y - 96, { size: 8.5, font: bold }); txt(`: ${s.signer_name}`, x0 + 68, y - 96, { size: 8.5, maxW: bw - 60 });
    txt('Designation', x0 + 6, y - 108, { size: 8.5, font: bold }); txt(`: ${s.designation}`, x0 + 68, y - 108, { size: 8.5, maxW: bw - 60 });
    txt('Date', x0 + 6, y - 120, { size: 8.5, font: bold }); txt(`: ${fmtDay(new Date(new Date(s.signed_at).getTime() + 8 * 3600e3).toISOString())}`, x0 + 68, y - 120, { size: 8.5 });
  };
  const sRq = sigBox(M, 'Requested by:', 'requestor', opts.preview ? 'Signs when you send it' : '');
  const apFallback = request.status === 'Rejected' ? 'Rejected' : request.status === 'Voided' ? 'Voided' : opts.preview ? 'Waiting for approval' : `Awaiting ${request.approver_name}`;
  const sAp = sigBox(M + bw, 'Approved by:', 'approver', apFallback);
  if (opts.preview) txt(`Approver: ${request.approver_name}`, M + bw + 6, y - 76, { size: 8.5, maxW: bw - 12 });
  await drawSig(M, sRq); await drawSig(M + bw, sAp);
  y -= bh + 20;

  // notes + status stamp
  txt('Notes:', M, y, { font: bold, size: 8.5 }); y -= 12;
  ['1. Claimant CANNOT be the same person as the approver.',
    '2. Claimant must obtain approval from Head of Department and/or Head of Finance.',
    '3. Petty Cash claim must not exceed RM250.00 per transaction.',
    '4. Receipt MUST be attached.'].forEach((n) => { txt(n, M, y, { size: 8.5 }); y -= 11; });
  if (['Rejected', 'Voided'].includes(request.status)) {
    const label = request.status.toUpperCase();
    page.drawText(label, { x: 150, y: 330, size: 80, font: bold, color: rgb(0.8, 0.2, 0.15), opacity: 0.18, rotate: { type: 'degrees' as const, angle: 28 } });
  }
  txt('Made in Tunai. Signatures are recorded with the name, designation and time they were given.', M, 28, { size: 7, color: GREY });
  return pdf.save();
}

// Appends one attachment to the pack. PDFs are copied page by page; JPEG/PNG get a page of their own;
// anything else (e.g. HEIC) gets a note page so the pack still says what was attached.
async function addAttachment(pack: PDFDocument, font: PDFFont, label: string, file: { bytes: Uint8Array; type: string; name: string }) {
  const type = file.type.toLowerCase();
  if (type === 'application/pdf') {
    try {
      const src = await PDFDocument.load(file.bytes, { ignoreEncryption: true });
      (await pack.copyPages(src, src.getPageIndices())).forEach((p) => pack.addPage(p));
      return;
    } catch { /* fall through to the note page */ }
  }
  const page = pack.addPage([W, H]);
  page.drawText(clean(label), { x: M, y: H - 40, size: 11, font, color: INK });
  try {
    if (type === 'image/jpeg' || type === 'image/png') {
      const img = type === 'image/png' ? await pack.embedPng(file.bytes) : await pack.embedJpg(file.bytes);
      const k = Math.min((W - 2 * M) / img.width, (H - 100) / img.height, 1.5);
      page.drawImage(img, { x: (W - img.width * k) / 2, y: H - 60 - img.height * k, width: img.width * k, height: img.height * k });
      return;
    }
  } catch { /* note page below */ }
  page.drawText(clean(`File ${file.name} could not be placed in this pack. It is stored separately in Tunai.`), { x: M, y: H - 70, size: 10, font, color: GREY });
}

export async function buildPack(pcrf: Uint8Array, attachments: { label: string; bytes: Uint8Array; type: string; name: string }[]): Promise<Uint8Array> {
  const pack = await PDFDocument.create();
  const font = await pack.embedFont(StandardFonts.HelveticaBold);
  const first = await PDFDocument.load(pcrf);
  (await pack.copyPages(first, first.getPageIndices())).forEach((p) => pack.addPage(p));
  for (const a of attachments) await addAttachment(pack, font, a.label, a);
  return pack.save();
}
