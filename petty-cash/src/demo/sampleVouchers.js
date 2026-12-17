// What the demo "reads" from an uploaded file. Picks by file name, else cycles.
export const SAMPLES = [
  { voucher_date: '2026-12-15', pcv_ref: '92200027', merchant: 'Kedai Buku Sinar Sdn Bhd', receipt_no: 'INV-48213', amount: 86.4, purpose: 'Stationery for the site office (A4 paper, folders, markers)', confidence: { date: 0.97, pcv_ref: 0.91, amount: 0.99, merchant: 0.95 } },
  { voucher_date: '2026-12-16', pcv_ref: '92200028', merchant: 'Pos Malaysia Berhad', receipt_no: '573811', amount: 63.0, purpose: 'Postage stamps for notices to residents', confidence: { date: 0.9, pcv_ref: 0.62, amount: 0.98, merchant: 0.93 } },
  { voucher_date: '2026-12-10', pcv_ref: '', merchant: 'Hardware Maju Enterprise', receipt_no: '', amount: 289.9, purpose: 'Light bulbs and cable ties for common area repair', confidence: { date: 0.55, pcv_ref: 0, amount: 0.88, merchant: 0.8 } },
];
