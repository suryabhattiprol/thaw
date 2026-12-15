const s = (body: string, vb = '0 0 24 24') =>
  `<svg viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICON = {
  help: s('<circle cx="12" cy="12" r="9.5"/><path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.4-2.7 4"/><circle cx="12" cy="17.4" r=".6" fill="currentColor"/>'),
  archive: s('<rect x="3.5" y="4.5" width="17" height="16" rx="3"/><path d="M3.5 9.5h17M8 2.8v3.4M16 2.8v3.4"/><circle cx="8.5" cy="14" r=".9" fill="currentColor"/><circle cx="12" cy="14" r=".9" fill="currentColor"/><circle cx="15.5" cy="14" r=".9" fill="currentColor"/>'),
  stats: s('<path d="M5 20V11M12 20V5M19 20v-6"/>'),
  thermo: s('<path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0z"/><path d="M12 9v7"/>'),
  flame: s('<path d="M12 22c4 0 7-2.8 7-6.8 0-3.2-2-5.6-3.6-7.2.1 2-1 3.4-2.4 3.4C13 8 11.6 5 9 2.5 9.4 6 5 9 5 15.2 5 19.2 8 22 12 22z"/>'),
  snow: s('<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9.5 3.8 12 6l2.5-2.2M9.5 20.2 12 18l2.5 2.2"/>'),
  drop: s('<path d="M12 3s6.5 6.8 6.5 11.2A6.5 6.5 0 0 1 5.5 14.2C5.5 9.8 12 3 12 3z"/>'),
  sound: s('<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" fill="currentColor" stroke-width="1.5"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  mute: s('<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" fill="currentColor" stroke-width="1.5"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  trophy: s('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3"/>'),
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="currentColor"/></svg>',
  map: s('<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z"/><path d="M9 4v14M15 6v14"/>'),
  grid: s('<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>'),
  home: s('<path d="M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>'),
  infinity: s('<path d="M7.5 8.5c-2 0-3.5 1.6-3.5 3.5s1.5 3.5 3.5 3.5c3.5 0 5.5-7 9-7 2 0 3.5 1.6 3.5 3.5s-1.5 3.5-3.5 3.5c-3.5 0-5.5-7-9-7z"/>'),
  user: s('<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>'),
  lock: s('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'),
  key: s('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>'),
  copy: s('<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>'),
  search: s('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 20 20"/>'),
  close: s('<path d="M6 6l12 12M18 6 6 18"/>'),
  share: s('<path d="M12 15V3M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12"/>'),
  undo: s('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  back: s('<path d="M15 18l-6-6 6-6"/>'),
  play: s('<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>'),
  fire: s('<path d="M12 22c4 0 7-2.8 7-6.8 0-3.2-2-5.6-3.6-7.2.1 2-1 3.4-2.4 3.4C13 8 11.6 5 9 2.5 9.4 6 5 9 5 15.2 5 19.2 8 22 12 22z" fill="currentColor" stroke="none"/>'),
  snowFill: s('<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9.5 3.8 12 6l2.5-2.2M9.5 20.2 12 18l2.5 2.2M4.6 10.6l3 .4-1.2 2.8M19.4 13.4l-3-.4 1.2-2.8" stroke-width="2.4"/>'),
} as const;

export const DROP_MARK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5s7 7.3 7 12A7 7 0 0 1 5 14.5c0-4.7 7-12 7-12z" fill="currentColor"/><path d="M9 15a3 3 0 0 0 3 3" stroke="#0b1322" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>`;
export const FLAKE_MARK = `<svg viewBox="0 0 24 24" aria-hidden="true"><g stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8 20.2 7.2"/></g></svg>`;

export const PIP_DEFS = `<svg width="0" height="0" style="position:absolute"><defs><linearGradient id="pipGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bff6ff"/><stop offset="1" stop-color="#3f9fd6"/></linearGradient></defs></svg>`;
export const PIP_SVG = `<svg viewBox="0 0 15 20"><path class="pip__fill" d="M7.5 1.2s6 6.3 6 10.6a6 6 0 0 1-12 0c0-4.3 6-10.6 6-10.6z"/><path class="pip__outline" d="M7.5 1.2s6 6.3 6 10.6a6 6 0 0 1-12 0c0-4.3 6-10.6 6-10.6z"/></svg>`;
