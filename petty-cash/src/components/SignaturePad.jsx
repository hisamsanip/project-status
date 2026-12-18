import React, { useEffect, useRef, useState } from 'react';
import { Eraser } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { Button } from './ui.jsx';

// Draw a signature with a finger, stylus or mouse. Gives back a transparent PNG (data URL) or null when empty.
export default function SignaturePad({ onChange, label = 'Draw your signature here' }) {
  const ref = useRef();
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  useEffect(() => {
    const c = ref.current; const ctx = c.getContext('2d');
    ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#14206b';
  }, []);
  const pos = (e) => { const r = ref.current.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 600, y: ((e.clientY - r.top) / r.height) * 200 }; };
  const down = (e) => { e.preventDefault(); ref.current.setPointerCapture?.(e.pointerId); drawing.current = true; const { x, y } = pos(e); const ctx = ref.current.getContext('2d'); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y + 0.1); ctx.stroke(); };
  const move = (e) => { if (!drawing.current) return; e.preventDefault(); const { x, y } = pos(e); const ctx = ref.current.getContext('2d'); ctx.lineTo(x, y); ctx.stroke(); };
  const up = () => { if (!drawing.current) return; drawing.current = false; setEmpty(false); onChange(ref.current.toDataURL('image/png')); };
  const clear = () => { ref.current.getContext('2d').clearRect(0, 0, 600, 200); setEmpty(true); onChange(null); };
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ position: 'relative', border: `1px dashed ${C.line}`, borderRadius: 12, background: '#fff' }}>
        <canvas ref={ref} width={600} height={200} role="img" aria-label={label} data-testid="sig-canvas"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up}
          style={{ width: '100%', height: 'auto', aspectRatio: '3 / 1', touchAction: 'none', display: 'block', cursor: 'crosshair' }} />
        {empty && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#888', pointerEvents: 'none', fontSize: 14 }}>{label}</div>}
      </div>
      <div><Button kind="ghost" type="button" onClick={clear} disabled={empty} style={{ minHeight: 40 }}><Eraser size={16} aria-hidden />Clear</Button></div>
    </div>
  );
}
