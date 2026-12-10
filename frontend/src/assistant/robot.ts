// robot.ts
// The page assistant's character: a signal-amber robot on rail wheels, holding a station guard's
// paddle. Every expression is in the markup, and CSS shows the one named by data-mood on an
// ancestor, so a mood change is one attribute and can't leave half of the previous face behind.
// Decorative throughout: the words beside it always say the same thing.

export type Mood = 'idle' | 'listening' | 'thinking' | 'pleased' | 'unsure' | 'asleep';

const wheel = (x: number): string => `
  <g class="rb-wheel" style="transform-origin:${x}px 84px">
    <circle cx="${x}" cy="84" r="8" fill="#0B2136" stroke="#9FB7CC" stroke-width="2"/>
    <path d="M${x} 78.5v11M${x - 5.5} 84h11" stroke="#9FB7CC" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="${x}" cy="84" r="2.2" fill="#E8A33D"/>
  </g>`;

// Each face is drawn for a 42 by 26 visor whose centre is 61, 47.
const faces: Record<Mood, string> = {
  idle: '<rect x="49.8" y="41.4" width="6.6" height="11.2" rx="3.3"/><rect x="65.6" y="41.4" width="6.6" height="11.2" rx="3.3"/>',
  listening: '<rect x="49" y="42.6" width="8" height="12" rx="4"/><rect x="65" y="42.6" width="8" height="12" rx="4"/>',
  thinking: '<rect class="rb-scan" x="46" y="44.5" width="10" height="5" rx="2.5"/>',
  pleased: '<path d="M48.6 49.4q4.5-7 9 0M64.4 49.4q4.5-7 9 0"/>',
  unsure: '<path d="M49 47h8M65 44.6h8"/>',
  asleep: '<path d="M48.6 46.4q4.5 4.6 9 0M64.4 46.4q4.5 4.6 9 0"/>',
};

export const robotSvg = `
<svg class="rb" viewBox="0 0 100 93" aria-hidden="true" focusable="false">
  <g class="rb-paddle">
    <path d="M32 61L19 64" stroke="#C9862A" stroke-width="5" stroke-linecap="round"/>
    <path d="M18 68V34" stroke="#9FB7CC" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="18" cy="25" r="13" fill="#EDF2F7" stroke="#5FB3A3" stroke-width="3"/>
    <path d="M13.9 22.6a4.2 4.2 0 1 1 6.3 3.6c-1.5.9-2.2 1.6-2.2 3" fill="none" stroke="#0E2A43" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="18" cy="32.6" r="1.7" fill="#0E2A43"/>
  </g>
  <g class="rb-upper">
    <path d="M61 25V14" stroke="#9FB7CC" stroke-width="2.6" stroke-linecap="round"/>
    <circle class="rb-lamp" cx="61" cy="9.5" r="5"/>
    <rect x="27" y="41" width="7" height="16" rx="3.5" fill="#C9862A"/>
    <rect x="88" y="41" width="7" height="16" rx="3.5" fill="#C9862A"/>
    <rect x="32" y="24" width="58" height="52" rx="18" fill="#E8A33D"/>
    <path d="M32 58v0a18 18 0 0 0 18 18h22a18 18 0 0 0 18-18v0c0 6-8 10-18 10H50c-10 0-18-4-18-10z" fill="#C9862A"/>
    <path d="M44 29.5h22" stroke="#F6CB86" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="40" y="34" width="42" height="26" rx="13" fill="#0B2136"/>
    <g class="rb-eyes">${(Object.keys(faces) as Mood[]).map((m) => `<g class="rb-face" data-face="${m}">${faces[m]}</g>`).join('')}</g>
    <path d="M54 67.5h14" stroke="#0E2A43" stroke-width="2.6" stroke-linecap="round" opacity=".7"/>
  </g>
  <rect x="39" y="75" width="44" height="6" rx="3" fill="#163654" stroke="#244a6e"/>
  ${wheel(48)}${wheel(74)}
</svg>`;
