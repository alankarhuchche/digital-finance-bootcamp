import type { Marker } from './model.ts';
const art: Record<Marker['icon'], string> = {
  person:
    '<path d="M26 75c1-17 9-28 22-32l11 8 9-7c12 3 21 11 25 31" fill="var(--grid)"/><path d="M47 40v9l11 10 10-14-2-9" fill="var(--ink2)"/><path d="M45 28c-1-14 22-20 28-4l-2 12c-2 8-8 13-13 12-6-1-11-8-12-13z" fill="var(--ink2)"/><path d="M42 31c-5-6-4-18 3-23 9-7 22-4 28 3 4 5 4 12 1 16-2-1-5-5-7-10-6 7-14 5-18 12l-1 8-5-3z" fill="var(--grid)"/><path d="M28 73l9-17m47 18-7-18M53 55l-2 18m14-17 3 16" fill="none"/><g transform="translate(73 55) rotate(-13)"><path d="M0 1h31v18H0z" fill="var(--ink2)"/><path d="M3 4h25v12H3z" fill="none"/><ellipse cx="16" cy="10" rx="4" ry="5" fill="none"/></g>',
  drawer:
    '<path d="M16 51l10-24h68l10 24v16l-9 6H23l-7-6z" fill="var(--grid)"/><path d="M20 49l9-18h61l9 18z" fill="var(--ink2)"/><path d="M43 31l-4 17m20-17v17m17-17 5 17M18 52h83v13H18z" fill="none"/><path d="M30 39h8m8-3h8m9 6h9m10-6h6" stroke="var(--teal)" stroke-width="3"/><path d="M46 56h27v5H46z" fill="var(--ink2)"/>',
  vault:
    '<path d="M21 18L33 10h70v56l-12 9H21z" fill="var(--grid)"/><path d="M21 18h70v57H21z" fill="var(--grid)"/><path d="M91 18l12-8M28 25h55v42H28z" fill="none"/><rect x="34" y="30" width="43" height="32" rx="3" fill="var(--grid)"/><circle cx="56" cy="46" r="12" fill="var(--ink2)"/><circle cx="56" cy="46" r="4" fill="var(--grid)"/><path d="M56 34v8m0 8v7m-11-11h7m8 0h8m-19-8 5 5m5 5 5 5m0-15-5 5m-5 6-5 5M21 76v3m67-3v3"/><path d="M30 33v6m0 15v6" stroke-width="4"/>',
  book: '<path d="M19 17l69-5 10 6v53l-68 7-11-7z" fill="var(--grid)"/><path d="M28 22l70-5v53l-70 7z" fill="var(--ink2)"/><path d="M19 17l9 5v54M37 28l53-4m-51 14 27-2m-27 8 44-3m-43 9 43-3m-43 9 32-2" fill="none"/><path d="M76 51l20-2v17l-21 2z" fill="var(--ink2)"/><path d="M80 57l4 3 7-8" fill="none"/>',
  bank: '<path d="M12 31L58 8l48 23-4 5H16z" fill="var(--grid)"/><path d="M22 38h76v5H22zm2 27h70v7H24zm-7 7h84v6H17z" fill="var(--grid)"/><path d="M29 43h7v22h-7zm17 0h7v22h-7zm18 0h7v22h-7zm17 0h7v22h-7z" fill="var(--grid)"/><circle cx="59" cy="24" r="5" fill="var(--ink2)"/>',
  coins:
    '<path d="M13 57v10c0 13 48 13 48 0V57m-48-7v9c0 13 48 13 48 0v-9" fill="var(--grid)"/><ellipse cx="37" cy="49" rx="24" ry="9" fill="var(--ink2)"/><path d="M54 31v30c0 13 50 13 50 0V31" fill="var(--grid)"/><path d="M54 40c0 13 50 13 50 0m-50 8c0 13 50 13 50 0m-50 8c0 13 50 13 50 0" fill="none"/><ellipse cx="79" cy="31" rx="25" ry="10" fill="var(--ink2)"/><ellipse cx="79" cy="31" rx="14" ry="5" fill="none"/>',
  market:
    '<path d="M18 18h83v50H18z" fill="var(--grid)"/><path d="M24 25h70v36H24z" fill="var(--ink2)"/><path d="M30 52l13-9 10 3 15-12 9 4 11-10" fill="none"/><path d="M52 69h15v7H52zm-13 8h41" fill="var(--grid)"/>',
  paper:
    '<path d="M30 12h46l12 13v47H30z" fill="var(--ink2)"/><path d="M76 12v14h12M39 33h37m-37 8h32m-32 8h37m-37 8h20m9 3 5 4 9-11" fill="none"/>',
};
export function drawing(icon: Marker['icon'], notesInHand = false) {
  const illustration =
    icon === 'person' && !notesInHand ? art.person.split('<g transform=')[0] : art[icon];
  return (
    '<svg class="la-drawing" viewBox="0 0 120 84" aria-hidden="true"><ellipse cx="59" cy="76" rx="47" ry="3.5" fill="var(--grid)" opacity=".45"/><g stroke="' +
    (icon === 'book' || icon === 'coins' ? 'var(--amber)' : 'var(--teal)') +
    '" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">' +
    illustration +
    '</g></svg>'
  );
}
export const glyph = (name: 'logo' | 'book' | 'reset' | 'next' | 'back' | 'sources' | 'sliders') => {
  const d = {
    logo: '<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
    book: '<path d="M3 5c4-1 7 0 9 2 2-2 6-3 9-2v13c-4-1-6 0-9 2-3-2-6-3-9-2zM12 7v13"/>',
    sources: '<path d="M5 4h12v14H5zM8 21h12V7M8 8h6m-6 4h6"/>',
    reset: '<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
    next: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    back: '<path d="M19 12H5m6-6-6 6 6 6"/>',
    sliders:
      '<path d="M4 7h8m5 0h3M4 17h3m5 0h8"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  };
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" class="la-icon" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">' +
    d[name] +
    '</svg>'
  );
};
