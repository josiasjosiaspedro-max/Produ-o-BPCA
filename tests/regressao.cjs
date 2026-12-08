const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {createServer} = require('node:http');
const {chromium} = require(process.env.BPAC_PLAYWRIGHT || 'playwright');
const original = path.resolve(process.argv[2]);
const out = path.resolve(process.argv[3]);
const candidate = path.resolve(__dirname, '..');
const key = 'producao-bpac-v1';
const fixture = {
  version: 1,
  settings: {facility: 'UNIDADE FICTÍCIA & A', cnes: '0000001', uf: 'PE', proc: '0301010072'},
  rows: Array.from({length: 24}, (_, i) => ({
    id: `dados-ficticios-${i}`, month: '2025-04', code: i % 2 ? '225112' : '225133',
    birth: 2025 - i, age: i, estimated: i === 5, qty: i + 1, proc: '0301010072'
  }))
};
fixture.rows.push(
  {...fixture.rows[2], id: 'outro-procedimento', proc: '0301010001', qty: 6},
  {...fixture.rows[2], id: 'limite-quadrícula', qty: 99999},
  {...fixture.rows[1], id: 'competencia-anterior', month: '2025-03', qty: 42}
);

let revision = 'original';
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json'
};
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  let [, scope, ...parts] = url.pathname.split('/');
  const root = scope === 'original' || (scope === 'upgrade' && revision !== 'candidate') ? original : candidate;
  const name = parts.join('/') || 'index.html';
  try {
    const file = scope === 'upgrade' && revision === 'rollback' && name === 'sw.js' ?
      path.join(candidate, 'docs/sw-restauracao.js') : path.join(root, name);
    const data = await fs.readFile(file);
    response.writeHead(200, {'Content-Type': contentTypes[path.extname(name)], 'Cache-Control': 'no-store'});
    response.end(data);
  } catch {
    response.writeHead(404).end();
  }
});
const stored = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const nav = (page, tab) => page.locator(tab === 'config' ?
  '[data-go=config], #nav [data-tab=config]' : `#nav [data-tab=${tab}]`).click();
const log = message => console.log(`OK · ${message}`);

async function selectMonth(page, period, legacy = false) {
  if (legacy) {
    await page.locator('#month').fill(period);
    await page.locator('#month').dispatchEvent('change');
  } else {
    await page.locator('#year').selectOption(period.slice(0, 4));
    await page.locator('#month').selectOption(period.slice(5));
  }
}

async function download(page, selector, filename) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator(selector).click()]);
  await file.saveAs(path.join(out, filename));
  return fs.readFile(path.join(out, filename));
}

async function print(page, selector, filename) {
  await page.evaluate(() => { window.print = () => { window.printCalls = (window.printCalls || 0) + 1; }; });
  const before = await page.evaluate(() => window.printCalls || 0);
  await page.locator(selector).click();
  await page.waitForFunction(count => window.printCalls === count + 1, before);
  const result = await page.pdf({path: path.join(out, filename), preferCSSPageSize: true, printBackground: true});
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  assert.equal(await page.locator('#printarea').innerHTML(), '');
  return result;
}

async function context(browser, options = {}) {
  const result = await browser.newContext({acceptDownloads: true, ...options});
  const errors = [];
  result.on('page', page => {
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
  });
  return [result, errors];
}

