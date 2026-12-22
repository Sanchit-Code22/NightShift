// The Crew page and the morning report's table of how the crew did.
import { avatar, who } from './avatar.js';
import { CREW, memberById } from './crew.js';
import { el, panel, swap, table, td } from './dom.js';
import { formatMs } from './model.js';
import { statsById } from './team.js';

const average = (ms) => (ms === null || ms === undefined ? '–' : formatMs(ms));

export function performance(stats) {
  const rows = stats.map((s) =>
    el('tr', {}, td(el('span', { class: 'who' }, avatar(memberById(s.id), 16), memberById(s.id).name)), td(s.cases, 'num'), td(s.figure, 'wrap'), td(average(s.averageMs), 'num')),
  );
  return panel('Crew performance', table('Crew performance', ['Member', ['Cases handled', 'num'], 'Success rate', ['Average time', 'num']], rows));
}

export function renderCrew(container, stats) {
  const lifetime = statsById(stats);
  const rows = CREW.map((m) => {
    const s = lifetime.get(m.id);
    return el(
      'tr',
      {},
      td(who(m)),
      td(m.description, 'wrap'),
      td(m.real, 'wrap'),
      td(s ? [el('div', {}, `${s.cases} ${s.cases === 1 ? 'case' : 'cases'}`), el('div', {}, s.figure), el('div', { class: 'muted' }, `Average time ${average(s.averageMs)}`)] : '–', 'wrap'),
    );
  });
  swap(
    container,
    el(
      'div',
      { class: 'page' },
      el('header', { class: 'page-head' }, el('div', {}, el('h1', {}, 'Crew'), el('p', { class: 'subtitle' }, 'Who works the night shift, and what each one may not do'))),
      table('Crew', ['Member', 'What it does', 'Real implementation', 'Lifetime'], rows),
    ),
  );
}
