// A member's picture: a rounded tile with its icon. AI agents are amber and say "AI".
import { el, svg } from './dom.js';
import { ICONS } from './icons.js';

export function avatar(member, size = 28) {
  const ai = member.kind === 'ai';
  return svg(
    'svg',
    { class: `avatar ${ai ? 'ai' : 'tool'} m-${member.id}`, width: size, height: size, viewBox: '0 0 28 28', 'aria-hidden': 'true', focusable: 'false' },
    svg('rect', { class: 'tile', x: 0.5, y: 0.5, width: 27, height: 27, rx: 7 }),
    svg(
      'g',
      { class: 'glyph', transform: 'translate(6 6)', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
      ICONS[member.icon].map((d) => svg('path', { d })),
    ),
    // Too small to read at 16px.
    ai && size >= 28 ? [svg('rect', { class: 'ai-tag', x: 15, y: 0, width: 13, height: 9, rx: 3 }), svg('text', { class: 'ai-text', x: 21.5, y: 7, 'text-anchor': 'middle' }, 'AI')] : undefined,
  );
}

export const who = (member, size = 28) => el('span', { class: 'who' }, avatar(member, size), el('span', {}, el('span', { class: 'who-name' }, member.name), el('span', { class: 'who-kind muted' }, member.kindLabel)));
