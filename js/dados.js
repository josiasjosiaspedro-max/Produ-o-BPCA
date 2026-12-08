'use strict';

const types = {'225133': 'Psiquiatria', '225112': 'Neuropediatria'};
const codes = ['225133', '225112'];
const defaults = {
  facility: 'NÚCLEO DE SAÚDE MENTAL DE SÃO CAITANO',
  cnes: '3048268',
  uf: 'PE',
  proc: '0301010072'
};
const KEY = 'producao-bpac-v1';
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

function validMonth(value) {
  return typeof value === 'string' && /^(19\d\d|20\d\d|2100)-(0[1-9]|1[0-2])$/.test(value);
}

function validSetting(settings) {
  return settings && typeof settings.facility === 'string' && settings.facility.trim().length > 0 &&
    settings.facility.length <= 85 && /^\d{7}$/.test(settings.cnes) &&
    /^[A-Z]{2}$/.test(settings.uf) && /^\d{10}$/.test(settings.proc);
}

function validRow(row) {
  if (!row || typeof row.id !== 'string' || !codes.includes(row.code) || !validMonth(row.month)) return false;
  const gap = Number(row.month.slice(0, 4)) - row.birth;
  return Number.isInteger(row.birth) && gap >= 0 && gap <= 111 &&
    Number.isInteger(row.age) && row.age >= 0 && row.age <= 110 &&
    Number.isInteger(row.qty) && row.qty >= 1 && row.qty <= 99999 &&
    typeof row.estimated === 'boolean' && /^\d{10}$/.test(row.proc);
}

function validState(value) {
  return value && value.version === 1 && validSetting(value.settings) &&
    Array.isArray(value.rows) && value.rows.every(validRow) &&
    new Set(value.rows.map(row => row.id)).size === value.rows.length;
}

let state = {version: 1, settings: {...defaults}, rows: []};
let storageIssue = false;
let snapshot;

function readStorage() {
  storageIssue = false;
  try {
    snapshot = localStorage.getItem(KEY);
    const value = snapshot === null
      ? {version: 1, settings: {...defaults}, rows: []}
      : JSON.parse(snapshot);
    if (!validState(value)) throw new Error('Dados locais inválidos.');
    state = value;
  } catch {
    storageIssue = true;
  }
}

async function persist(next, restore = false) {
  const expected = snapshot;
  const write = () => {
    const raw = localStorage.getItem(KEY);
    if (raw !== expected) {
      readStorage();
      refreshStorageView();
      throw new Error('Os dados mudaram em outra aba. Confira os dados atualizados antes de tentar novamente.');
    }
    if (storageIssue && !restore) {
      throw new Error('Os dados locais estão ilegíveis. Restaure um backup em Configurações.');
    }
    const encoded = JSON.stringify(next);
    localStorage.setItem(KEY, encoded);
    snapshot = encoded;
    state = next;
    storageIssue = false;
    return true;
  };

  try {
    return await (navigator.locks ? navigator.locks.request(KEY, write) : write());
  } catch (error) {
    showError(error.name === 'Error' ? error.message :
      'Não foi possível salvar no navegador. Verifique o espaço e as permissões de armazenamento.');
    return false;
  }
}

const sum = list => list.reduce((total, row) => total + row.qty, 0);

function grouped(list) {
  const groups = new Map();
  for (const row of list) {
    const key = [row.proc, row.code, row.age].join('|');
    if (!groups.has(key)) groups.set(key, {proc: row.proc, code: row.code, age: row.age, qty: 0});
    groups.get(key).qty += row.qty;
  }
  return [...groups.values()].sort((a, b) => codes.indexOf(a.code) - codes.indexOf(b.code) ||
    a.age - b.age || String(a.proc).localeCompare(String(b.proc)));
}

function summarize(list) {
  const ages = new Map();
  const totals = {'225133': 0, '225112': 0};
  for (const row of list) {
    if (!ages.has(row.age)) ages.set(row.age, {age: row.age, '225133': 0, '225112': 0});
    ages.get(row.age)[row.code] += row.qty;
    totals[row.code] += row.qty;
  }
  return {ages: [...ages.values()].sort((a, b) => a.age - b.age), totals, total: totals['225133'] + totals['225112']};
}
readStorage();
