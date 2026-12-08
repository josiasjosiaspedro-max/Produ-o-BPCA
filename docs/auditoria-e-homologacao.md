# Produção BPA-C · Auditoria e homologação

## Referência preservada

A auditoria inicial abrangeu os nove arquivos do commit `bbdb78eeb36fcbcf14319339964d6c147b114f7c`, incluindo os seis ícones, o manifesto, o service worker e os componentes embutidos no HTML. O HTML servido pelo GitHub Pages respondeu HTTP 200 e seu SHA-256 coincidiu com o arquivo do commit: `1758b3f8a8fefac184feff627d260c6eadf628811f55f468f2c3ddfa4d984303`. O histórico local exibe o mesmo HTML desde o primeiro commit. A cópia original foi extraída e arquivada antes da edição.

## Diagnóstico anterior à intervenção

| Prioridade | Evidência na v1.1 | Estratégia |
| --- | --- | --- |
| Alta · dados | Falha na leitura deixa estado vazio em memória e a próxima gravação pode sobrescrever o valor original. Duas abas podem gravar a partir de cópias desatualizadas. | Bloquear gravações comuns sobre estado ilegível, permitir restauração explícita e verificar a cópia persistida antes de gravar. Usar Web Locks quando disponível. |
| Alta · offline | Ativação imediata, limpeza por prefixo de origem e navegação de rede podem combinar HTML e recursos de versões diferentes, além de interferir em outra instalação. | Cache por escopo e versão, instalação atômica e atualização explícita. |
| Média · entrada | Quantidade rotulada como opcional usa `required`; o campo de idade real carece de rótulo associado. A idade estimada 111 aparece na prévia, mas o registro só aceita até 110. A competência usa `type=month` sem alternativa confiável onde o controle não é implementado. | Aplicar o padrão 1 também ao campo vazio, manter a regra histórica de idade e oferecer mês e ano em controles portáveis. |
| Média · desempenho | HTML de 2.398.796 bytes. A imagem do formulário e o modelo OOXML eram lidos no início. A imagem era duplicada no HTML de cada folha. Toda navegação remontava simultaneamente dois gráficos, duas tabelas e os registros. | Isolar os recursos de exportação, carregar por demanda, compartilhar o resumo mensal e renderizar a tela ativa. |
| Média · operação | Navegação horizontal no celular e tabela de registros com rolagem lateral. O usuário podia perder contexto e foco ao editar. Confirmação de sucesso duplicada. | Menu inferior, registros responsivos, atalhos no painel, foco no lançamento sucessivo e confirmação acessível. |
| Média · documentos | Exportações recalculavam e reconstruíam a prévia. Imprimir com muitos grupos comprimia todo o gráfico em largura A4. Um backup aceito com código de procedimento numérico podia quebrar o desempate na ordenação. | Reutilizar a prévia, paginar visualmente gráficos longos e comparar procedimentos como strings, preservando os agrupamentos. |
| Média · acessibilidade | Indicadores ativos dependiam em parte da cor, área de rolagem do gráfico sem foco, botões da tabela com 32 px e mensagens de apoio repetitivas. | Estados acessíveis, alvos de toque e foco visível, legenda e alternativa tabular. |
| Operacional | Armazenamento vinculado à origem, sem sincronização. Histórico Git e recursos embarcados incluem dados institucionais, mas nenhum backup de atendimento foi encontrado no inventário versionado. | Preservar chave e esquema, manter backups fora da distribuição e testar com dados fictícios. |

O contrato protegido é a validação histórica de idades e competências, os CBOs e procedimento padrão, a agregação por procedimento/CBO/idade, o limite de cinco dígitos por quantidade no formulário e 20 linhas por folha. A imagem, coordenadas, template Word e formalização são referências de regressão.

## Comparativo da interface

