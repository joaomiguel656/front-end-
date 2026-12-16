'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { api, asList, idOf, unwrap } from '@/lib/api';
import { useRequireAuth } from '@/context/AuthContext';
import {
  buildBracket,
  loadBracket,
  loadGame,
  roundName,
  saveBracket,
  shuffle,
  strengthOf,
} from '@/lib/game';
import styles from './mata.module.css';

const USER_ID = 'user';

// Tamanho do chaveamento conforme quantos times existem na API (potência de 2).
function bracketSize(timesCount) {
  if (timesCount >= 7) return 8;
  if (timesCount >= 3) return 4;
  if (timesCount >= 1) return 2;
  return 0;
}

export default function MataMataPage() {
  const { escalacaoId } = useParams();
  const { usuario, ready } = useRequireAuth();
  const [bracket, setBracket] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (!usuario || started.current) return;
    started.current = true;

    (async () => {
      try {
        const saved = loadBracket(escalacaoId);
        if (saved) {
          setBracket(saved);
          return;
        }

        const game = loadGame(escalacaoId);
        if (!game) throw new Error('Escalação não encontrada neste navegador. Comece um novo jogo.');

        // força da escalação do usuário = notas dos atletas escolhidos
        const meusAtletas = Object.values(game.picks).map((p) => p.atleta);
        const user = {
          id: USER_ID,
          nome: game.nome,
          sub: usuario.nome ?? 'Você',
          forca: strengthOf(meusAtletas),
          isUser: true,
        };

        // adversários: outros times históricos
        const times = asList(await api.times.list(), ['times']);
        const size = bracketSize(times.length);
        if (!size) throw new Error('Não há times cadastrados para montar o mata-mata.');
        const rivals = shuffle(times).slice(0, size - 1);
        const bots = await Promise.all(
          rivals.map(async (t) => {
            let atletas = [];
            try {
              atletas = asList(await api.atletas.byTime(idOf(t)), ['atletas']);
            } catch {
              /* time sem atletas: usa força padrão */
            }
            return {
              id: `time:${idOf(t)}`,
              nome: t.nome,
              sub: t.ano ? String(t.ano) : 'Time histórico',
              forca: strengthOf(atletas),
              isUser: false,
            };
          }),
        );

        const teams = [user, ...bots];
        const rounds = buildBracket(teams);
        const next = { teams, rounds, revealed: 0, createdAt: Date.now() };
        saveBracket(escalacaoId, next);
        setBracket(next);

        // registra o campeonato na API (melhor esforço: o jogo continua se falhar)
        try {
         const nomeCampeonato = `Campeonato de ${
  usuario.nome ?? 'Jogador'
} - ${Date.now()}`;

console.log('NOME ENVIADO AO CAMPEAMENTO:', nomeCampeonato);
const camp = unwrap(
  await api.campeonatos.create(nomeCampeonato),
  ['campeonato'],
);
          await api.campeonatos.join(
  idOf(camp),
  escalacaoId,
  usuario.id
);
        } catch (e) {
          setNote(`Campeonato não registrado na API (${e.message}). O jogo segue normalmente.`);
        }
      } catch (e) {
        setError(e.message);
      }
    })();
  }, [usuario, escalacaoId]);

  function advance() {
    const next = { ...bracket, revealed: bracket.revealed + 1 };
    saveBracket(escalacaoId, next);
    setBracket(next);
  }

  if (!ready || !usuario) return <div className="center-screen">Carregando...</div>;
  if (error)
    return (
      <main className="container">
        <div className="error">{error}</div>
        <p style={{ marginTop: 16 }}>
          <Link href="/jogar/formacao">Começar um novo jogo</Link>
        </p>
      </main>
    );
  if (!bracket) return <div className="center-screen">Montando o chaveamento...</div>;

  const { teams, rounds, revealed } = bracket;
  const byId = Object.fromEntries(teams.map((t) => [t.id, t]));
  const total = rounds.length;
  const finished = revealed >= total;

  // até onde o usuário foi
  let eliminatedAt = null;
  for (let r = 0; r < Math.min(revealed, total); r++) {
    const m = rounds[r].find((x) => x.a === USER_ID || x.b === USER_ID);
    if (m && m.winner !== USER_ID) {
      eliminatedAt = r;
      break;
    }
  }
  const champion = finished ? byId[rounds[total - 1][0].winner] : null;
  const userWon = champion?.id === USER_ID;
  const userOut = eliminatedAt !== null;

  // participantes de cada rodada (quem avançou)
  const roundTeams = [teams.map((t) => t.id)];
  rounds.forEach((ms) => roundTeams.push(ms.map((m) => m.winner)));

  return (
    <main className="container">
      <h1 className={styles.title}>Mata-mata</h1>
      <p className="muted">
        Sua força: <b className={styles.gold}>{byId[USER_ID].forca}</b> · vence a partida quem
        tiver a maior força (média das notas).
      </p>
      {note && <div className="error" style={{ marginTop: 12 }}>{note}</div>}

      <div className={styles.bracket} style={{ gridTemplateColumns: `repeat(${total}, 1fr)` }}>
        {rounds.map((matches, r) => (
          <div key={r} className={styles.col}>
            <h3>{roundName(total, r)}</h3>
            {matches.map((m, i) => {
              const a = byId[m.a];
              const b = byId[m.b];
              // confrontos de rodadas futuras só aparecem quando a rodada anterior foi revelada
              const known = r === 0 || revealed >= r;
              const shown = revealed > r;
              const ta = known ? a : null;
              const tb = known ? b : null;
              return (
                <div key={i} className={styles.match}>
                  <Team t={ta} score={shown ? m.scoreA : null} win={shown && m.winner === m.a} />
                  <Team t={tb} score={shown ? m.scoreB : null} win={shown && m.winner === m.b} />
                  {shown && m.pens && <span className={styles.pens}>decidido nos pênaltis</span>}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className={styles.footer}>
        {!finished ? (
          <>
            {userOut && (
              <p className={styles.out}>
                Você foi eliminado na fase: {roundName(total, eliminatedAt)}.
              </p>
            )}
            <button className="btn big" onClick={advance}>
              {userOut
                ? 'Ver o resto do campeonato'
                : `Jogar ${roundName(total, revealed).toLowerCase()}`}
            </button>
          </>
        ) : (
          <div className={styles.result}>
            <h2 className={userWon ? styles.win : styles.lose}>
              {userWon ? '🏆 Campeão!' : 'Fim de campeonato'}
            </h2>
            <p className="muted">
              {userWon
                ? `${byId[USER_ID].nome} levantou a taça.`
                : `O campeão foi ${champion.nome} ${champion.sub !== 'Time histórico' ? champion.sub : ''}.`}
            </p>
            <Link href="/jogar/formacao" className="btn big">
              Jogar de novo
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

function Team({ t, score, win }) {
  if (!t) {
    return (
      <div className={styles.team}>
        <span className={styles.tname}>A definir</span>
        <span className={styles.score}>–</span>
      </div>
    );
  }
  return (
    <div className={`${styles.team} ${win ? styles.winner : ''} ${t.isUser ? styles.me : ''}`}>
      <span className={styles.tname}>
        {t.nome} <small>{t.sub}</small>
      </span>
      <span className={styles.force}>{t.forca}</span>
      <span className={styles.score}>{score ?? '–'}</span>
    </div>
  );
}
