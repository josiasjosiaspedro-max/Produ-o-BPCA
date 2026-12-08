'use strict';

const $ = id => document.getElementById(id);
const esc = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const fmt = new Intl.NumberFormat('pt-BR').format;
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const empty = (message, graphic = '') => `<div class="empty">${graphic ? icon(graphic) : ''}<span>${message}</span></div>`;

function metricHTML({total, totals}) {
  return [
    ['Total de atendimentos', total, 'pulse', ''],
    ['Psiquiatria', totals['225133'], 'list', ''],
    ['Neuropediatria', totals['225112'], 'list', 'neuro']
  ].map(([label, value, graphic, color]) => `<div class="metric ${color}">
    <span class="tile-icon">${icon(graphic)}</span><div><span>${label}</span><strong>${fmt(value)}</strong></div></div>`).join('');
}

function chartStep(data) {
  const max = Math.max(0, ...data.flatMap(age => codes.map(code => age[code])));
  const target = Math.max(1, Math.ceil(max / 5));
  const magnitude = 10 ** Math.floor(Math.log10(target));
  return Math.ceil(magnitude * [1, 2, 2.5, 5, 10].find(value => value * magnitude >= target));
}

function chart(data, step = chartStep(data), interactive = true) {
  if (!data.length) return empty('Nenhum atendimento nesta competência.', 'chart');
  const base = 195;
  const scale = 167 / (5 * step);
  const labelWidth = Math.max(47, fmt(step * 5).length * 7 + 12);
  const columnSpace = Math.max(28, fmt(step * 5).length * 7 + 6);
  const groupWidth = columnSpace * 2 + 12;
  const width = Math.max(250, labelWidth + data.length * groupWidth + 12);
  let drawing = '';
  for (let i = 0; i <= 5; i++) {
    const value = i * step;
    const y = base - value * scale;
    drawing += `<line class="chart-grid" x1="${labelWidth}" x2="${width - 10}" y1="${y}" y2="${y}"/>
      <text class="chart-label" x="${labelWidth - 6}" y="${y + 4}" text-anchor="end" font-size="11">${fmt(value)}</text>`;
  }
  data.forEach((age, i) => {
    const center = labelWidth + (width - labelWidth - 12) / data.length * (i + .5);
    codes.forEach((code, series) => {
      const x = center + (series ? columnSpace / 2 : -columnSpace / 2);
      const height = age[code] * scale;
      drawing += `<rect class="chart-bar ${series ? 'neuro' : ''}" x="${x - 10}" y="${base - height}" width="20" height="${height}" rx="2">
        <title>${age.age} anos · ${types[code]}: ${fmt(age[code])}</title></rect>
        <text class="chart-count" x="${x}" y="${base - height - 5}" text-anchor="middle" font-size="11">${fmt(age[code])}</text>`;
    });
    drawing += `<text class="chart-label" x="${center}" y="213" text-anchor="middle" font-size="12">${age.age}</text>`;
  });
  const description = 'Gráfico de colunas agrupadas por idade e especialidade';
  return `<div class="legend"><span><i class="swatch"></i>Psiquiatria</span><span><i class="swatch neuro"></i>Neuropediatria</span></div>
    <div class="chartscroll"${interactive ? ' role="region" tabindex="0" aria-label="Distribuição por idade"' : ''}>
      <svg role="img" aria-label="${description}" width="${width}" height="238" viewBox="0 0 ${width} 238" xmlns="http://www.w3.org/2000/svg">
        ${drawing}<text class="chart-label" x="${width / 2}" y="232" text-anchor="middle" font-size="12">Idade (anos)</text>
      </svg></div>`;
}

function tableReport({ages, totals, total}) {
  if (!ages.length) return empty('Nenhum dado para exibir.');
  return `<div class="tablewrap" role="region" aria-label="Quantidades por idade" tabindex="0"><table>
    <thead><tr><th scope="col">Idade</th><th scope="col" class="num">Psiquiatria</th><th scope="col" class="num">Neuropediatria</th><th scope="col" class="num">Total</th></tr></thead>
    <tbody>${ages.map(age => `<tr><th scope="row">${age.age} anos</th><td class="num">${fmt(age['225133'])}</td><td class="num">${fmt(age['225112'])}</td>
      <td class="num">${fmt(age['225133'] + age['225112'])}</td></tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row">Total</th>${codes.map(code => `<td class="num">${fmt(totals[code])}</td>`).join('')}<td class="num">${fmt(total)}</td></tr></tfoot>
  </table></div>`;
}

function reportPrint(data, period) {
  const step = chartStep(data.ages);
  const charts = [];
  for (let i = 0; i < data.ages.length; i += 10) {
    charts.push(chart(data.ages.slice(i, i + 10), step, false));
  }
  return `<div class="reportprint"><h2>Produção BPA-C — Relatório mensal</h2>
    <p>Núcleo de Apoio à Saúde Mental — São Caetano, PE · ${period}</p>
    <div class="metrics">${metricHTML(data)}</div>
    <h3>Distribuição dos atendimentos por idade</h3>
    ${(charts.length ? charts : [chart([])]).map(plot => `<div class="print-chart">${plot}</div>`).join('')}
    <h3>Atendimentos por idade e especialidade</h3>${tableReport(data)}
    <p class="muted">Idades estimadas quando informados somente os anos de nascimento.</p></div>`;
}

function csvReport({ages}, month) {
  const header = '\uFEFFCompetência;Idade;Psiquiatria;Neuropediatria;Total\r\n';
  return header + ages.map(row => `${month};${row.age};${row['225133']};${row['225112']};${row['225133'] + row['225112']}`).join('\r\n');
}
