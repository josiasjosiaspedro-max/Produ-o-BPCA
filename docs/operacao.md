# Operação e reversão do Produção BPA-C

## Atualização após autorização

1. No endereço oficial, abra **Configurações → Baixar backup JSON** em cada navegador ou dispositivo que mantém produção. Confira se os arquivos existem e guarde-os em local protegido.
2. Registre a revisão publicada e preserve a cópia original `producao-bpac-v1.1.zip` do commit `bbdb78eeb36fcbcf14319339964d6c147b114f7c`.
3. Publique juntos `index.html`, `app.css`, `manifest.webmanifest`, `sw.js` e as pastas `assets/`, `icons/` e `js/` no caminho atual do GitHub Pages. Mantenha o endereço público e a origem do aplicativo. Em futuras atualizações, incremente a versão do cache em `sw.js`. Preserve o identificador e o escopo do manifesto.
4. Abra o app online. Na primeira atualização da v1.1, feche todas as janelas antigas e reabra ou use **Configurações → Atualizar aplicativo** quando aparecer. Acesse a competência usada e confira totais e um formulário antes de continuar os lançamentos.
5. O navegador mantém a chave `producao-bpac-v1` e seu esquema. A restauração manual de JSON só é necessária ao recuperar dados ou trocar de origem. A restauração substitui o conteúdo local após confirmação.

## Restaurar a v1.1

1. Baixe um backup JSON atualizado em cada navegador com produção. Feche os formulários em edição.
2. Restaure o commit de referência ou publique os arquivos originais do ZIP no mesmo endereço. No mesmo deploy, use `docs/sw-restauracao.js` como **`sw.js`** no diretório publicado. Esse worker prepara o cache da v1.1 e invalida exclusivamente as versões de cache do escopo afetado.
3. Abra o aplicativo online, aguarde a atualização e recarregue. Verifique a identificação v1.1, as competências e os totais. Teste a abertura offline depois de ativado o worker de restauração.
4. Preserve os dados do site no navegador durante o procedimento. Se o armazenamento já estiver indisponível, restaure o JSON pelo menu Configurações.

## Reproduzir os testes

Requer Node.js, Chromium e Playwright disponíveis no ambiente. As dependências de testes não fazem parte da aplicação.

```sh
unzip producao-bpac-v1.1.zip -d /tmp/bpac-referencia
node tests/regressao.cjs /tmp/bpac-referencia/producao-bpac-v1.1 /tmp/bpac-evidencias
```

`BPAC_CHROMIUM` seleciona outro executável. `BPAC_PLAYWRIGHT` seleciona um caminho de instalação alternativo para Playwright. O teste cria um servidor de loopback, perfis temporários e arquivos com dados fictícios.