| Área | v1.1 | v1.2 |
| --- | --- | --- |
| Início | Abas horizontais, resumo e atalhos dentro de um cartão. | Menu inferior no celular e lateral no desktop. Painel destaca a competência, os três totais e os atalhos diretos para lançamento, consulta e BPA-C. |
| Registro | Especialidade por botão, confirmação duplicada e quantidade obrigatória na prática. | Seleção perceptível por cor e marca, CBO visível, teclado numérico, quantidade 1 ao deixar em branco, aviso único de salvamento e foco no nascimento. |
| Registros | Tabela que exigia rolagem lateral em telas pequenas. | Cartões compactos no celular e tabela no desktop, com filtro, quantidade, idade estimada e ações. A ordem de lançamento mais recente permanece primeiro. |
| Relatórios | Duas séries agrupadas, com fonte pequena e gráfico longo comprimido para impressão. | Séries azul e vermelho, valores sobre as colunas, escala compartilhada entre os blocos impressos de até dez idades e tabela com os mesmos dados e totais. |
| BPA-C | A imagem do formulário era duplicada como texto em cada folha. | Prévia ampliável, imagem original compartilhada pelas folhas, indicação de preparo do Word e reutilização da prévia na impressão. |
| Configurações | Aba da navegação principal. | Engrenagem no cabeçalho, atualização do app, instalação e estado do modo offline. |

As capturas `original-painel.png`, `v12-painel.png`, `v12-mobile-inicio.png`, `v12-mobile-lancar.png` e `v12-mobile-registros.png` foram produzidas no teste com dados fictícios. O valor acima de 99.999 é intencional no cenário de estresse da quadrícula.

## Arquitetura e justificativas

- Os recursos lidos para renderizar a aplicação somam 61.094 bytes de HTML, CSS e JavaScript, ante 2.398.796 bytes do HTML monolítico da v1.1. São 97,5% a menos de código e marcação na rota inicial, comparados sem compressão e sem incluir os ícones. O modelo Word de 2.182.053 bytes e a imagem do formulário são preparados em cache pelo service worker para uso offline, mas não são interpretados na inicialização da interface. Nenhum tempo de carregamento foi estimado a partir dessa redução.
- A competência é filtrada uma vez por seleção ou mudança de dados. Totais e séries são produzidos no mesmo percurso, e apenas a tela ativa é renderizada. A seleção BPA-C é paginada uma vez e serve à prévia, à impressão e ao Word.
- A chave local `producao-bpac-v1` e o esquema `version: 1` foram preservados. A leitura inválida bloqueia gravações automáticas. Erros de persistência mantêm o formulário preenchido. Web Locks e a verificação do valor persistido detectam gravações concorrentes onde a API está disponível. O fallback usa a verificação do valor e o evento `storage`, sem garantia de exclusão mútua em navegadores sem Web Locks.
- Os dois CBOs, seus nomes, o procedimento padrão 0301010072 e os códigos históricos foram preservados. A consolidação segue procedimento, CBO e idade. A idade real continua limitada à diferença entre os anos ou a um ano a menos, sempre entre 0 e 110. Nenhum campo obrigatório ou identificador de paciente foi acrescentado.
- A cópia original do formulário, as posições das quadrículas, a numeração de folhas, a soma por folha, a formalização, a assinatura e o carimbo permaneceram. Os seis ícones coincidem byte a byte. A hospedagem requer somente arquivos estáticos e não envia dados ao SIA/SUS.

## Arquivos

| Arquivo | Alteração |
| --- | --- |
| `index.html`, `app.css` | Estrutura semântica, layout responsivo, navegação, impressão e foco. |
| `js/dados.js`, `js/app.js` | Validação, persistência, agregação, navegação, formulários e registros. |
| `js/relatorios.js`, `js/bpa.js` | Gráficos, tabela, CSV, formulário BPA-C, impressão, download e Word. |
| `assets/formulario-bpa.png`, `assets/modelo-word.js` | Extração das referências originais do HTML para carregar sob demanda. |
| `manifest.webmanifest`, `sw.js`, `js/pwa.js` | Cores do manifesto, cache por escopo, instalação e atualização. |
| `tests/regressao.cjs` | Regressão automatizada sem dependências de produção. |
| `LEIA-ME.txt`, `docs/operacao.md`, `docs/sw-restauracao.js` | Instruções de operação, publicação e reversão testada. |

## Matriz de verificação

Executada em Chromium 156 para Linux com Playwright, perfis isolados e entradas fictícias. O procedimento de implantação foi simulado em servidor HTTP local com a mesma origem durante a atualização e a reversão.

