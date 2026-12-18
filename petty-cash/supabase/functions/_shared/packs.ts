// Document packs. Two PDFs are made for every request, both filed in the SharePoint "Petty Cash" folder (<yyyy-mm>/<PCRF no>/):
//   approval pack = signed PCRF + every receipt. Made the moment the request is approved, so the requestor can print it and take it to Finance.
//   final pack    = signed PCRF + PCV + every receipt. Made when the PCV is posted (see the pcv function).
import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { buildPcrf, buildPack } from './pcrf-pdf.ts';
import { loadRequest } from './auth.ts';
import { fileToSharePoint } from './book.ts';

type Row = Record<string, any>;
export const typeOf = (path: string) => ({ pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', heic: 'image/heic' } as Record<string, string>)[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
export const monthOf = (r: Row) => String(r.request_date).slice(0, 7);

export async function loadAttachments(admin: SupabaseClient, files: { label: string; path: string }[]) {
  const out = [];
  for (const f of files) {
    const { data, error } = await admin.storage.from('vouchers').download(f.path);
    if (error || !data) throw new Error(`Could not open ${f.label}`);
    out.push({ label: f.label, bytes: new Uint8Array(await data.arrayBuffer()), type: data.type || typeOf(f.path), name: f.path.split('/').pop()! });
  }
  return out;
}
export const receiptFiles = (lines: Row[]) => lines.map((l) => ({ label: `Receipt ${l.line_no} - ${l.receipt_no}`, path: l.receipt_path }));

// Build and store the approval pack. Throws if it cannot be built or stored.
export async function buildApprovalPack(admin: SupabaseClient, requestId: string) {
  const d = await loadRequest(admin, requestId);
  if (!d) throw new Error('Request not found');
  const bytes = await buildPack(await buildPcrf(d.request, d.lines, d.sigs), await loadAttachments(admin, receiptFiles(d.lines)));
  const path = `packs/${requestId}-approval.pdf`;
  const { error } = await admin.storage.from('vouchers').upload(path, bytes, { contentType: 'application/pdf', upsert: true });
  if (error) throw new Error('Could not store the approval pack');
  await admin.from('petty_cash_requests').update({ approval_pack_path: path }).eq('id', requestId);
  return { bytes, path, request: d.request };
}

// Make the approval pack (if needed) and file it in SharePoint. Never throws: the result is recorded on the request
// (approval_pack_status ok / failed) so the person sees a "Try again" link, and approval itself is never undone.
export async function prepareApprovalPack(admin: SupabaseClient, requestId: string, who: string) {
  try {
    const { data: r } = await admin.from('petty_cash_requests').select('*').eq('id', requestId).single();
    if (!r) throw new Error('Request not found');
    const path = r.approval_pack_path ?? (await buildApprovalPack(admin, requestId)).path;
    const filed = await fileToSharePoint(admin, { pcrf_no: r.pcrf_no, month_folder: monthOf(r), file_name: `${r.pcrf_no}_1-approval-pack.pdf`, path, uploaded_by: who,
      note: `${r.pcrf_no}: approval pack (signed PCRF and receipts) for ${r.requestor_name}, approved by ${r.approver_name}.` });
    await admin.from('petty_cash_requests').update({ approval_pack_status: 'ok', approval_pack_link: filed.link || null }).eq('id', requestId);
    return 'ok' as const;
  } catch (x) {
    console.error('approval pack', requestId, (x as Error).message);
    await admin.from('petty_cash_requests').update({ approval_pack_status: 'failed' }).eq('id', requestId);
    return 'failed' as const;
  }
}
