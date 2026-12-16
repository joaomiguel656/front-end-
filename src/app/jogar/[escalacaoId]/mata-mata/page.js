'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useRequireAuth } from '@/context/AuthContext';
import { roundName } from '@/lib/game';
import styles from './mata.module.css';

export default function MataMataPage() {
  const { escalacaoId } = useParams();
  const { usuario, ready } = useRequireAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [simulating, setSimulating] = useState(false);

  const carregarOuIniciar = useCallback(async () => {
    setError('');
    try {
      // Idempotente no backend: cria o mata-mata solo (ou recupera o existente para esta escalação)
      const res = await api.campeonatos.solo(escalacaoId);
      setData(res);
    } catch (e) {
      setError(e.message || 'Não foi possível iniciar o mata-mata.');
    }
  }, [escalacaoId]);

  useEffect(() => {
    if (!usuario) return;
    setData(null);
    carregarOuIniciar();
  }, [usuario, carregarOuIniciar]);

  async function jogarRodada() {
    if (!data?.campeonato?.id || simulating) return;
    setSimulating(true);
    setError('');
    try {
      const updated = await api.partidas.simularRodada(data.campeonato.id);
      setData(updated);
    } catch (e) {
      setError(e.message || 'Erro ao simular rodada.');
    } finally {
      setSimulating(false);
    }
  }

  if (!ready || !usuario) return <div className="center-screen">Carregando...</div>;

  if (error && !data) {
    return (
      <main className="container">
        <div className="error" role="alert">
          {error}
        </div>
        <div style={{ marginTop: 16, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={carregarOuIniciar}>
            Tentar novamente
          </button>
          <Link href={`/jogar/${escalacaoId}`} className="btn ghost">
            Voltar para a escalação
          </Link>
          <Link href="/jogar/formacao" className="btn ghost">
            Começar novo jogo
          </Link>
        </div>
      </main>
    );
  }

  if (!data) return <div className="center-screen">Montando o chaveamento no servidor...</div>;

  const { campeonato, participantes = [], rodadas = [], totalRodadas = 0, campeao } = data;
  const byId = Object.fromEntries(participantes.map((p) => [p.id, p]));
  const userPart = participantes.find(
    (p) => !p.isBot && String(p.escalacaoId) === String(escalacaoId),
  );

  const finished = campeonato?.status === 'FINALIZADO';
  const total = Math.max(totalRodadas, rodadas.length);

  // Constrói colunas para todas as rodadas (incluindo rodadas futuras ainda "A definir")
  const colunas = Array.from({ length: total }, (_, idx) => {
    const existing = rodadas[idx];
    if (existing) return existing;
    const expectedMatches = Math.max(1, Math.pow(2, total - idx - 1));
    return Array.from({ length: expectedMatches }, (_, mIdx) => ({
      id: `future-${idx}-${mIdx}`,
      placeholder: true,
    }));
  });

  // Verifica se o usuário já foi eliminado em alguma rodada finalizada
  let eliminatedAt = null;
  if (userPart) {
    for (let r = 0; r < rodadas.length; r++) {
      const m = rodadas[r].find(
        (x) =>
          x.status === 'FINALIZADA' &&
          (x.participanteAId === userPart.id || x.participanteBId === userPart.id),
      );
      if (m && m.vencedorId !== userPart.id) {
        eliminatedAt = r;
        break;
      }
    }
  }

  const rodadaPendenteIndex = rodadas.findIndex((ms) => ms.some((m) => m.status === 'AGUARDANDO'));
  const userWon = finished && campeao && userPart && campeao.id === userPart.id;
  const userOut = eliminatedAt !== null;

  return (
    <main className="container">
      <h1 className={styles.title}>Mata-mata</h1>
      <p className="muted">
        {userPart ? (
          <>
            Sua força: <b className={styles.gold}>{userPart.forca}</b> ·{' '}
          </>
        ) : null}
        vence a partida quem tiver a maior força (média das notas dos atletas).
      </p>

      {error && (
        <div className="error" role="alert" style={{ marginTop: 12 }}>
          {error}
        </div>
      )}

      <div
        className={styles.bracket}
        style={{ gridTemplateColumns: `repeat(${Math.max(1, total)}, minmax(250px, 1fr))` }}
      >
        {colunas.map((matches, r) => (
          <div key={r} className={styles.col}>
            <h3>{roundName(total, r)}</h3>
            <div className={styles.colMatches}>
              {matches.map((m) => {
                if (m.placeholder) {
                  return (
                    <div key={m.id} className={styles.match}>
                      <Team t={null} score={null} win={false} isUser={false} />
                      <Team t={null} score={null} win={false} isUser={false} />
                    </div>
                  );
                }

                const a = byId[m.participanteAId] || null;
                const b = byId[m.participanteBId] || null;
                const shown = m.status === 'FINALIZADA';

                return (
                  <div key={m.id} className={styles.match}>
                    <Team
                      t={a}
                      score={shown ? m.placarA : null}
                      win={shown && m.vencedorId === m.participanteAId}
                      isUser={userPart && m.participanteAId === userPart.id}
                    />
                    <Team
                      t={b}
                      score={shown ? m.placarB : null}
                      win={shown && m.vencedorId === m.participanteBId}
                      isUser={userPart && m.participanteBId === userPart.id}
                    />
                    {shown && m.penaltis && (
                      <span className={styles.pens}>decidido nos pênaltis</span>
                    )}
                  </div>
                );
              })}
            </div>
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
            <button
              type="button"
              className="btn big"
              onClick={jogarRodada}
              disabled={simulating || rodadaPendenteIndex === -1}
            >
              {simulating
                ? 'Simulando...'
                : userOut
                  ? 'Simular próxima fase'
                  : `Jogar ${roundName(total, Math.max(0, rodadaPendenteIndex)).toLowerCase()}`}
            </button>
          </>
        ) : (
          <div className={styles.result}>
            <h2 className={userWon ? styles.win : styles.lose}>
              {userWon ? (
                <>
                  <span aria-hidden="true">🏆</span> Campeão!
                </>
              ) : (
                'Fim de campeonato'
              )}
            </h2>
            <p className="muted">
              {userWon
                ? `${userPart?.nome || 'Seu time'} levantou a taça.`
                : campeao
                  ? `O campeão foi ${campeao.nome}${campeao.sub && campeao.sub !== 'Time histórico' ? ` ${campeao.sub}` : ''}.`
                  : 'Campeonato encerrado.'}
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Link href="/jogar/formacao" className="btn big">
                Jogar de novo
              </Link>
              <Link href="/campeonatos" className="btn big ghost">
                Disputar PvP
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function Team({ t, score, win, isUser }) {
  if (!t) {
    return (
      <div className={styles.team}>
        <span className={styles.tname}>A definir</span>
        <span className={styles.score}>–</span>
      </div>
    );
  }
  return (
    <div className={`${styles.team} ${win ? styles.winner : ''} ${isUser ? styles.me : ''}`}>
      <span className={styles.tname}>
        {t.nome} <small>{t.sub}</small>
      </span>
      <span className={styles.force}>{t.forca}</span>
      <span className={styles.score}>{score ?? '–'}</span>
    </div>
  );
}