| Nº | Teste | Resultado observado |
| ---: | --- | --- |
| 1 | Cadastro Psiquiatria | Gravou CBO 225133 e idade estimada. |
| 2 | Cadastro Neuropediatria | Gravou CBO 225112 e manteve a especialidade após salvar. |
| 3 | Idade automática | Ano 2000 em competência de 2025 exibiu e gravou 25. |
| 4 | Idade real | Ano 2010 em 2025 aceitou 14 como idade informada. |
| 5 | Quantidade e duplicidade | Quantidade vazia gravou 1, quantidade 3 foi preservada, duplo envio simultâneo gravou uma vez e novo lançamento idêntico foi aceito. |
| 6 | Edição | Alteração de quantidade atualizou o registro e seus totais. |
| 7 | Exclusão | Exclusão confirmada removeu o lançamento e atualizou a lista. |
| 8 | Alternância de competências | Controles anterior/próximo atualizaram a competência e a prévia. |
| 9 | Meses anteriores | Março de 2025 apresentou 42 atendimentos nas duas versões. |
| 10 | Consolidação | Fixture com dois procedimentos para o mesmo CBO/idade e quantidade acima de 99.999 gerou as mesmas quadrículas. |
| 11 | Atualização dos gráficos | Atualizou após edição/exclusão. Comparação atestou os mesmos valores e 48 colunas individuais para 24 idades. |
| 12 | Atualização das tabelas | Totais conferidos após edição/exclusão. Comparação linha a linha com a v1.1. |
| 13 | BPA-C completo | Duas folhas A4. Dígitos e posições iguais. Raster do PDF idêntico folha a folha a 144 dpi. |
| 14 | BPA-C por especialidade | Uma folha A4 para cada CBO. Dígitos, posições e raster dos dois PDFs iguais à referência. |
| 15 | Exportação Word | Três DOCX idênticos byte a byte, OOXML bem formado e processado pelo LibreOffice Writer, com paginação de duas folhas no completo e uma folha por especialidade. |
| 16 | Impressão e PDF | A ação de impressão foi disparada e a saída A4 renderizada pelo Chromium. BPA-C comparado por raster. O relatório mensal também foi renderizado em PDF. Impressora física pendente. |
| 17 | CSV | Arquivos idênticos byte a byte entre v1.1 e v1.2. |
| 18 | Backup/restauração | Exportou JSON, recusou backup inválido, confirmou exclusão e recuperou os registros. |
| 19 | Paginação acima de 20 | 25 combinações consolidadas e uma quebra adicional por limite de quantidade, distribuídas em duas folhas com a referência preservada. |
| 20 | Dados após atualizar | Estado completo idêntico antes e depois de v1.1 → v1.2. Reversão à v1.1 também preservou o estado e funcionou offline. |
| 21 | Uso offline | Aplicativo recarregado offline. Word baixado e PDF do BPA-C renderizado sem rede. |
| 22 | Instalação PWA | Manifesto elegível, instalação, lançamento e desinstalação por CDP em Chromium Linux. Android, iPhone e Edge no Windows pendentes em dispositivos reais. |
| 23 | Responsividade | Seis telas a 320, 390, 768 e 1440 px sem estouro horizontal da página. Capturas dos fluxos principais no celular. |
| 24 | Entradas inválidas | Datas fora do intervalo, idade estimada 111, quantidade zero e backup incompatível rejeitados. Testadas falha de gravação por quota simulada e gravação concorrente por duas abas. |
| 25 | Compatibilidade com backups antigos | JSON baixado pela v1.1 foi importado na v1.2 com correspondência integral de registros e configurações. |

## Limitações e riscos residuais

- Instalação e modo offline em Safari no iPhone, Chrome no Android e Edge no Windows não foram executados em seus sistemas reais. O teste Chromium usa Linux.
- O PDF foi verificado por renderização do navegador. Impressão em papel, impressão nativa no Safari e abertura no Microsoft Word não foram executadas. A leitura e paginação dos DOCX foram conferidas no LibreOffice Writer.
- O armazenamento continua local, sujeito a limpeza do navegador, perfil ou dispositivo. A origem de homologação é independente da origem oficial e deve receber exclusivamente dados fictícios.
- Foi preservado o formulário reconstruído na v1.1, com os mesmos parâmetros de preenchimento. A homologação funcional não certifica o modelo perante o SIA/SUS.
- Relatórios excepcionalmente grandes ainda são limitados pela memória do dispositivo, sobretudo o Word, que tem um corpo editável por folha. O limite existente de 999 folhas foi mantido.
