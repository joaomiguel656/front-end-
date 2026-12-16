'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, asList, idOf, unwrap } from '@/lib/api';
import { useRequireAuth } from '@/context/AuthContext';
import {
  MAX_REGIROS,
  atletaNota,
  atletaTemNota,
  hydrateGameFromApi,
  loadGame,
  saveGame,
  shuffle,
  slotOptions,
  strengthOf,
} from '@/lib/game';
import Roulette from '@/components/Roulette';
import Pitch from '@/components/Pitch';
import styles from './jogo.module.css';

export default function JogoPage() {
  const { escalacaoId } = useParams();
  const router = useRouter();
  const { usuario, ready } = useRequireAuth();

  const [game, setGame] = useState(null);
  const gameRef = useRef(null);
  const [times, setTimes] = useState([]);
  const [loadingTimes, setLoadingTimes] = useState(true);
  const [spin, setSpin] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null); // atleta aguardando a escolha da vaga
  const [saving, setSaving] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState('');
  const incoming = useRef(null); // time sorteado enquanto a roleta gira

  const commit = useCallback(
    (next) => {
      gameRef.current = next;
      setGame(next);
      saveGame(escalacaoId, next);
    },
    [escalacaoId],
  );

  // Carrega o estado da escalação direto do backend (sincronizando com cache local) e a lista de times
  useEffect(() => {
    if (!usuario) return;
    let active = true;
    setBusy(false);
    setPending(null);
    setError('');
    incoming.current = null;

    const cached = loadGame(escalacaoId);
    if (cached) {
      gameRef.current = cached;
      setGame(cached);
    }

    (async () => {
      try {
        const [detalhesRaw, timesRaw] = await Promise.all([
          api.escalacoes.detalhes(escalacaoId),
          api.times.list(),
        ]);
        if (!active) return;

        const hydrated = hydrateGameFromApi(detalhesRaw);
        commit(hydrated);
        setTimes(asList(timesRaw, ['times']));
      } catch (e) {
        if (!active) return;
        if (!cached) {
          router.replace('/jogar/formacao');
          return;
        }
        setError(e.message);
      } finally {
        if (active) setLoadingTimes(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [usuario, escalacaoId, router, commit]);

  const slots = game?.formacao?.slots ?? [];
  const picks = game?.picks ?? {};
  const filled = Object.keys(picks).length;
  const complete = slots.length > 0 && filled >= slots.length;
  const regirosLeft = MAX_REGIROS - (game?.regirosUsados ?? 0);

  const forcaAtual = useMemo(() => {
    const escolhidos = Object.values(picks).map((p) => p.atleta).filter(Boolean);
    return escolhidos.length ? strengthOf(escolhidos) : null;
  }, [picks]);

  // Opções de vaga para cada atleta do time atual (posicionamento livre em qualquer vaga vazia)
  const athletes = useMemo(() => {
    if (!game?.current) return [];
    return (game.current.atletas || []).map((a) => ({ a, opt: slotOptions(a, slots, picks) }));
  }, [game, slots, picks]);

  // Vagas do campo que aceitam o atleta pendente
  const highlight = useMemo(() => {
    if (!pending) return new Set();
    const opt = slotOptions(pending, slots, picks);
    return new Set((opt.slots ?? []).map((s) => s.key));
  }, [pending, slots, picks]);

  const noAthletes = !!game?.current && athletes.length === 0;

  /* ---------- roleta ---------- */

  async function girar() {
    if (busy || saving || complete || loadingTimes) return;
    setError('');
    setBusy(true);
    setPending(null);

    try {
      if (!times.length) throw new Error('Nenhum time cadastrado na API.');

      const g = gameRef.current;
      if (!g) throw new Error('Escalação não carregada.');

      const isRegiro = !!g.current;

      // Registra o giro (POST /giros). O backend sorteia o time e devolve em giro.time.
      const resposta = await api.giros.create(escalacaoId, {
        eRegiro: isRegiro,
        giroAnteriorId: isRegiro ? g.current.giroId : undefined,
      });
      const giro = unwrap(resposta, ['giro']);
      const giroId = idOf(giro);

      if (!giroId) {
        throw new Error('A API não devolveu o identificador do giro.');
      }

      const apiTimeId = giro?.timeId ?? idOf(giro?.time);
      const time =
        giro?.time ??
        (apiTimeId != null
          ? times.find((t) => String(idOf(t)) === String(apiTimeId))
          : null);

      if (!time || !idOf(time)) {
        throw new Error('A API não devolveu um time válido para este giro.');
      }

      const targetId = String(idOf(time));
      const others = shuffle(times.filter((t) => String(idOf(t)) !== targetId)).slice(0, 9);
      const wheelTeams = shuffle([...others, time]);
      const names = wheelTeams.map((t) => (t.ano ? `${t.nome} ${t.ano}` : t.nome));
      const targetIndex = wheelTeams.findIndex((t) => String(idOf(t)) === targetId);

      // Busca os atletas enquanto a roleta ainda está girando
      const atletasPromise = api.atletas
        .byTime(idOf(time))
        .then((raw) => ({ atletas: asList(raw, ['atletas']) }))
        .catch((err) => ({ error: err }));

      incoming.current = {
        time,
        isRegiro,
        giroId,
        atletasPromise,
      };

      setSpin({ id: Date.now(), names, targetIndex: Math.max(0, targetIndex) });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  async function onSpinDone() {
    const info = incoming.current;
    if (!info) return;
    incoming.current = null;

    try {
      const resultado = await info.atletasPromise;

      if (resultado.error) {
        throw resultado.error;
      }

      const atletas = resultado.atletas;
      const g = gameRef.current;
      if (!g) return;

      commit({
        ...g,
        current: {
          time: {
            id: idOf(info.time),
            nome: info.time.nome,
            ano: info.time.ano ?? null,
          },
          atletas,
          giroId: info.giroId,
        },
        drawn: [...(g.drawn || []), idOf(info.time)],
        regirosUsados: (g.regirosUsados ?? 0) + (info.isRegiro ? 1 : 0),
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  /* ---------- escolha do atleta ---------- */

  async function place(atleta, slot) {
    const g = gameRef.current;
    if (saving || !g?.current) return;

    setSaving(true);
    setError('');

    try {
      await api.escalacaoAtletas.add(
        escalacaoId,
        idOf(atleta),
        slot.posicaoId,
        g.current.giroId,
      );

      const latest = gameRef.current;
      commit({
        ...latest,
        picks: {
          ...latest.picks,
          [slot.key]: {
            atleta,
            time: g.current.time,
          },
        },
        current: null,
      });
      setPending(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  // Clique num jogador da lista
  function escolher({ a, opt }) {
    if (opt.mode === 'blocked' || saving) return;

    const vagas = opt.slots ?? [];

    if (vagas.length === 1) {
      place(a, vagas[0]); // só uma vaga livre restante: posiciona direto
    } else {
      setPending(a); // várias vagas livres: o usuário escolhe no campo
    }
  }

  /* ---------- finalizar ---------- */

  async function jogar() {
    if (saving || finishing) return;

    setFinishing(true);
    setError('');
    try {
      if (gameRef.current?.status !== 'finalizada') {
        await api.escalacoes.finalizar(escalacaoId);
        commit({ ...gameRef.current, status: 'finalizada' });
      }
      router.push(`/jogar/${escalacaoId}/mata-mata`);
    } catch (e) {
      setError(e.message);
      setFinishing(false);
    }
  }

  if (!ready || !usuario || !game) return <div className="center-screen">Carregando...</div>;

  const cur = game.current;

  return (
    <main className="container">
      <div className={styles.top}>
        <div>
          <h1 className={styles.title}>{game.nome}</h1>
          <p className="muted">
            Formação {game.formacao?.nome} · {filled}/{slots.length} escalados
            {forcaAtual != null ? ` · Força média ${forcaAtual}` : ''}
          </p>
        </div>
        <div className={styles.badge}>
          Giros extras: <b>{Math.max(0, regirosLeft)}</b>/{MAX_REGIROS}
        </div>
      </div>

      {error && (
        <div className="error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <div className={styles.layout}>
        <section className={styles.fieldCol}>
          <Pitch
            slots={slots}
            picks={picks}
            highlight={highlight}
            onSlotClick={(s) => pending && place(pending, s)}
          />
          {pending && (
            <p className={styles.hint}>
              Em qual vaga colocar <b>{pending.nome}</b>? Toque numa posição brilhando no campo.{' '}
              <button type="button" className={styles.link} onClick={() => setPending(null)}>
                Cancelar
              </button>
            </p>
          )}
        </section>

        <section className={styles.panel}>
          {complete ? (
            <div className={styles.done}>
              <h2>Time completo!</h2>
              <p className="muted">
                Os {slots.length} jogadores foram escolhidos. Hora de enfrentar o mata-mata.
              </p>
              <button
                type="button"
                className="btn big"
                onClick={jogar}
                disabled={finishing || saving}
              >
                {finishing ? 'Finalizando...' : 'Ir para o Mata-mata'}
              </button>
            </div>
          ) : (
            <>
              <Roulette spin={spin} onDone={onSpinDone} />

              {!cur && !busy && (
                <div className={styles.cta}>
                  <p className="muted">
                    {loadingTimes
                      ? 'Carregando times históricos...'
                      : filled === 0
                        ? 'Gire a roleta para sortear o primeiro time.'
                        : 'Gire a roleta para sortear o próximo time.'}
                  </p>
                  <button
                    type="button"
                    className="btn big"
                    onClick={girar}
                    disabled={saving || loadingTimes || times.length === 0}
                  >
                    {loadingTimes ? 'Carregando...' : 'Girar roleta'}
                  </button>
                </div>
              )}

              {busy && (
                <p className={styles.spinning} aria-live="polite">
                  Girando...
                </p>
              )}

              {cur && !busy && (
                <div className={styles.team}>
                  <div className={styles.teamHead}>
                    <div>
                      <span className="muted">Time sorteado</span>
                      <h2>
                        {cur.time.nome} {cur.time.ano ?? ''}
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="btn ghost"
                      disabled={regirosLeft <= 0 || saving}
                      onClick={girar}
                      title="RN03: até 5 giros extras"
                    >
                      Girar de novo ({Math.max(0, regirosLeft)})
                    </button>
                  </div>

                  {noAthletes && (
                    <div className={styles.stuck} role="alert">
                      Esse time não tem atletas cadastrados.{' '}
                      {regirosLeft > 0 ? 'Use um giro extra.' : 'Cadastre atletas para este time.'}
                    </div>
                  )}

                  <p className="muted" style={{ margin: '4px 0 10px' }}>
                    Escolha 1 jogador e clique na vaga desejada no campo:
                  </p>
                  <ul className={styles.list}>
                    {athletes.map((item) => {
                      const { a, opt } = item;
                      const blocked = opt.mode === 'blocked';
                      const notaValida = atletaTemNota(a);
                      return (
                        <li key={idOf(a)}>
                          <button
                            type="button"
                            className={`${styles.player} ${
                              pending && idOf(pending) === idOf(a) ? styles.sel : ''
                            }`}
                            disabled={blocked || saving}
                            onClick={() => escolher(item)}
                          >
                            <span className={styles.num}>{notaValida ? atletaNota(a) : '–'}</span>
                            <span className={styles.pname}>
                              {a.nome}
                              <small>
                                {blocked ? 'Todas as vagas preenchidas' : 'Posição livre'}
                              </small>
                            </span>
                            {notaValida && (
                              <span className={styles.nota}>OVR {atletaNota(a)}</span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
