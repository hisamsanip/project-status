// What the demo "reads" from an uploaded receipt. Cycles through these, in the order files are added.
export const SAMPLES = [
  { receipt_date: '2026-12-15', receipt_no: 'INV-48213', merchant: 'Kedai Buku Sinar Sdn Bhd', amount: 86.4, purpose: 'Stationery for the site office (A4 paper, folders, markers)', confidence: { date: 0.97, receipt_no: 0.91, amount: 0.99, merchant: 0.95 } },
  { receipt_date: '2026-12-16', receipt_no: '573811', merchant: 'Pos Malaysia Berhad', amount: 63.0, purpose: 'Postage stamps for notices to residents', confidence: { date: 0.9, receipt_no: 0.62, amount: 0.98, merchant: 0.93 } },
  { receipt_date: '2026-12-10', receipt_no: '', merchant: 'Hardware Maju Enterprise', amount: 89.9, purpose: 'Light bulbs and cable ties for common area repair', confidence: { date: 0.55, receipt_no: 0, amount: 0.88, merchant: 0.8 } },
];
