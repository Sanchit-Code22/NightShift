// The console's one icon set: 16px, stroke 1.5, currentColor.
const circle = 'M8 1.75a6.25 6.25 0 1 1 0 12.5 6.25 6.25 0 0 1 0-12.5Z';

export const ICONS = {
  'check-circle': [circle, 'M5.25 8.25 7.25 10.25 11 6'],
  'x-circle': [circle, 'M5.75 5.75l4.5 4.5M10.25 5.75l-4.5 4.5'],
  'alert-triangle': ['M8 2.25 14.5 13.5h-13Z', 'M8 6.5v3M8 11.5v.25'],
  loader: ['M8 1.75a6.25 6.25 0 1 1-6.25 6.25'],
  circle: [circle],
  'minus-circle': [circle, 'M5.25 8h5.5'],
  'git-commit': ['M8 5.25a2.75 2.75 0 1 1 0 5.5 2.75 2.75 0 0 1 0-5.5Z', 'M1 8h4.25M10.75 8H15'],
  clock: [circle, 'M8 4.5V8l2.25 1.5'],
  play: ['M5 3.25 12.5 8 5 12.75Z'],
  list: ['M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.25M2.5 8h.25M2.5 12h.25'],
  'file-text': ['M3.5 1.75h5.75l3.25 3.25v9.25h-9Z', 'M9 2v3.25h3.25M5.75 8.5h4.5M5.75 11h4.5'],
  'shield-check': ['M8 1.75 13.25 3.75v4c0 3.25-2.25 5.5-5.25 6.5-3-1-5.25-3.25-5.25-6.5v-4Z', 'M5.75 7.75l1.6 1.6 3-3.1'],
  sun: ['M8 5.25a2.75 2.75 0 1 1 0 5.5 2.75 2.75 0 0 1 0-5.5Z', 'M8 1v1.75M8 13.25V15M1 8h1.75M13.25 8H15M3.05 3.05 4.3 4.3M11.7 11.7l1.25 1.25M3.05 12.95 4.3 11.7M11.7 4.3l1.25-1.25'],
  moon: ['M13.75 9.5A6 6 0 0 1 6.5 2.25a6 6 0 1 0 7.25 7.25Z'],
  'chevron-right': ['M6 3.5 10.5 8 6 12.5'],
  network: ['M6.25 1.75h3.5v3.5h-3.5ZM1.75 10.75h3.5v3.5h-3.5ZM10.75 10.75h3.5v3.5h-3.5Z', 'M8 5.25V8M3.5 10.75V8h9v2.75'],
  inbox: ['M1.75 9 4 3h8l2.25 6v4.25H1.75Z', 'M1.75 9H5.5l1 1.75h3L10.5 9h3.75'],
  flask: ['M5.5 1.75h5M6.5 1.75V6L2.75 12.75a1 1 0 0 0 .9 1.5h8.7a1 1 0 0 0 .9-1.5L9.5 6V1.75', 'M4.6 9.5h6.8'],
  'commit-clock': ['M5.5 3.25a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5Z', 'M1 5.5h2.25M7.75 5.5H15', 'M11 7.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Z', 'M11 9.25V11l1.25.75'],
  scalpel: ['M14.25 1.75C11 2.5 7.75 5.5 6 8.5l2 2c3.5-1.75 5.75-5 6.25-8.75Z', 'M6 8.5l-4.25 5.75L8 10.5'],
  magnifier: ['M7 2.25a4.75 4.75 0 1 1 0 9.5 4.75 4.75 0 0 1 0-9.5Z', 'M10.5 10.5l3.75 3.75'],
  users: ['M6 2.75a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z', 'M1.75 13.75c0-2.5 1.9-4 4.25-4s4.25 1.5 4.25 4', 'M10.5 3a2.5 2.5 0 0 1 0 4.5M12 10c1.4.6 2.25 1.9 2.25 3.75'],
};

const SVG = 'http://www.w3.org/2000/svg';

export function icon(name, tone) {
  const node = document.createElementNS(SVG, 'svg');
  const attributes = { class: `icon icon-${name}${tone ? ` tone-${tone}` : ''}`, width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' };
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  for (const d of ICONS[name]) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    node.append(path);
  }
  return node;
}
