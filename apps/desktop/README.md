# FootStats Desktop

Aplicação desktop (Windows) do FootStats: partidas, detalhes do jogo, classificação,
artilharia, times, ligas e palpites. Feita com **Electron + React + TypeScript**, consumindo
a API REST do projeto (`apps/api`).

A janela segue o formato de um programa de desktop: barra de título própria (com os botões do
Windows), navegação lateral fixa, barra de status no rodapé (conexão, servidor, fonte dos dados),
telas compactas com barra de ferramentas, confirmação em caixa de diálogo nativa e
configurações numa tela própria. Por baixo, a lógica é a **mesma do site** (`apps/web/src`):
componentes, chamadas à API, validação do formulário e as telas de detalhe (partida e time).

## Como rodar

Pré-requisito: dependências do monorepo instaladas (`pnpm install` na raiz), porque a interface
vem de `apps/web`. O desktop tem instalação própria via npm, separada do workspace pnpm, para
que o deploy da API e do site não baixe o Electron.

```bash
cd apps/desktop
npm install          # baixa o Electron (~100 MB) na primeira vez
npm run dev          # abre o app com recarregamento automático da interface
```

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Desenvolvimento: Vite + Electron |
| `npm start` | Compila e abre a versão de produção |
| `npm run package` | Gera o instalador e a versão portátil em `release/` |
| `npm run package:dir` | Gera só a pasta `release/win-unpacked/` (mais rápido, para testar) |

### Qual API usar

No app: **Configurações** na barra lateral (Ctrl+,) ou clique no indicador de conexão no rodapé.

- **Servidor oficial (Render)**: dados reais do football-data.org. O plano gratuito "dorme": a
  primeira requisição pode levar até ~50 s. As correções de rodada (ver abaixo) só valem aqui
  depois que a API nova for publicada no Render.
- **Local** (`http://localhost:3000`): para a apresentação, rode a API com dados simulados
  (sempre há jogos ao vivo e agendados):

  ```powershell
  cd apps/api
  $env:DATA_SOURCE="mock"; pnpm dev
  ```

### Rodadas

A tela de Partidas mostra **uma rodada por vez**, com ◀ ▶, uma lista de todas as rodadas (datas
e situação) e o botão "Atual" (atalhos Ctrl+← e Ctrl+→). Quem decide a rodada atual é a API
(`GET /api/rounds`), pelas **datas** dos jogos: a primeira rodada que ainda não terminou. Um jogo
só aparece como "Adiado"/"Antecipado" quando foi remarcado para mais de 6 dias longe das
outras partidas da sua rodada (campo `rescheduled` da API).

## Arquitetura

```
┌───────────────────────── Processo de renderização (Chromium) ─────────────────────────┐
│  apps/web/src/pages, components   Telas e componentes (compartilhados com o site)      │
│  apps/web/src/schemas             Validação do formulário (zod)                        │
│  apps/web/src/services/api.ts     Rotas da API, tratamento de erros (ApiError)         │
│  └─ services/transport.ts  ──►  trocado no build por  src/platform/transport.ts (IPC)  │
│  src/desktop/shell, pages         Janela: barra de título, lateral, status, telas      │
└────────────────────────────────────────┬──────────────────────────────────────────────┘
                                         │ IPC (contextBridge, electron/preload.ts)
┌────────────────────────────────────────▼─────────── Processo principal (Node.js) ─────┐
│  electron/main.ts      Janela, segurança, registro dos canais IPC                     │
│  electron/menu.ts      Menu nativo e atalhos (Ctrl+1..4, Ctrl+,, Alt+←)               │
│  electron/http.ts      fetch na API REST: valida a rota, timeout, erros de rede       │
│  electron/settings.ts  Servidor da API (%APPDATA%) e simulação de falha               │
└────────────────────────────────────────┬──────────────────────────────────────────────┘
                                         │ HTTP: GET, POST, PUT, DELETE
                                API FootStats (apps/api)
```

### Decisões técnicas

- **Electron**: o grupo já domina React/TypeScript. O Electron roda essa mesma interface numa
  janela nativa e gera um `.exe` instalável.
