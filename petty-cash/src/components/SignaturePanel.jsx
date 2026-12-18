import React, { useEffect, useState } from 'react';
import { COLORS as C } from '../lib/colors.js';
import { Button } from './ui.jsx';
import SignaturePad from './SignaturePad.jsx';

// Lets a person sign with the signature saved on their profile, or draw a new one (optionally saving it).
// onChange(dataUrl|null) always holds the signature that will be used; onSave(bool) says whether to keep a drawn one.
export default function SignaturePanel({ saved, onChange, onSave, defaultKeep }) {
  const [mode, setMode] = useState(saved ? 'saved' : 'draw');
  const [keep, setKeep] = useState(defaultKeep ?? !saved);
  useEffect(() => { onChange(mode === 'saved' ? saved : null); onSave?.(mode === 'draw' && keep); }, [mode]); // eslint-disable-line
  return (
    <div style={{ display: 'grid', gap: 10 }} data-testid="signature-panel">
      {saved && (
        <div role="radiogroup" aria-label="Signature" className="row-wrap">
          <Button kind={mode === 'saved' ? 'primary' : 'ghost'} type="button" role="radio" aria-checked={mode === 'saved'} onClick={() => setMode('saved')}>Use my saved signature</Button>
          <Button kind={mode === 'draw' ? 'primary' : 'ghost'} type="button" role="radio" aria-checked={mode === 'draw'} onClick={() => setMode('draw')}>Draw a new one</Button>
        </div>)}
      {mode === 'saved' ? (
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, background: '#fff', padding: 10 }}><img src={saved} alt="Your saved signature" style={{ maxWidth: 260, width: '100%', display: 'block' }} /></div>
      ) : (
        <>
          <SignaturePad onChange={onChange} />
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
            <input type="checkbox" checked={keep} onChange={(e) => { setKeep(e.target.checked); onSave?.(e.target.checked); }} style={{ width: 20, minHeight: 20 }} />
            Keep this as my signature for next time
          </label>
        </>)}
    </div>
  );
}
