'use strict';

let pdfEngine;
function loadPDFEngine() {
  pdfEngine ??= loadScript('assets/vendor/pdfmake-0.3.16.min.js')
    .then(() => loadScript('assets/vendor/pdfmake-0.3.16-roboto.js'))
    .then(() => window.pdfMake)
    .catch(error => {
      pdfEngine = undefined;
      throw error;
    });
  return pdfEngine;
}

function parsedMarkup(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

function reportChartPDF(html, series) {
  const svg = parsedMarkup(html).querySelector('svg');
  svg.setAttribute('font-family', 'Roboto');
  svg.querySelectorAll('.chart-grid').forEach(line => line.setAttribute('stroke', '#dbe4ee'));
  svg.querySelectorAll('.chart-label').forEach(label => label.setAttribute('fill', '#50647a'));
  svg.querySelectorAll('.chart-bar').forEach(bar => {
    bar.setAttribute('fill', bar.classList.contains('neuro') ? '#a82947' : '#154d93');
  });
  return {
    unbreakable: true,
    stack: [
      {columns: series.map(code => ({
        text: types[code], width: 'auto', fontSize: 9, color: specialtyColor(code) ? '#a82947' : '#154d93'
      })), columnGap: 16},
      {svg: svg.outerHTML, fit: [510, 170], alignment: 'center', margin: [0, 3, 0, 8]}
    ]
  };
}

async function reportPDF(data, period, series) {
  const pdf = await loadPDFEngine();
  const table = parsedMarkup(tableReport(data, series)).querySelector('table');
  const rows = table ? Array.from(table.rows, row => Array.from(row.cells, (cell, column) => ({
    text: cell.textContent,
    bold: cell.tagName === 'TH' || row.parentElement.tagName === 'TFOOT',
    alignment: column === 0 ? 'left' : 'right'
  }))) : [];
  const counts = series.map(code => `${types[code]}: ${fmt(data.totals[code])}`);
  if (series.length > 1) counts.unshift(`Total de atendimentos: ${fmt(data.total)}`);
  const title = 'Produção BPA-C — Relatório mensal';
  const charts = reportCharts(data, series);
  return pdf.createPdf({
    info: {title},
    pageSize: 'A4',
    pageMargins: [40, 34, 40, 34],
    defaultStyle: {fontSize: 10, color: '#172e49'},
    content: [
      {text: title, fontSize: 18, bold: true},
      {text: reportSubtitle(period, series), margin: [0, 4, 0, 12]},
      {text: counts.join('\n'), bold: true, margin: [0, 0, 0, 12]},
      {text: 'Distribuição dos atendimentos por idade', bold: true, margin: [0, 0, 0, 5]},
      ...(charts.length ? charts.map(html => reportChartPDF(html, series)) : [{text: 'Nenhum atendimento nesta competência.'}]),
      {text: 'Atendimentos por idade e especialidade', bold: true, margin: [0, 10, 0, 5]},
      table ? {table: {headerRows: 1, widths: rows[0].map(() => '*'), body: rows}, layout: 'lightHorizontalLines'}
        : {text: 'Nenhum dado para exibir.'},
      {text: 'Idades estimadas quando informados somente os anos de nascimento.', fontSize: 9, margin: [0, 8, 0, 0]}
    ]
  }).getBlob();
}

async function formImageData() {
  const response = await fetch('assets/formulario-bpa.png');
  if (!response.ok) throw new Error('Formulário indisponível.');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function bpaPDF(html) {
  const [pdf, form] = await Promise.all([loadPDFEngine(), formImageData()]);
  const [width, height] = [595.28, 841.89]; // A4 in PDF points.
  const sheets = parsedMarkup(html).querySelectorAll('.sheet');
  const content = Array.from(sheets, (svg, index) => {
    svg.querySelector('image').remove();
    svg.setAttribute('font-family', 'Roboto');
    return {svg: svg.outerHTML, width, height, pageBreak: index ? 'before' : undefined};
  });
  return pdf.createPdf({
    info: {title: 'Boletim de Produção Ambulatorial — BPA-C'},
    pageSize: 'A4',
    pageMargins: 0,
    images: {form},
    background: {image: 'form', width, height},
    content
  }).getBlob();
}

let generatingPDF = false;
async function exportPDF(name, generate) {
  const dialog = $('pdfdialog');
  if (generatingPDF || dialog.open) return;
  generatingPDF = true;
  announce('Preparando PDF…');
  try {
    const blob = await generate();
    const file = new File([blob], name, {type: 'application/pdf'});
    const shareData = {files: [file]};
    const share = navigator.canShare?.(shareData) && typeof navigator.share === 'function';
    if ((share || navigator.standalone) && typeof dialog.showModal === 'function') {
      const url = URL.createObjectURL(blob);
      $('savepdf').href = url;
      $('savepdf').download = name;
      $('openpdf').href = url;
      $('openpdf').hidden = share;
      $('sharepdf').hidden = !share;
      $('sharepdf').onclick = async () => {
        try {
          await navigator.share(shareData);
          dialog.close();
        } catch (error) {
          if (error.name !== 'AbortError') $('pdfstatus').textContent = 'Use Baixar PDF para salvar o arquivo.';
        }
      };
      dialog.onclose = () => {
        $('sharepdf').onclick = null;
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      };
      $('pdfstatus').textContent = '';
      dialog.showModal();
    } else {
      download(name, blob);
    }
    announce('PDF preparado.');
  } catch {
    showError('Não foi possível gerar o PDF. Abra o aplicativo com internet e tente novamente.');
  } finally {
    generatingPDF = false;
  }
}