- **Código compartilhado entre web e desktop**: as telas são as do site. O ponto de troca é
  um arquivo só, `services/transport.ts`. O `vite.config.mts` substitui esse arquivo pela
  versão desktop (`src/platform/transport.ts`) durante o build. Assim uma correção no site já
  vale para o desktop, e o desktop não duplica nenhuma tela.
- **HTTP no processo principal, não na tela**: a interface não acessa a rede (a CSP tem
  `connect-src 'none'`); ela pede por IPC. Isso evita o bloqueio de **CORS** (a API só aceita o
  domínio do site) e limita o que um código malicioso na tela conseguiria fazer.
- **Segurança do Electron**: `contextIsolation`, `sandbox` e `nodeIntegration: false`. O
  preload expõe só funções específicas, nunca o `ipcRenderer` inteiro. O processo principal
  aceita apenas rotas `/api/*` e `/health`, os métodos GET/POST/PUT/DELETE e uma lista fechada
  de cabeçalhos.
- **Erros serializáveis**: exceções perdem dados ao atravessar o IPC; o processo principal
  devolve `{ ok: false, kind }` e o transporte da interface transforma isso no mesmo
  `ApiError` que o site usa.
- **HashRouter**: o app empacotado abre `index.html` via `file://`, onde não há servidor para
  resolver rotas como `/palpites`.
- **Fontes embutidas** (`@fontsource`): no site elas vêm do Google Fonts; no desktop funcionam
  sem internet.

## Requisitos do trabalho

| Requisito | Onde está |
| --- | --- |
| 3+ telas com navegação | Partidas, detalhe da partida, Classificação/Artilharia, Time, Palpites, Ligas, Configurações; barra lateral + menu (Ctrl+1..4, Alt+←) |
| 3+ interações | Seleção de rodada, busca de time (Ctrl+F), filtro por status, troca de liga, edição e exclusão de palpite com confirmação nativa, botão Atualizar |
| Formulário 5+ campos | Nome, e-mail, partida, gols mandante, gols visitante, comentário (`apps/web/src/components/predictions/PredictionForm.tsx`) |
| Validação + 2 regras | Obrigatórios; nome 2–60; formato do e-mail (+ sugestão "gmial → gmail"); gols 0–20; comentário ≤ 280 (`apps/web/src/schemas/prediction.ts`) |
| GET + 2 outras | `GET /api/matches`, `/standings`, `/teams/:id`, `/scorers`, `/predictions`; `POST`, `PUT`, `DELETE /api/predictions` |
| Carregando / sucesso / erro | Esqueletos de carregamento, avisos de sucesso, cartões de erro com "Tentar novamente" |
| Falha de comunicação | Configurações → "Ficar sem conexão", erro 500/503/404 e atraso; o rodapé avisa a simulação ativa; erro com "Tentar novamente" |
| Separação de responsabilidades | Interface (`pages`, `components`), validação (`schemas`), comunicação (`services/api.ts` + transporte + `electron/http.ts`) |
| Empacotamento | `npm run package` → `release/FootStats Desktop Setup 1.0.0.exe` e versão portátil |

## Roteiro da apresentação (10 min)

1. **Arquitetura (2 min)**: diagrama acima, Electron (processo principal × renderização), IPC,
   CORS e o código compartilhado com o site (troca do `transport.ts`).
2. **Telas e interações (2 min)**: trocar de rodada (◀ ▶ e a lista), buscar um time, filtrar
   "Ao vivo", abrir uma partida (estatísticas, escalação, eventos), classificação → página do
   time. Usar Ctrl+1..4.
3. **Formulário (2 min)**: enviar vazio; depois nome "A", e-mail `x@gmial.com`. Mostrar os
   erros, corrigir e enviar: aviso de sucesso.
4. **API e falhas (2,5 min)**: editar (PUT) e excluir com confirmação nativa (DELETE). Ctrl+, →
   "Ficar sem conexão": o rodapé fica vermelho, as telas mostram o erro e o app continua
   navegável; desligar e "Tentar novamente".
5. **Empacotamento (1 min)**: mostrar o instalador e o app instalado no menu Iniciar.
