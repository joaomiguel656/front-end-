# Roleta FC — front-end (Next.js + JavaScript)

Copie o conteúdo desta pasta para o seu projeto Next (mantendo `src/app`).

## O que copiar

```
next.config.mjs        (proxy /backend -> sua API; se já tiver um, só junte o rewrites)
jsconfig.json          (alias @/ -> src/; se já tiver, só confira o "paths")
.env.local.example     (copie para .env.local)
src/app/...            (páginas)
src/components/...
src/context/...
src/lib/...
```

## Como rodar

1. Suba o backend (porta 3000 no exemplo do PDF).
2. O Next também usa a 3000 por padrão, então rode o front em outra porta:
   `npx next dev -p 3001`
3. Copie `.env.local.example` para `.env.local` e ajuste `API_URL` se precisar.
4. Abra http://localhost:3001

O navegador chama `/backend/...` e o Next repassa para a API, então não precisa
liberar CORS no Express. Se preferir chamar a API direto, defina
`NEXT_PUBLIC_API_URL` no `.env.local`.

## Telas

| Rota | O que faz |
|---|---|
| `/login`, `/cadastro` | `POST /auth/login`, `POST /auth/register` |
| `/` | Início com o botão Jogar |
| `/jogar/formacao` | `GET /formacoes`, `GET /posicoes`, `POST /escalacoes` |
| `/jogar/[escalacaoId]` | Roleta, escolha do atleta e campo (`GET /times`, `POST /giros`, `GET /atletas/time/:id`, `POST /escalacao-atletas`, `PATCH /escalacoes/:id/finalizar`) |
| `/jogar/[escalacaoId]/mata-mata` | Chaveamento (`POST /campeonatos`, `POST /campeonatos/participantes`) |

## Pontos para conferir com o backend

O PDF avisa que alguns corpos são ilustrativos. Estes são os pontos em que o front
foi escrito de forma tolerante e vale confirmar:

1. **Resposta do login.** Espera `token` e `usuario` (com `id`). Se vier só o token,
   o id é lido do JWT (`id` ou `sub`).
2. **Nota e posição do atleta.** O PDF só documenta `nome`, `numero` e `timeId`.
   O front usa `nota` e `posicaoId` (ou `posicao.nome`) se existirem. Sem posição,
   o usuário escolhe a vaga no campo. Sem nota, usa um valor estável entre 60 e 90.
3. **Ano do time.** `POST /times` só tem `nome`. Se a API devolver `ano`, ele aparece.
4. **`formacaoId` em `POST /escalacoes`.** Não está no PDF, mas o escopo diz que a
   escalação usa uma formação. Se o backend recusar o campo, remova-o em `src/lib/api.js`.
5. **`POST /giros`.** Se a resposta trouxer `timeId`/`time`, esse time é o sorteado.
   Se não trouxer, o sorteio é feito no front.
6. **Mata-mata.** Não há rotas de partidas no PDF. O chaveamento é simulado no front
   com a regra do escopo: vence quem tiver a maior força (média das 11 maiores notas).
   Os adversários são outros times de `GET /times`. O campeonato e a inscrição são
   registrados na API, mas o resultado não é salvo.
7. **Estado do jogo.** Formação, vagas e giro atual ficam no `localStorage`
   (a API não devolve isso), o que permite recarregar a página sem perder o jogo.
8. **Rota do PDF com erro.** O resumo lista `/escalacaoatletas/escalacao/:id`, mas o
   detalhe usa `/escalacao-atletas/escalacao/:id`. Foi usado o segundo.

## Regras implementadas

- RN01: depois de escolher, o time sorteado some; é preciso girar de novo.
- RN02: uma vaga por posição; atletas de posição já preenchida ficam bloqueados.
- RN03: 5 giros extras por jogo (constante `MAX_REGIROS` em `src/lib/game.js`).
