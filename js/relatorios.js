'use strict';

const $ = id => document.getElementById(id);
const esc = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const fmt = new Intl.NumberFormat('pt-BR').format;
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const empty = (message, graphic = '') => `<div class="empty">${graphic ? icon(graphic) : ''}<span>${message}</span></div>`;

const specialtyColor = code => code === '225112' ? 'neuro' : '';

function metricHTML({total, totals}, series = codes) {
  const metrics = series.map(code => [types[code], totals[code], 'list', specialtyColor(code)]);
  if (series.length > 1) metrics.unshift(['Total de atendimentos', total, 'pulse', '']);
  return metrics.map(([label, value, graphic, color]) => `<div class="metric ${color}">
    <span class="tile-icon">${icon(graphic)}</span><div><span>${label}</span><strong>${fmt(value)}</strong></div></div>`).join('');
}

function chartStep(data, series) {
  const max = Math.max(0, ...data.flatMap(age => series.map(code => age[code])));
  const target = Math.max(1, Math.ceil(max / 5));
  const magnitude = 10 ** Math.floor(Math.log10(target));
  return Math.ceil(magnitude * [1, 2, 2.5, 5, 10].find(value => value * magnitude >= target));
}

function chart(data, {series = codes, step = chartStep(data, series), interactive = true} = {}) {
  if (!data.length) return empty('Nenhum atendimento nesta competência.', 'chart');
  const base = 195;
  const scale = 167 / (5 * step);
  const labelWidth = Math.max(47, fmt(step * 5).length * 7 + 12);
  const columnSpace = Math.max(28, fmt(step * 5).length * 7 + 6);
  const groupWidth = columnSpace * series.length + 12;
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
    series.forEach((code, index) => {
      const x = center + (index - (series.length - 1) / 2) * columnSpace;
      const height = age[code] * scale;
      drawing += `<rect class="chart-bar ${specialtyColor(code)}" x="${x - 10}" y="${base - height}" width="20" height="${height}" rx="2">
        <title>${age.age} anos · ${types[code]}: ${fmt(age[code])}</title></rect>
        <text class="chart-count" x="${x}" y="${base - height - 5}" text-anchor="middle" font-size="11">${fmt(age[code])}</text>`;
    });
    drawing += `<text class="chart-label" x="${center}" y="213" text-anchor="middle" font-size="12">${age.age}</text>`;
  });
  const description = series.length > 1 ? 'Gráfico de colunas agrupadas por idade e especialidade' :
    `Gráfico de atendimentos por idade — ${types[series[0]]}`;
  const legend = series.map(code => `<span><i class="swatch ${specialtyColor(code)}"></i>${types[code]}</span>`).join('');
  return `<div class="legend">${legend}</div>
    <div class="chartscroll"${interactive ? ' role="region" tabindex="0" aria-label="Distribuição por idade"' : ''}>
      <svg role="img" aria-label="${description}" width="${width}" height="238" viewBox="0 0 ${width} 238" xmlns="http://www.w3.org/2000/svg">
        ${drawing}<text class="chart-label" x="${width / 2}" y="232" text-anchor="middle" font-size="12">Idade (anos)</text>
      </svg></div>`;
}

function tableReport({ages, totals, total}, series = codes) {
  if (!ages.length) return empty('Nenhum dado para exibir.');
  const combined = series.length > 1;
  const cell = value => `<td class="num">${fmt(value)}</td>`;
  return `<div class="tablewrap" role="region" aria-label="Quantidades por idade" tabindex="0"><table>
    <thead><tr><th scope="col">Idade</th>${series.map(code => `<th scope="col" class="num">${types[code]}</th>`).join('')}
      ${combined ? '<th scope="col" class="num">Total</th>' : ''}</tr></thead>
    <tbody>${ages.map(age => `<tr><th scope="row">${age.age} anos</th>${series.map(code => cell(age[code])).join('')}
      ${combined ? cell(age['225133'] + age['225112']) : ''}</tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row">Total</th>${series.map(code => cell(totals[code])).join('')}${combined ? cell(total) : ''}</tr></tfoot>
  </table></div>`;
}

function reportCharts(data, series) {
  const step = chartStep(data.ages, series);
  const charts = [];
  for (let i = 0; i < data.ages.length; i += 10) {
    charts.push(chart(data.ages.slice(i, i + 10), {series, step, interactive: false}));
  }
  return charts;
}

function reportSubtitle(period, series) {
  const specialty = series.length === 1 ? ` · ${types[series[0]]}` : '';
  return `Núcleo de Apoio à Saúde Mental — São Caetano, PE · ${period}${specialty}`;
}

function reportPrint(data, period, series = codes) {
  const charts = reportCharts(data, series);
  return `<div class="reportprint"><h2>Produção BPA-C — Relatório mensal</h2>
    <p>${reportSubtitle(period, series)}</p>
    <div class="metrics">${metricHTML(data, series)}</div>
    <h3>Distribuição dos atendimentos por idade</h3>
    ${(charts.length ? charts : [chart([])]).map(plot => `<div class="print-chart">${plot}</div>`).join('')}
    <h3>Atendimentos por idade e especialidade</h3>${tableReport(data, series)}
    <p class="muted">Idades estimadas quando informados somente os anos de nascimento.</p></div>`;
}

function csvReport({ages}, month, series = codes) {
  const combined = series.length > 1;
  const columns = ['Competência', 'Idade', ...series.map(code => types[code])];
  if (combined) columns.push('Total');
  const rows = ages.map(row => {
    const fields = [month, row.age, ...series.map(code => row[code])];
    if (combined) fields.push(row['225133'] + row['225112']);
    return fields.join(';');
  });
  return '\uFEFF' + columns.join(';') + '\r\n' + rows.join('\r\n');
}
