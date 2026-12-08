'use strict';

const today = new Date();
const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
const headings = {
  inicio: 'Painel de produção', lancar: 'Registrar atendimento', registros: 'Registros',
  relatorios: 'Relatórios mensais', bpa: 'Gerar BPA-C', config: 'Configurações'
};
let month = validMonth(currentMonth) ? currentMonth : '2100-12';
let code = codes[0];
let tab = 'inicio';
let editId = null;
let editVersion;
let saving = false;
let toastTimer;
let monthly = {};
let bpa = {};

function announce(message) {
  $('toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 4500);
}

function showError(message) {
  alert(message);
}

function monthLabel() {
  const [year, number] = month.split('-');
  return `${MONTHS[Number(number) - 1]} de ${year}`;
}

function competence() {
  if (monthly.state !== state || monthly.month !== month) {
    const list = state.rows.filter(row => row.month === month);
    monthly = {state, month, list, report: summarize(list)};
  }
  return monthly;
}

function monthlyReport() {
  const {list, report} = competence();
  const filter = $('reportfilter').value;
  return filter === 'all'
    ? {data: report, series: codes, filter}
    : {data: summarize(list.filter(row => row.code === filter)), series: [filter], filter};
}

function renderReport() {
  const {data, series} = monthlyReport();
  $('reportmetrics').innerHTML = metricHTML(data, series);
  $('reportchart').innerHTML = chart(data.ages, {series});
  $('reporttable').innerHTML = tableReport(data, series);
}

function refreshStorageView() {
  $('storage-warning').hidden = !storageIssue;
  $('backup').disabled = storageIssue;
  $('clear').disabled = storageIssue;
  fillSettings();
  render();
}

function go(target) {
  if (!Object.prototype.hasOwnProperty.call(headings, target)) return;
  tab = target;
  document.querySelectorAll('.panel').forEach(panel => { panel.hidden = panel.id !== target; });
  document.querySelectorAll('#nav [data-tab], .settings-btn').forEach(button => {
    if ((button.dataset.tab || button.dataset.go) === target) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  $('competencia').hidden = target === 'config';
  $('heading').textContent = headings[target];
  render();
  window.scrollTo(0, 0);
  $(target === 'lancar' ? 'birth' : 'heading').focus({preventScroll: true});
}

function render() {
  const {report} = competence();
  switch (tab) {
    case 'inicio':
      $('home-period').textContent = monthLabel();
      $('metrics').innerHTML = metricHTML(report);
      $('homechart').innerHTML = chart(report.ages);
      break;
    case 'lancar':
      $('entrysummary').innerHTML = `<dl class="summary-totals">
        <div><dt>Total de atendimentos</dt><dd>${fmt(report.total)}</dd></div>
        ${codes.map(cbo => `<div><dt>${types[cbo]}</dt><dd>${fmt(report.totals[cbo])}</dd></div>`).join('')}
      </dl>`;
      updateAge();
      break;
    case 'registros':
      renderRecords();
      break;
    case 'relatorios':
      renderReport();
      break;
    case 'bpa':
      renderBPA();
      break;
  }
}

function syncCompetence() {
  const [year, number] = month.split('-');
  $('month').value = number;
  $('year').value = year;
  $('month-prev').disabled = month === '1900-01';
  $('month-next').disabled = month === '2100-12';
}

function selectMonth(next) {
  if (!validMonth(next)) return;
  month = next;
  syncCompetence();
  resetForm();
  render();
}

function moveMonth(offset) {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(year, number - 1 + offset, 1);
  selectMonth(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`);
}

function updateAge() {
  const year = Number(month.slice(0, 4));
  const birth = $('birth').valueAsNumber;
  const age = year - birth;
  const override = $('override').checked;
  const real = $('realage');
  const valid = Number.isInteger(birth) && age >= 0 && age <= 111;
  $('birth').min = year - 111;
  $('birth').max = year;
  $('realage-field').hidden = !override;
  real.disabled = !override;
  real.required = override;
  real.min = override && valid ? Math.max(0, age - 1) : 0;
  real.max = override && valid ? Math.min(110, age) : 110;
  const message = !valid ? 'A idade estimada usa o ano da competência.' :
    override ? `Idade real: ${real.value === '' ? 'aguardando preenchimento' : real.value + ' anos'}` :
    `Idade estimada: ${age} anos${age === 111 ? ' · informe a idade real de 110 anos para registrar' : ''}`;
  $('agebox').textContent = message;
}

function selectCode(value) {
  code = value;
  document.querySelectorAll('#specials button').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.code === code));
  });
}

function resetForm() {
  editId = null;
  editVersion = undefined;
  $('entry').reset();
  $('formtitle').textContent = 'Novo atendimento';
  $('saveentry').textContent = 'Registrar atendimento';
  $('cancel').hidden = true;
  $('entrymsg').hidden = true;
  selectCode(code);
  updateAge();
}

function renderRecords() {
  const filter = $('recordfilter').value;
  const list = competence().list.filter(row => filter === 'all' || row.code === filter);
  $('recordcount').textContent = `${fmt(list.length)} lançamento(s) · ${fmt(sum(list))} atendimento(s)`;
  if (!list.length) {
    $('recordtable').innerHTML = empty('Nenhum registro nesta competência.', 'list');
    return;
  }
  $('recordtable').innerHTML = `<table class="records" role="table">
    <thead role="rowgroup"><tr role="row">${['Especialidade', 'Nascimento', 'Idade', 'Qtd.', 'Ações'].map(label =>
      `<th scope="col" role="columnheader">${label}</th>`).join('')}</tr></thead>
    <tbody role="rowgroup">${[...list].reverse().map(row => `<tr role="row">
      <td role="cell">${types[row.code]}</td><td role="cell"><span class="record-data" aria-hidden="true">Nascimento</span>${row.birth}</td>
      <td role="cell"><span class="record-data" aria-hidden="true">Idade</span>${row.age}${row.estimated ? ' *' : ''}</td>
      <td role="cell"><span class="record-data" aria-hidden="true">Qtd.</span>${fmt(row.qty)}</td>
      <td role="cell"><div class="record-actions"><button type="button" class="secondary" data-edit="${esc(row.id)}">Editar</button>
      <button type="button" class="danger" data-del="${esc(row.id)}">Excluir</button></div></td></tr>`).join('')}</tbody></table>
    ${list.some(row => row.estimated) ? '<p class="muted estimated-note">* Idade estimada pelo ano de nascimento.</p>' : ''}`;
}

function editRecord(row) {
  editId = row.id;
  editVersion = JSON.stringify(row);
  selectCode(row.code);
  $('birth').value = row.birth;
  $('qty').value = row.qty;
  $('override').checked = !row.estimated;
  $('realage').value = row.estimated ? '' : row.age;
  $('formtitle').textContent = 'Editar atendimento';
  $('saveentry').textContent = 'Salvar alteração';
  $('cancel').hidden = false;
  $('entrymsg').hidden = true;
  go('lancar');
}

async function saveEntry(event) {
  event.preventDefault();
  if (saving) return;
  const editing = editId !== null;
  const previous = state.rows.find(row => row.id === editId);
  if (editing && JSON.stringify(previous) !== editVersion) {
    showError('O registro mudou em outra aba. Abra novamente a lista de registros antes de editar.');
    resetForm();
    return;
  }
  const birth = $('birth').valueAsNumber;
  const estimate = Number(month.slice(0, 4)) - birth;
  const estimated = !$('override').checked;
  const qty = $('qty').value === '' && !$('qty').validity.badInput ? 1 : $('qty').valueAsNumber;
  const row = {
    id: editId ?? (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`),
    month, code, birth, age: estimated ? estimate : $('realage').valueAsNumber, estimated, qty,
    proc: previous?.proc ?? state.settings.proc
  };
  if (!validRow(row) || (!estimated && row.age !== estimate && row.age !== estimate - 1)) {
    $('entrymsg').textContent = 'Confira o ano de nascimento e a idade (0 a 110 anos).';
    $('entrymsg').hidden = false;
    return;
  }
  saving = true;
  $('saveentry').disabled = true;
  try {
    const nextRows = editing ? state.rows.map(item => item.id === editId ? row : item) : [...state.rows, row];
    if (await persist({...state, rows: nextRows})) {
      resetForm();
      render();
      announce(editing ? 'Registro atualizado.' : `${fmt(qty)} atendimento(s) registrado(s).`);
      if (tab === 'lancar') $('birth').focus();
    }
  } finally {
    saving = false;
    $('saveentry').disabled = false;
  }
}

function renderBPA() {
  const filter = $('bpafilter').value;
  const data = competence();
  if (bpa.data === data && bpa.filter === filter) return;
  const list = data.list.filter(row => filter === 'all' || row.code === filter);
  const pages = paginated(list);
  const estimated = sum(list.filter(row => row.estimated));
  const warnings = [];
  if (estimated) warnings.push(`${fmt(estimated)} atendimento(s) com idade estimada. Confira as idades antes da emissão oficial.`);
  if (pages.length > 999) warnings.push('O formulário aceita até 999 folhas. Selecione uma especialidade para reduzir o volume.');
  bpa = {data, filter, pages, estimated};
  $('bpastats').textContent = `${monthLabel()} · ${fmt(sum(list))} atendimento(s) · ${fmt(pages.length)} folha(s)`;
  $('bpawarning').innerHTML = warnings.map(text => `<p class="notice">${text}</p>`).join('');
  $('preview').innerHTML = pages.slice(0, 999).map(pageSVG).join('');
  $('printbpa').disabled = $('pdfbpa').disabled = $('word').disabled = pages.length > 999;
}

function fillSettings() {
  for (const field of Object.keys(defaults)) $(field).value = state.settings[field];
}

$('month').innerHTML = MONTHS.map((label, i) => `<option value="${String(i + 1).padStart(2, '0')}">${label}</option>`).join('');
$('year').innerHTML = Array.from({length: 201}, (_, i) => `<option>${1900 + i}</option>`).join('');
syncCompetence();
resetForm();
refreshStorageView();

document.addEventListener('click', event => {
  const button = event.target.closest('[data-go], [data-tab]');
  if (button) go(button.dataset.go || button.dataset.tab);
});
$('specials').addEventListener('click', event => {
  const button = event.target.closest('[data-code]');
  if (button) selectCode(button.dataset.code);
});
for (const id of ['month', 'year']) $(id).addEventListener('change', () => selectMonth(`${$('year').value}-${$('month').value}`));
$('month-prev').onclick = () => moveMonth(-1);
$('month-next').onclick = () => moveMonth(1);
for (const id of ['birth', 'realage', 'override']) $(id).addEventListener('input', updateAge);
$('entry').onsubmit = saveEntry;
$('cancel').onclick = () => { resetForm(); $('birth').focus(); };
$('recordfilter').onchange = renderRecords;
$('recordtable').onclick = async event => {
  const button = event.target.closest('button[data-edit], button[data-del]');
  if (!button) return;
  const id = button.dataset.edit ?? button.dataset.del;
  const row = state.rows.find(item => item.id === id);
  if (!row) return;
  if (button.hasAttribute('data-edit')) {
    editRecord(row);
  } else if (confirm('Excluir este lançamento? Esta ação é definitiva.') &&
    await persist({...state, rows: state.rows.filter(item => item.id !== id)})) {
    if (editId === id) resetForm();
    render();
    $('heading').focus();
    announce('Registro excluído.');
  }
};

$('bpafilter').onchange = renderBPA;
$('zoom').onclick = () => {
  const expanded = $('preview').classList.toggle('zoomed');
  $('zoom').setAttribute('aria-pressed', String(expanded));
  $('zoom').textContent = expanded ? 'Ajustar à tela' : 'Ampliar folhas';
};
function exportBpaDocument() {
  if (bpa.estimated && !confirm('Há idades estimadas. Deseja gerar o PDF mesmo assim?')) return;
  const html = $('preview').innerHTML;
  return exportPDF(`BPA-C_${month}_${bpa.filter}.pdf`, () => bpaPDF(html));
}
$('pdfbpa').onclick = exportBpaDocument;
$('printbpa').onclick = async () => {
  if (navigator.standalone === true) return exportBpaDocument();
  if (bpa.estimated && !confirm('Há idades estimadas. Deseja imprimir mesmo assim?')) return;
  const html = $('preview').innerHTML;
  try {
    await formImageReady();
    printHTML(html);
  } catch {
    showError('Não foi possível carregar o formulário para impressão. Reabra o aplicativo online e tente novamente.');
  }
};
$('word').onclick = async () => {
  if (bpa.estimated && !confirm('Há idades estimadas. Deseja baixar o Word mesmo assim?')) return;
  const {pages, filter} = bpa;
  const selectedMonth = month;
  const settings = state.settings;
  $('word').disabled = true;
  $('word').textContent = 'Preparando Word…';
  try {
    await loadWordTemplate();
    download(`BPA-C_${selectedMonth}_${filter}.docx`, wordBlob(pages, settings, selectedMonth));
    announce('Documento preparado.');
  } catch {
    showError('Não foi possível gerar o Word. Tente novamente com o aplicativo online.');
  } finally {
    $('word').textContent = 'Baixar Word (.docx)';
    $('word').disabled = bpa.pages.length > 999;
  }
};
$('reportfilter').onchange = renderReport;
function exportMonthlyDocument() {
  const {data, series, filter} = monthlyReport();
  const period = monthLabel();
  const suffix = filter === 'all' ? '' : `_${filter}`;
  return exportPDF(`Producao_${month}${suffix}.pdf`, () => reportPDF(data, period, series));
}
$('pdfreport').onclick = exportMonthlyDocument;
$('printreport').onclick = () => {
  if (navigator.standalone === true) return exportMonthlyDocument();
  const {data, series} = monthlyReport();
  printHTML(reportPrint(data, monthLabel(), series));
};
$('csv').onclick = () => {
  const {data, series, filter} = monthlyReport();
  const suffix = filter === 'all' ? '' : `_${filter}`;
  download(`Producao_${month}${suffix}.csv`, new Blob([csvReport(data, month, series)], {type: 'text/csv;charset=utf-8'}));
};

$('settings').onsubmit = async event => {
  event.preventDefault();
  const settings = {
    facility: $('facility').value.trim(), cnes: $('cnes').value.trim(),
    uf: $('uf').value.trim().toUpperCase(), proc: $('proc').value.trim()
  };
  if (!validSetting(settings)) return showError('Confira os dados do estabelecimento.');
  if (await persist({...state, settings})) {
    fillSettings();
    render();
    announce('Configurações salvas.');
  }
};
$('backup').onclick = () => download(`Producao_BPA-C_backup_${currentMonth}.json`,
  new Blob([JSON.stringify(state, null, 2)], {type: 'application/json'}));
$('restorebtn').onclick = () => $('restore').click();
$('restore').onchange = async () => {
  const [file] = $('restore').files;
  if (!file) return;
  try {
    const restored = JSON.parse(await file.text());
    if (!validState(restored)) throw new Error('Formato inválido ou dados incompatíveis.');
    if (confirm(`Restaurar ${fmt(restored.rows.length)} lançamento(s)? Os dados locais atuais serão substituídos.`) &&
      await persist(restored, true)) {
      resetForm();
      refreshStorageView();
      announce('Backup restaurado.');
    }
  } catch (error) {
    showError(`Não foi possível restaurar o backup. ${error instanceof SyntaxError ? 'O arquivo não é um JSON válido.' : error.message}`);
  } finally {
    $('restore').value = '';
  }
};
$('clear').onclick = async () => {
  if (confirm('Apagar todos os registros de todos os meses neste navegador? Use um backup para recuperar os dados.') &&
    await persist({...state, rows: []})) {
    resetForm();
    render();
    announce('Registros apagados.');
  }
};

window.addEventListener('storage', event => {
  if (event.storageArea !== localStorage || (event.key !== KEY && event.key !== null)) return;
  readStorage();
  refreshStorageView();
  announce('O armazenamento local foi atualizado em outra aba.');
});
