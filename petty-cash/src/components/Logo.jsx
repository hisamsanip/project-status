import React from 'react';

// Tunai logo: a T with a coin beneath it. Cobalt T, coral coin (the only place coral is used).
// `bg` is the colour behind the mark, so the coin gets a clean gap where it meets the stem.
export function Mark({ size = 28, color = 'var(--brand)', bg = 'var(--card)', coin = '#F26B3A', title }) {
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 60 72" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} style={{ flex: 'none' }}>
      <rect x="0" y="0" width="60" height="25" rx="12.5" fill={color} />
      <rect x="19.5" y="12" width="21" height="36" rx="4" fill={color} />
      <circle cx="30" cy="54" r="13" fill={coin} stroke={bg} strokeWidth="3.5" />
      <circle cx="30" cy="54" r="5" fill="none" stroke="#fff" strokeWidth="3" />
    </svg>
  );
}

// Mark + wordmark. `tone="light"` for use on a cobalt background.
export function Logo({ size = 28, tone = 'dark', bg }) {
  const light = tone === 'light';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: size * 0.32 }}>
      <Mark size={size} color={light ? '#fff' : 'var(--brand)'} bg={bg ?? (light ? 'var(--brand)' : 'var(--card)')} />
      <span style={{ fontFamily: 'var(--font-brand)', fontWeight: 700, fontSize: size * 1.05, lineHeight: 1, letterSpacing: '-0.03em', color: light ? '#fff' : 'var(--brand)' }}>tunai</span>
    </span>
  );
}
