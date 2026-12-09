import type { Marker } from './model.ts';
const note = (x: number, y: number, rotation: number) => {
  const waves = Array.from({ length: 12 }, (_, i) => {
    const pts = Array.from({ length: 70 }, (_, k) => {
      const u = k * 2.5,
        v = 8 + i * 4.2 + Math.sin(u * 0.08 + i * 0.43) * 3.4;
      return (k ? 'L' : 'M') + u.toFixed(1) + ' ' + v.toFixed(1);
    }).join(' ');
    return '<path d="' + pts + '"/>';
  }).join('');
  return (
    '<g transform="translate(' +
    x +
    ' ' +
    y +
    ') rotate(' +
    rotation +
    ')"><rect x="-3" y="1" width="176" height="66" rx="4" fill="#c1d5be" stroke="#255c4d" stroke-width="1.6"/><rect width="170" height="62" rx="3" fill="#e3edd9" stroke="#225845" stroke-width="1.6"/><svg x="4" y="3" width="162" height="56" viewBox="0 0 170 60" preserveAspectRatio="none"><g fill="none" stroke="#8aab86" stroke-width=".6">' +
    waves +
    '</g></svg><path d="M10 16Q18 16 18 8H150Q150 17 160 17V46Q151 46 151 54H18Q18 46 10 46Z" fill="none" stroke="#53826c"/><ellipse cx="90" cy="31" rx="25" ry="23" fill="#d8e8d0" stroke="#648e73"/><ellipse cx="90" cy="31" rx="21" ry="19" fill="none" stroke="#91ac86"/><text x="90" y="43" fill="#205843" font-family="Georgia,serif" font-size="37" font-style="italic" text-anchor="middle">£</text><path d="M25 23h28m-28 4h21m91 11h18m-21 4h21" stroke="#58856b" fill="none"/></g>'
  );
};
export function heroArt() {
  return (
    '<svg viewBox="0 0 380 170" aria-hidden="true" class="la-hero-art"><defs><pattern id="la-dots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#8ba398"/></pattern></defs><path d="M17 33H364V155H17z" fill="url(#la-dots)" opacity=".48"/><g fill="none" stroke="#9fbaab" stroke-dasharray="4 4"><path d="M9 134l97-49m160-48l90-24M31 150l87-44m158 26l75-38"/></g>' +
    note(122, 84, -15) +
    note(110, 66, -15) +
    note(94, 47, -15) +
    '<g stroke="#6b8c79"><path d="M29 92h10m-5-5v10m300-19h10m-5-5v10"/></g></svg>'
  );
}
const art: Record<Marker['icon'], string> = {
  person:
    '<path d="M26 75c1-17 9-28 22-32l11 8 9-7c12 3 21 11 25 31" fill="#d1e5d9"/><path d="M47 40v9l11 10 10-14-2-9" fill="#f0d7ba"/><path d="M45 28c-1-14 22-20 28-4l-2 12c-2 8-8 13-13 12-6-1-11-8-12-13z" fill="#f1ddc3"/><path d="M42 31c-5-6-4-18 3-23 9-7 22-4 28 3 4 5 4 12 1 16-2-1-5-5-7-10-6 7-14 5-18 12l-1 8-5-3z" fill="#34594d"/><path d="M28 73l9-17m47 18-7-18M53 55l-2 18m14-17 3 16" fill="none"/><g transform="translate(73 55) rotate(-13)"><path d="M0 1h31v18H0z" fill="#e0eacc"/><path d="M3 4h25v12H3z" fill="none"/><ellipse cx="16" cy="10" rx="4" ry="5" fill="none"/></g>',
  drawer:
    '<path d="M16 51l10-24h68l10 24v16l-9 6H23l-7-6z" fill="#c4d9ca"/><path d="M20 49l9-18h61l9 18z" fill="#e9efde"/><path d="M43 31l-4 17m20-17v17m17-17 5 17M18 52h83v13H18z" fill="none"/><path d="M30 39h8m8-3h8m9 6h9m10-6h6" stroke="#64866c" stroke-width="3"/><path d="M46 56h27v5H46z" fill="#ecf3e9"/>',
  vault:
    '<path d="M21 18L33 10h70v56l-12 9H21z" fill="#c2d9ca"/><path d="M21 18h70v57H21z" fill="#d9e8dd"/><path d="M91 18l12-8M28 25h55v42H28z" fill="none"/><rect x="34" y="30" width="43" height="32" rx="3" fill="#bed8c8"/><circle cx="56" cy="46" r="12" fill="#edf3e8"/><circle cx="56" cy="46" r="4" fill="#8faf9a"/><path d="M56 34v8m0 8v7m-11-11h7m8 0h8m-19-8 5 5m5 5 5 5m0-15-5 5m-5 6-5 5M21 76v3m67-3v3"/><path d="M30 33v6m0 15v6" stroke-width="4"/>',
  book: '<path d="M19 17l69-5 10 6v53l-68 7-11-7z" fill="#cfc8dc"/><path d="M28 22l70-5v53l-70 7z" fill="#f2eef6"/><path d="M19 17l9 5v54M37 28l53-4m-51 14 27-2m-27 8 44-3m-43 9 43-3m-43 9 32-2" fill="none"/><path d="M76 51l20-2v17l-21 2z" fill="#e2dced"/><path d="M80 57l4 3 7-8" fill="none"/>',
  bank: '<path d="M12 31L58 8l48 23-4 5H16z" fill="#c5ddd1"/><path d="M22 38h76v5H22zm2 27h70v7H24zm-7 7h84v6H17z" fill="#dce9df"/><path d="M29 43h7v22h-7zm17 0h7v22h-7zm18 0h7v22h-7zm17 0h7v22h-7z" fill="#bed7c7"/><circle cx="59" cy="24" r="5" fill="#edf4e8"/>',
  coins:
    '<path d="M13 57v10c0 13 48 13 48 0V57m-48-7v9c0 13 48 13 48 0v-9" fill="#dbceb3"/><ellipse cx="37" cy="49" rx="24" ry="9" fill="#f5e6bc"/><path d="M54 31v30c0 13 50 13 50 0V31" fill="#d4c6e1"/><path d="M54 40c0 13 50 13 50 0m-50 8c0 13 50 13 50 0m-50 8c0 13 50 13 50 0" fill="none"/><ellipse cx="79" cy="31" rx="25" ry="10" fill="#e8e1ed"/><ellipse cx="79" cy="31" rx="14" ry="5" fill="none"/>',
  market:
    '<path d="M18 18h83v50H18z" fill="#d3e3d8"/><path d="M24 25h70v36H24z" fill="#eef5ed"/><path d="M30 52l13-9 10 3 15-12 9 4 11-10" fill="none"/><path d="M52 69h15v7H52zm-13 8h41" fill="#c0d4c5"/>',
  paper:
    '<path d="M30 12h46l12 13v47H30z" fill="#ece7d9"/><path d="M76 12v14h12M39 33h37m-37 8h32m-32 8h37m-37 8h20m9 3 5 4 9-11" fill="none"/>',
};
export function drawing(icon: Marker['icon'], notesInHand = false) {
  const illustration =
    icon === 'person' && !notesInHand ? art.person.split('<g transform=')[0] : art[icon];
  return (
    '<svg class="la-drawing" viewBox="0 0 120 84" aria-hidden="true"><ellipse cx="59" cy="76" rx="47" ry="3.5" fill="#bdd1c0" opacity=".45"/><g stroke="' +
    (icon === 'book' || icon === 'coins' ? '#61576e' : '#385c4c') +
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
