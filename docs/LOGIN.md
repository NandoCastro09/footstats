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
3. Em Palpites, o formulário mostra "Palpitando como …" sem os campos de nome e e-mail.
4. Envie um palpite: ele aparece com "(você)" e os botões Editar e Excluir.
5. Em outra conta, o mesmo palpite aparece sem Editar e Excluir.

## Como funciona

1. O botão do Google entrega ao site um token assinado pelo Google.
2. O site manda esse token para `POST /api/auth/google`. A API confere a assinatura com as chaves
   públicas do Google e se o token foi emitido para o nosso `GOOGLE_CLIENT_ID`.
3. A API cria ou atualiza a conta e devolve uma **sessão própria** (válida por 30 dias), que o
   site guarda e envia em `Authorization: Bearer <token>`.
4. Palpite feito com conta só pode ser editado ou excluído pela mesma conta (a API devolve 403).
   Palpites antigos, feitos só com nome e e-mail, continuam como antes.

O app desktop não tem login nesta fase: ele segue funcionando com nome e e-mail.

## Bolões (fase 2)

Precisam de login: sem conta, a página Bolões mostra o botão do Google.

1. Em **Bolões**, a pessoa cria um bolão com nome e campeonato e recebe um link de convite
   (`/convite/<código>`, 8 letras e números sem os que confundem, como 0/O e 1/I).
2. Quem abre o link vê o nome do bolão, entra com o Google e clica em **Entrar no bolão**.
   Máximo de 50 participantes por bolão.
3. **Pontos:** placar exato vale 3, acertar só o vencedor ou o empate vale 1, errar vale 0
   (`apps/api/src/lib/scoring.ts`). Um palpite vale para todos os bolões da pessoa.
4. **Ranking:** soma os pontos dos palpites feitos com conta nos jogos já encerrados do
   campeonato do bolão. Empate em pontos é desfeito pelo número de placares exatos.
5. Quem criou o bolão pode excluí-lo (os palpites continuam salvos); os outros podem sair.

As tabelas `user_groups` e `group_members` são criadas sozinhas quando a API sobe.
