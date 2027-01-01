# Login com Google e banco de dados

Fase 1 do plano do bolão: contas com Google e palpites guardados em Postgres.
Tudo é opcional: sem estas variáveis, o FootStats funciona como antes (palpites com nome e
e-mail, guardados na memória da API).

| Variável | Onde | Para quê |
| --- | --- | --- |
| `DATABASE_URL` | Render (API) | Postgres onde ficam contas e palpites |
| `GOOGLE_CLIENT_ID` | Render (API) | A API confere se o token do Google é deste app |
| `SESSION_SECRET` | Render (API) | Assina as sessões. 32+ caracteres aleatórios |
| `VITE_GOOGLE_CLIENT_ID` | Vercel (site) | Mostra o botão "Entrar com Google" (mesmo valor de `GOOGLE_CLIENT_ID`) |

## 1. Banco Postgres (Neon, plano grátis)

O Postgres grátis do próprio Render apaga o banco 30 dias depois de criado, então use outro.

1. Crie uma conta em [neon.tech](https://neon.tech) e um projeto (região mais perto: São Paulo, se houver; senão, a dos EUA).
2. Copie a *connection string* (começa com `postgres://` e termina com `?sslmode=require`).
3. No Render: serviço `footstats-api` → *Environment* → `DATABASE_URL` = essa string → *Save*.

As tabelas são criadas sozinhas quando a API sobe. Para conferir, abra `/health` da API: deve
aparecer `"storage":"postgres"`.

## 2. Cliente OAuth do Google

1. Entre no [Google Cloud Console](https://console.cloud.google.com/) e crie um projeto `FootStats`.
2. *APIs e serviços* → *Tela de consentimento OAuth*: tipo **Externo**, nome do app, seu e-mail
   de suporte. Escopos: só os básicos (e-mail, perfil, openid).
   Enquanto o app estiver em "Teste", só os e-mails cadastrados em *Usuários de teste* conseguem entrar.
   Para o bolão com amigos, cadastre-os ali ou publique o app.
3. *Credenciais* → *Criar credenciais* → **ID do cliente OAuth** → tipo **Aplicativo da Web**.
4. Em **Origens JavaScript autorizadas**, adicione:
   - `http://localhost:5173` (desenvolvimento)
   - `https://footstats-beige.vercel.app` (produção)

   O Google não aceita curinga: os previews da Vercel (`footstats-xxxx.vercel.app`) não conseguem
   fazer login, a menos que você adicione cada endereço.
5. Copie o **ID do cliente** (termina em `.apps.googleusercontent.com`). Não precisa da chave secreta.

## 3. Variáveis

- **Render (API):** `GOOGLE_CLIENT_ID` = o ID do passo 2. `SESSION_SECRET`: o blueprint gera
  sozinho; se o serviço não foi criado pelo blueprint, gere um com
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` e cole.
- **Vercel (site):** `VITE_GOOGLE_CLIENT_ID` = o mesmo ID → *Redeploy* (variáveis `VITE_` só valem
  depois de um novo build).

## 4. Conferência

1. `/health` da API mostra `"storage":"postgres"` e `"login":true`.
2. No site, o botão "Fazer login" aparece no topo. Entre com uma conta do Google.
3. No menu da conta, **Meus palpites** abre o formulário com "Palpitando como …".
4. Envie um palpite: ele aparece na lista com Editar e Excluir.
5. Em outra conta, a lista começa vazia (cada conta vê só os seus palpites).

## Como funciona

1. O botão do Google entrega ao site um token assinado pelo Google.
2. O site manda esse token para `POST /api/auth/google`. A API confere a assinatura com as chaves
   públicas do Google e se o token foi emitido para o nosso `GOOGLE_CLIENT_ID`.
3. A API cria ou atualiza a conta e devolve uma **sessão própria** (válida por 30 dias), que o
   site guarda e envia em `Authorization: Bearer <token>`.
4. Todas as rotas de palpites pedem login (401 sem sessão). Cada conta vê, edita e exclui só os
   seus palpites. Palpites antigos, de antes do login, ficam no banco só para leitura (403).

O app desktop não tem login: a tela Palpites dele explica isso e abre os bolões no navegador.

## Bolões (fase 2)

Precisam de login: sem conta, a página Bolões mostra o botão do Google.

O bolão é o centro do site: a página de cada bolão tem as abas **Jogos** (próximos jogos da liga,
com o placar direto na linha, e os seus últimos resultados com pontos) e **Ranking**. O menu
principal fica Partidas · Classificação · Bolões · Ligas, e **Meus palpites** está no menu da conta.

1. Em **Bolões**, a pessoa cria um bolão com nome e campeonato e recebe um link de convite
   (`/convite/<código>`, 8 letras e números sem os que confundem, como 0/O e 1/I).
2. Quem abre o link vê o nome do bolão, entra com o Google e clica em **Entrar no bolão**.
   Máximo de 50 participantes por bolão.
3. **Pontos:** placar exato vale 3, acertar só o vencedor ou o empate vale 1, errar vale 0
   (`apps/api/src/lib/scoring.ts`). Um palpite vale para todos os bolões da pessoa.
4. **Ranking:** soma os pontos dos palpites feitos com conta nos jogos já encerrados do
   campeonato do bolão. Empate em pontos é desfeito pelo número de placares exatos.
5. Quem criou o bolão pode excluí-lo (os palpites continuam salvos); os outros podem sair.
6. Quem criou o bolão pode **renomeá-lo** (`PATCH /api/groups/:id`, mesmas regras de nome da
   criação). O código e o link de convite continuam os mesmos.

As tabelas `user_groups` e `group_members` são criadas sozinhas quando a API sobe.

## Resultados salvos (fase 3)

O ranking guarda o placar final de cada jogo encerrado na tabela `match_results`, criada
sozinha quando a API sobe. Ao abrir um bolão, a API lê os placares do banco e só consulta a
fonte (uma chamada para a temporada do campeonato do bolão) para os jogos que ainda faltam.
Placar de dados mock nunca é guardado, e se a fonte falhar o ranking usa o que já está salvo.

## Ranking por rodada

Além do ranking geral, a aba **Ranking** tem o seletor **Ver ranking** com cada rodada que já
teve jogo palpitado encerrado (ex.: quem fez mais pontos na rodada 19). A API manda tudo junto
em `GET /api/groups/:id`, no campo `rounds` (da rodada mais recente para a mais antiga).

Para isso `match_results` ganhou a coluna `round` (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`,
roda sozinho quando a API sobe). Placar salvo antes disso fica com `round` vazio e é completado
na próxima vez que alguém abre o bolão.