async function operation(browser, base) {
  const [ctx, errors] = await context(browser, {viewport: {width: 390, height: 844}, isMobile: true, deviceScaleFactor: 1, hasTouch: true});
  const page = await ctx.newPage();
  await page.goto(base + '/v12/');
  await selectMonth(page, '2025-04');
  await nav(page, 'lancar');
  await page.locator('#birth').fill('2000');
  assert.match(await page.locator('#agebox').innerText(), /25 anos/);
  await page.locator('#qty').fill('');
  await page.locator('#entry').evaluate(form => { form.requestSubmit(); form.requestSubmit(); });
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k))?.rows.length === 1, key);
  let data = await stored(page);
  assert.deepEqual(data.rows.map(({code, qty, age, estimated}) => [code, qty, age, estimated]), [['225133', 1, 25, true]]);
  assert.equal(await page.locator('#birth').inputValue(), '');
  assert.equal(await page.locator('#birth').evaluate(node => node === document.activeElement), true);
  await page.locator('[data-code="225112"]').click();
  await page.locator('#birth').fill('2010');
  await page.locator('#override').check();
  await page.locator('#realage').fill('14');
  await page.locator('#qty').fill('3');
  await page.locator('#saveentry').click();
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).rows.length === 2, key);
  assert.equal(await page.locator('[data-code="225112"]').getAttribute('aria-pressed'), 'true');
  data = await stored(page);
  assert.deepEqual(data.rows.map(({code, qty, age, estimated}) => [code, qty, age, estimated]), [
    ['225133', 1, 25, true], ['225112', 3, 14, false]
  ]);
  // A deliberate second entry with identical fields must still be accepted.
  await page.locator('#birth').fill('2010');
  await page.locator('#override').check();
  await page.locator('#realage').fill('14');
  await page.locator('#qty').fill('3');
  await page.locator('#saveentry').click();
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).rows.length === 3, key);

  await nav(page, 'registros');
  assert.match(await page.locator('#recordtable').innerText(), /25 \*/);
  await page.locator('#recordfilter').selectOption('225112');
  assert.equal(await page.locator('[data-edit]').count(), 2);
  await page.locator('[data-edit]').first().click();
  await page.locator('#qty').fill('5');
  await page.locator('#saveentry').click();
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).rows.at(-1).qty === 5, key);
  await nav(page, 'registros');
  await page.locator('[data-del]').last().click();
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).rows.length === 2, key);
  assert.match(await page.locator('#recordcount').innerText(), /5 atendimento/);
  await nav(page, 'inicio');
  assert.deepEqual(await page.locator('#metrics strong').allTextContents(), ['6', '1', '5']);
  assert.equal(await page.locator('#homechart rect').count(), 4);
  await nav(page, 'relatorios');
  assert.deepEqual(await page.locator('#reporttable tfoot td').allTextContents(), ['1', '5', '6']);
  for (const [cbo, name, age, qty] of [['225133', 'Psiquiatria', 25, 1], ['225112', 'Neuropediatria', 14, 5]]) {
    await page.locator('#reportfilter').selectOption(cbo);
    assert.deepEqual(await page.locator('#reportmetrics strong').allTextContents(), [String(qty)]);
    assert.deepEqual(await page.locator('#reporttable thead th').allTextContents(), ['Idade', name]);
    assert.deepEqual(await page.locator('#reporttable tbody th').allTextContents(), [`${age} anos`]);
    assert.deepEqual(await page.locator('#reporttable tfoot td').allTextContents(), [String(qty)]);
    assert.deepEqual(await page.locator('#reportchart rect title').allTextContents(), [`${age} anos · ${name}: ${qty}`]);
    const csv = await download(page, '#csv', `relatorio-${cbo}.csv`);
    assert.equal(csv.toString(), `\uFEFFCompetência;Idade;${name}\r\n2025-04;${age};${qty}`);
    await print(page, '#printreport', `relatorio-${cbo}.pdf`);
    const pdf = await download(page, '#pdfreport', `relatorio-baixado-${cbo}.pdf`);
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  }
  await page.locator('#month-prev').click();
  assert.equal(await page.locator('#reportfilter').inputValue(), '225112');
  assert.match(await page.locator('#reportchart').innerText(), /Nenhum atendimento/);
  assert.deepEqual(await page.locator('#reportmetrics strong').allTextContents(), ['0']);
  await page.locator('#month-next').click();
  await page.locator('#reportfilter').selectOption('all');
  assert.deepEqual(await page.locator('#reporttable tfoot td').allTextContents(), ['1', '5', '6']);
  log('relatórios mensais por especialidade · total, gráfico, tabela, CSV, impressão e competência sem dados');
  await nav(page, 'bpa');
  assert.match(await page.locator('#bpastats').innerText(), /6 atendimento/);
  const bpaPDF = await download(page, '#pdfbpa', 'bpa-baixado.pdf');
  assert.equal(bpaPDF.subarray(0, 5).toString(), '%PDF-');
  await page.locator('#month-prev').click();
  assert.match(await page.locator('#bpastats').innerText(), /Março de 2025 · 0 atendimento/);
  await page.locator('#month-next').click();
  assert.match(await page.locator('#bpastats').innerText(), /Abril de 2025 · 6 atendimento/);

  await nav(page, 'lancar');
  await page.locator('#birth').fill('2026');
  assert.equal(await page.locator('#birth').evaluate(input => input.validity.rangeOverflow), true);
  await page.locator('#saveentry').click();
  await page.locator('#birth').fill('1900');
  assert.equal(await page.locator('#birth').evaluate(input => input.validity.rangeUnderflow), true);
  await page.locator('#birth').fill('1914');
  await page.locator('#saveentry').click();
  assert.match(await page.locator('#entrymsg').innerText(), /0 a 110/);
  await page.locator('#birth').fill('2000');
  await page.locator('#qty').fill('0');
  assert.equal(await page.locator('#qty').evaluate(input => input.validity.rangeUnderflow), true);
  await page.locator('#saveentry').click();
  assert.equal((await stored(page)).rows.length, 2);

  await nav(page, 'config');
  const backup = await download(page, '#backup', 'operacao-backup-ficticio.json');
  assert.deepEqual(JSON.parse(backup), await stored(page));
  await page.locator('#clear').click();
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).rows.length === 0, key);
  await page.locator('#restore').setInputFiles({name: 'invalido.json', mimeType: 'application/json', buffer: Buffer.from('{"version":9}')});
  await page.waitForFunction(() => document.querySelector('#restore').value === '');
  assert.equal((await stored(page)).rows.length, 0);
  await page.locator('#restore').setInputFiles({name: 'backup.json', mimeType: 'application/json', buffer: backup});
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).rows.length === 2, key);
  assert.deepEqual(await stored(page), JSON.parse(backup));
  assert.deepEqual(errors, []);
  await ctx.close();
  log('cadastro, CBOs, feedback, foco, idade real e estimada, quantidades, duplicidade, edição, exclusão, filtros, competência, atualizações e backup');
}

