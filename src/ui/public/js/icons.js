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
