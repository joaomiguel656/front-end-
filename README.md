# Roleta FC — front-end (Next.js + JavaScript)

Front-end do projeto **Roleta FC** (TCC 2026), integrado ao backend Express + Drizzle/PostgreSQL.

## Como rodar

1. Suba o backend (`TCC-2026-`) na porta padrão `3030`:
   ```bash
   npm run dev
   ```
2. Copie `.env.local.example` para `.env.local` e confira `API_URL=http://localhost:3030/api`.
3. Instale as dependências e inicie o front-end na porta `3000`:
   ```bash
   npm install
   npm run dev
   ```
4. Acesse `http://localhost:3000`.

O navegador chama `/backend/...` e o Next.js repassa as requisições para `API_URL` (configurado em `next.config.mjs`), evitando problemas de CORS.

## Telas

| Rota | Descrição |
|---|---|
| `/login`, `/cadastro` | Autenticação (`POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me`) |
| `/` | Tela inicial com retomada da última escalação, início rápido e acesso a campeonatos PvP |
| `/jogar/formacao` | Escolha da formação e criação da escalação (`GET /api/formacoes`, `GET /api/posicoes`, `POST /api/escalacoes`) |
| `/jogar/[escalacaoId]` | Roleta de times históricos, escolha de atletas (posicionamento livre nas vagas) e finalização (`GET /api/escalacoes/:id/detalhes`, `POST /api/giros`, `POST /api/escalacao-atletas`, `PATCH /api/escalacoes/:id/finalizar`) |
| `/jogar/[escalacaoId]/mata-mata` | Mata-mata solo contra times históricos persistido no backend (`POST /api/campeonatos/solo`, `POST /api/partidas/campeonato/:id/simular-rodada`) |
| `/campeonatos` | Campeonatos PvP entre usuários (`GET/POST /api/campeonatos`, `POST /api/campeonatos/participantes`, `POST /api/partidas/campeonato/:id/gerar`, `POST /api/partidas/campeonato/:id/simular-rodada`) |

## Regras implementadas

- **RN01:** 1 jogador escolhido por giro/time sorteado.
- **RN02:** 1 atleta por vaga da formação (o usuário escolhe livremente em qual vaga livre encaixar o atleta).
- **RN03:** Até 5 re-giros por escalação, validados no backend.