async function compare(browser, base) {
  const references = {};
  for (const legacy of [true, false]) {
    const [ctx, errors] = await context(browser, {viewport: {width: 1440, height: 900}});
    const version = legacy ? 'original' : 'v12';
    const page = await ctx.newPage();
    await page.goto(`${base}/${version}/`);
    if (legacy) {
      await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [key, fixture]);
      await page.reload();
    } else {
      await nav(page, 'config');
      await page.locator('#restore').setInputFiles(path.join(out, 'original-backup.json'));
      await page.waitForFunction(k => Boolean(localStorage.getItem(k)), key);
      assert.deepEqual(await stored(page), fixture);
    }
    await nav(page, 'inicio');
    await selectMonth(page, '2025-04', legacy);
    const totals = await page.locator('#metrics strong').allTextContents();
    const bars = await page.locator('#homechart svg rect title').allTextContents();
    assert.equal(bars.length, 48);
    if (!legacy) await page.locator('#toast').evaluate(node => { node.textContent = ''; });
    await page.screenshot({path: path.join(out, `${version}-painel.png`), fullPage: true});
    await nav(page, 'relatorios');
    const grid = await page.locator('#reporttable table tr').evaluateAll(rows => rows.map(row =>
      [...row.cells].map(cell => cell.textContent)));
    const csv = await download(page, '#csv', `${version}.csv`);
    await print(page, '#printreport', `${version}-relatorio.pdf`);
    if (legacy) Object.assign(references, {totals, bars, grid, csv});
    else {
      assert.deepEqual(totals, references.totals);
      assert.deepEqual(bars.map(value => value.replaceAll('.', '')), references.bars);
      assert.deepEqual(grid, references.grid);
      assert.deepEqual(csv, references.csv);
    }
    await nav(page, 'bpa');
    for (const filter of ['all', '225133', '225112']) {
      await page.locator('#bpafilter').selectOption(filter);
      const expectedPages = filter === 'all' ? 2 : 1;
      assert.equal(await page.locator('#preview .sheet').count(), expectedPages);
      const pages = await page.locator('#preview .sheet').evaluateAll(sheets =>
        sheets.map(sheet => [...sheet.querySelectorAll('text')].map(text => text.outerHTML)));
      if (legacy) references[filter] = pages;
      else assert.deepEqual(pages, references[filter]);
      const word = await download(page, '#word', `${version}-${filter}.docx`);
      if (!legacy) assert.deepEqual(word, await fs.readFile(path.join(out, `original-${filter}.docx`)));
      const pdfName = filter === 'all' ? 'bpa' : `bpa-${filter}`;
      await print(page, '#printbpa', `${version}-${pdfName}.pdf`);
    }
    await selectMonth(page, '2025-03', legacy);
    await nav(page, 'inicio');
    assert.deepEqual(await page.locator('#metrics strong').allTextContents(), ['42', '0', '42']);
    if (legacy) {
      await nav(page, 'config');
      assert.deepEqual(JSON.parse(await download(page, '#backup', 'original-backup.json')), fixture);
    } else {
      await page.locator('#toast').evaluate(node => { node.textContent = ''; });
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({width, height: 900});
        for (const panel of ['inicio', 'lancar', 'registros', 'relatorios', 'bpa', 'config']) {
          await nav(page, panel);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}px ${panel}`);
          if (width === 390 && ['inicio', 'lancar', 'registros'].includes(panel)) {
            if (panel === 'inicio') await selectMonth(page, '2025-04');
            await page.screenshot({path: path.join(out, `v12-mobile-${panel}.png`), fullPage: panel !== 'registros'});
          }
        }
      }
      await nav(page, 'registros');
      const second = await ctx.newPage();
      await second.goto(`${base}/v12/`);
      await nav(second, 'config');
      await second.locator('#clear').click();
      await page.waitForFunction(() => document.querySelector('#recordcount').textContent.startsWith('0'));
      assert.equal((await stored(page)).rows.length, 0);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  log('comparação v1.1 × v1.2 · gráficos, tabelas, CSV, Word binariamente idêntico, dígitos e posições do BPA-C completo e por especialidade');
  log('responsividade em 4 larguras e atualização em outra aba');
}

async function upgrade(base) {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'bpac-pwa-'));
  const ctx = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.BPAC_CHROMIUM || '/usr/bin/chromium',
    args: ['--no-sandbox'], acceptDownloads: true
  });
  try {
    await testUpdate(ctx, base);
  } finally {
    await ctx.close();
    await fs.rm(profile, {recursive: true, force: true});
  }
}

async function installedPDF(browser, base) {
  const [ctx, errors] = await context(browser, {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', {value: true});
    navigator.canShare = ({files}) => files[0]?.type === 'application/pdf';
    navigator.share = async ({files: [file]}) => {
      window.sharedPDF = {name: file.name, header: await file.slice(0, 5).text()};
    };
    window.print = () => { throw new Error('Impressão do navegador indisponível no modo instalado.'); };
  });
  const page = await ctx.newPage();
  await page.goto(base + '/v12/');
  await selectMonth(page, '2025-04');
  await nav(page, 'relatorios');
  await page.locator('#reportfilter').selectOption('225112');
  await page.locator('#printreport').click();
  await page.locator('#pdfdialog').waitFor({state: 'visible'});
  await page.locator('#sharepdf').click();
  await page.locator('#pdfdialog').waitFor({state: 'hidden'});
  assert.deepEqual(await page.evaluate(() => window.sharedPDF), {name: 'Producao_2025-04_225112.pdf', header: '%PDF-'});
  await nav(page, 'bpa');
  await page.locator('#printbpa').click();
  await page.locator('#pdfdialog').waitFor({state: 'visible'});
  const pdf = await download(page, '#savepdf', 'bpa-modo-instalado.pdf');
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  await page.getByRole('button', {name: 'Fechar', exact: true}).click();
  assert.deepEqual(errors, []);
  await ctx.close();
  log('modo instalado simulado: impressão abre compartilhamento e oferece download de PDF');
}

async function testUpdate(ctx, base) {
  const errors = [];
  const page = ctx.pages()[0];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  await page.goto(base + '/upgrade/');
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [key, fixture]);
  await page.reload();
  revision = 'candidate';
  await page.reload();
  await page.waitForSelector('#home-period');
  await nav(page, 'config');
  await page.waitForSelector('#updateapp', {state: 'visible'});
  await Promise.all([page.waitForEvent('load'), page.locator('#updateapp').click()]);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  assert.deepEqual(await stored(page), fixture);
  const session = await ctx.newCDPSession(page);
  const manifest = await session.send('Page.getAppManifest');
  assert.match(manifest.data, /"display": "standalone"/);
  assert.match(manifest.data, /icon-192.png/);
  const install = await session.send('Page.getInstallabilityErrors');
  assert.deepEqual(install.installabilityErrors, []);
  const {appId: manifestId} = await session.send('Page.getAppId');
  try {
    const cdp = await ctx.browser().newBrowserCDPSession();
    await cdp.send('PWA.install', {manifestId, installUrlOrBundleUrl: base + '/upgrade/index.html'});
    await cdp.send('PWA.launch', {manifestId});
    await cdp.send('PWA.uninstall', {manifestId});
    log('instalação, lançamento e desinstalação PWA em Chromium via CDP');
  } catch (error) {
    console.log(`PENDENTE · instalação nativa: ${error.message}`);
  }
  await ctx.setOffline(true);
  await page.reload();
  assert.deepEqual(await stored(page), fixture);
  await selectMonth(page, '2025-04');
  await nav(page, 'relatorios');
  await page.locator('#reportfilter').selectOption('225112');
  assert.deepEqual(await page.locator('#reporttable thead th').allTextContents(), ['Idade', 'Neuropediatria']);
  assert.deepEqual(await page.locator('#reportmetrics strong').allTextContents(), ['156']);
  const pdf = await download(page, '#pdfreport', 'offline-relatorio.pdf');
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  await nav(page, 'bpa');
  assert.equal(await page.locator('#preview .sheet').count(), 2);
  await print(page, '#printbpa', 'offline-bpa.pdf');
  assert.deepEqual(await download(page, '#word', 'offline-bpa.docx'),
    await fs.readFile(path.join(out, 'v12-all.docx')));
  assert.deepEqual(errors, []);
  log('update v1.1 → v1.2 na mesma origem, cache offline, PDF e Word offline, manifesto e elegibilidade PWA em Chromium');
  await ctx.setOffline(false);
  revision = 'rollback';
  await page.evaluate(async () => {
    const changed = new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, {once: true}));
    await (await navigator.serviceWorker.getRegistration()).update();
    await changed;
  });
  await ctx.setOffline(true);
  await page.reload();
  assert.match(await page.locator('footer').innerText(), /versão 1.1/);
  assert.deepEqual(await stored(page), fixture);
  assert.deepEqual(errors, []);
  log('restauração da v1.1 na mesma origem, inclusive offline e com armazenamento preservado');
}

async function integrity(browser, base) {
  const [ctx, errors] = await context(browser);
  const page = await ctx.newPage();
  await page.goto(base + '/v12/');
  await page.evaluate(k => localStorage.setItem(k, 'registro-corrompido-ficticio'), key);
  await page.reload();
  assert.equal(await page.locator('#storage-warning').isVisible(), true);
  await nav(page, 'lancar');
  await page.locator('#birth').fill('2000');
  await page.locator('#saveentry').click();
  assert.equal(await page.evaluate(k => localStorage.getItem(k), key), 'registro-corrompido-ficticio');
  await nav(page, 'config');
  await page.locator('#restore').setInputFiles(path.join(out, 'original-backup.json'));
  await page.waitForFunction(k => localStorage.getItem(k).startsWith('{'), key);
  assert.deepEqual(await stored(page), fixture);

  await nav(page, 'lancar');
  await page.locator('#birth').fill('2000');
  await page.evaluate(() => {
    window.setItemOriginal = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('Limite fictício', 'QuotaExceededError'); };
  });
  await page.locator('#saveentry').click();
  await page.waitForFunction(() => !document.querySelector('#saveentry').disabled);
  assert.deepEqual(await stored(page), fixture);
  assert.equal(await page.locator('#birth').inputValue(), '2000');
  await page.evaluate(() => { Storage.prototype.setItem = window.setItemOriginal; });
  const tabs = [page, await ctx.newPage()];
  await tabs[1].goto(base + '/v12/');
  for (const tab of tabs) {
    await nav(tab, 'lancar');
    await selectMonth(tab, '2025-04');
    await tab.locator('#birth').fill('2000');
  }
  // Suspend writes so both pages submit using the same snapshot.
  await page.evaluate(k => {
    navigator.locks.request(k, () => new Promise(resolve => { window.releaseWriteLock = resolve; }));
  }, key);
  await page.waitForFunction(() => Boolean(window.releaseWriteLock));
  await Promise.all(tabs.map(tab => tab.locator('#saveentry').click()));
  await page.evaluate(() => window.releaseWriteLock());
  await page.waitForFunction(([k, length]) => JSON.parse(localStorage.getItem(k)).rows.length === length + 1, [key, fixture.rows.length]);
  await tabs[1].waitForFunction(() => !document.querySelector('#saveentry').disabled);
  await page.waitForFunction(() => !document.querySelector('#saveentry').disabled);
  assert.equal((await stored(page)).rows.length, fixture.rows.length + 1);
  assert.deepEqual(errors, []);
  await ctx.close();
  log('estado corrompido preservado até restauração explícita, falha de gravação e conflito entre abas tratados');
}

(async () => {
  await fs.mkdir(out, {recursive: true});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    executablePath: process.env.BPAC_CHROMIUM || '/usr/bin/chromium',
    args: ['--no-sandbox']
  });
  try {
    await operation(browser, base);
    await compare(browser, base);
    await installedPDF(browser, base);
    await upgrade(base);
    await integrity(browser, base);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => {
  console.error(error);
  server.close();
  process.exitCode = 1;
});
