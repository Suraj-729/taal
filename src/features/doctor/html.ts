import { SYMPTOM_WORDS } from '@/features/cycle/words';
import { formatDate } from '@/logic/dates';
import type { DoctorPage, Section } from '@/logic/doctor';

/** A4 at 72 points an inch. */
export const PAPER = { width: 595, height: 842 } as const;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Names and questions are typed by people, so nothing in them may turn into markup. */
export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

function cyclesHtml(cycles: NonNullable<Section['cycles']>): string {
  if (cycles.length === 0) return '';
  const longest = Math.max(...cycles.map(({ length }) => length));
  const rows = cycles.map(
    ({ start, length, periodDays, leftOut }) => `<tr>
<td>${formatDate(start)}</td>
<td class="bar"><i style="width:${Math.round((length / longest) * 100)}%"><b style="width:${Math.round(Math.min(1, periodDays / length) * 100)}%"></b></i></td>
<td class="end">${days(length)}</td><td class="end">${days(periodDays)}</td><td>${leftOut ? 'not complete' : ''}</td></tr>`,
  );
  return `<table><tr><th>Began</th><th></th><th class="end">Cycle</th><th class="end">Period</th><th></th></tr>${rows.join('')}</table>`;
}

function symptomsHtml(symptoms: NonNullable<Section['symptoms']>): string {
  if (symptoms.length === 0) return '';
  const items = symptoms.map((each) => `<li>${SYMPTOM_WORDS[each.symptom]}: <strong>${days(each.days)}</strong></li>`);
  return `<h3>Noticed on how many days</h3><ul>${items.join('')}</ul>`;
}

const sectionHtml = ({ title, facts, cycles, symptoms, note }: Section) => `<section><h2>${title}</h2>
<dl>${facts.map(({ label, value }) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>
${cycles ? cyclesHtml(cycles) : ''}${symptoms ? symptomsHtml(symptoms) : ''}
${note ? `<p class="note">${escapeHtml(note)}</p>` : ''}</section>`;

/** Plain black on white, for a printer and a quick look across a desk. */
export function doctorHtml({ name, about, from, to, sections, questions }: DoctorPage): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=${PAPER.width}">
<style>
@page{size:A4;margin:0}*{box-sizing:border-box}
body{margin:0;padding:36px 40px;font:11px/1.45 sans-serif;color:#111;-webkit-print-color-adjust:exact}
h1{font-size:24px;line-height:1.15;margin:0}h2{font-size:15px;margin:0 0 6px}h3{font-size:11px;margin:10px 0 4px}
header{border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:14px}header p{margin:3px 0 0}
section{margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid #ccc}
dl{margin:0;display:flex;flex-wrap:wrap}dl div{width:50%;padding:2px 12px 2px 0}dt{color:#555}dd{margin:0;font-weight:bold;font-size:12px}
table{width:100%;border-collapse:collapse;margin-top:10px}tr{page-break-inside:avoid}th{text-align:left;font-weight:normal;color:#555}
td,th{padding:3px 10px 3px 0;white-space:nowrap}.end{text-align:right}.bar{width:45%}
.bar i{display:block;height:10px;background:#ccc;border-radius:5px;overflow:hidden}.bar b{display:block;height:10px;background:#111}
ul{margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap}li{width:33%;padding:1px 8px 1px 0}
.note{color:#555;font-size:10px;margin:8px 0 0}.ask{white-space:pre-wrap;font-size:12px;margin:0;overflow-wrap:anywhere}
footer{color:#555;font-size:10px}
</style></head><body>
<header><h1>${escapeHtml(name)}</h1><p>${escapeHtml(about)}</p><p>Written down at home from ${formatDate(from)} to ${formatDate(to)}</p></header>
${questions ? `<section><h2>What I want to ask</h2><p class="ask">${escapeHtml(questions)}</p></section>` : ''}
${sections.map(sectionHtml).join('\n')}
<footer>Made with Taal, an app on this person’s own phone. These are their own notes and estimates. Taal measures no hormones or blood values and makes no diagnosis.</footer>
</body></html>`;
}
