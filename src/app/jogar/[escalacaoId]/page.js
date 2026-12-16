
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, asList, idOf, unwrap } from '@/lib/api';
import { useRequireAuth } from '@/context/AuthContext';
import {
  MAX_REGIROS,
  atletaNota,
  atletaPosicaoNome,
  atletaTemNota,
  loadGame,
  randInt,
  saveGame,
  shuffle,
  slotOptions,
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

  // carrega o estado salvo e a lista de times
  useEffect(() => {
    if (!usuario) return;
    const saved = loadGame(escalacaoId);
    if (!saved) {
      router.replace('/jogar/formacao');
      return;
    }
    gameRef.current = saved;
    setGame(saved);
    api.times
      .list()
      .then((t) => setTimes(asList(t, ['times'])))
      .catch((e) => setError(e.message));
  }, [usuario, escalacaoId, router]);

  const slots = game?.formacao.slots ?? [];
  const picks = game?.picks ?? {};
  const filled = Object.keys(picks).length;
  const complete = slots.length > 0 && filled >= slots.length;
  const regirosLeft = MAX_REGIROS - (game?.regirosUsados ?? 0);

  // opções de vaga para cada atleta do time atual
  const athletes = useMemo(() => {
    if (!game?.current) return [];
    return game.current.atletas.map((a) => ({ a, opt: slotOptions(a, slots, picks) }));
  }, [game, slots, picks]);

  // vagas do campo que aceitam o atleta pendente (o Pitch faz elas "brilharem")
  // Suposição: slotOptions devolve { mode, slots } e o Pitch compara por slot.key
  const highlight = useMemo(() => {
    if (!pending) return new Set();
    const opt = slotOptions(pending, slots, picks);
    return new Set((opt.slots ?? []).map((s) => s.key));
  }, [pending, slots, picks]);

  const stuck =
    !!game?.current && athletes.length > 0 && athletes.every((x) => x.opt.mode === 'blocked');
  const noAthletes = !!game?.current && athletes.length === 0;

  /* ---------- roleta ---------- */

  async function girar({ free = false } = {}) {
    if (busy || saving || complete) return;
    setError('');
    setBusy(true);
    setPending(null);

    try {
      if (!times.length) throw new Error('Nenhum time cadastrado na API.');

      const g = gameRef.current;
      const isRegiro = !!g.current && !free;

      // registra o giro (POST /giros). O backend sorteia o time e devolve em giro.time.
      const resposta = await api.giros.create(escalacaoId, {
        eRegiro: isRegiro,
        giroAnteriorId: isRegiro ? g.current.giroId : undefined,
      });
      const giro = unwrap(resposta, ['giro']);

      const apiTimeId = giro?.timeId ?? giro?.time?.id ?? null;

      let time = apiTimeId ? times.find((t) => idOf(t) === apiTimeId) : null;

      if (!time) {
        const drawn = new Set(g.drawn);
        const pool = times.filter((t) => !drawn.has(idOf(t)));
        const list = pool.length ? pool : times;
        time = list[randInt(0, list.length - 1)];
      }

      const others = shuffle(times.filter((t) => idOf(t) !== idOf(time))).slice(0, 9);
      const names = shuffle([...others, time]).map((t) => (t.ano ? `${t.nome} ${t.ano}` : t.nome));
      const label = time.ano ? `${time.nome} ${time.ano}` : time.nome;

      // busca os atletas enquanto a roleta ainda está girando
      const atletasPromise = api.atletas
        .byTime(idOf(time))
        .then((raw) => ({ atletas: asList(raw, ['atletas']) }))
        .catch((error) => ({ error }));

      incoming.current = {
        time,
        isRegiro,
        giroId: giro.id,
        atletasPromise,
      };

      setSpin({ id: Date.now(), names, targetIndex: names.indexOf(label) });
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
      // aproveita a busca iniciada durante a animação
      const resultado = await info.atletasPromise;

      if (resultado.error) {
        throw resultado.error;
      }

      const atletas = resultado.atletas;
      const g = gameRef.current;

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
        drawn: [...g.drawn, idOf(info.time)],
        regirosUsados: g.regirosUsados + (info.isRegiro ? 1 : 0),
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  /* ---------- escolha do atleta ---------- */

  async function place(atleta, slot) {
    if (saving) return;

    setSaving(true);
    setError('');

    const g = gameRef.current;

    // atualiza a escalação imediatamente, sem esperar a API
    const next = {
      ...g,
      picks: {
        ...g.picks,
        [slot.key]: {
          atleta,
          time: g.current.time,
        },
      },
      current: null,
    };

    commit(next);
    setPending(null);

    try {
      await api.escalacaoAtletas.add(
        escalacaoId,
        idOf(atleta),
        slot.posicaoId,
        g.current.giroId,
      );
    } catch (e) {
      // se o salvamento falhar, desfaz somente a escolha otimista
      const latest = gameRef.current;
      const { [slot.key]: _failed, ...remainingPicks } = latest.picks;

      commit({
        ...latest,
        picks: remainingPicks,
        current: g.current,
      });

      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  // clique num jogador da lista
  function escolher({ a, opt }) {
    if (opt.mode === 'blocked' || saving) return;

    const vagas = opt.slots ?? [];

    if (vagas.length === 1) {
      place(a, vagas[0]); // só uma vaga possível: posiciona direto
    } else {
      setPending(a); // várias vagas: o usuário clica no campo
    }
  }

  /* ---------- finalizar ---------- */

  async function jogar() {
    if (saving) return;

    setFinishing(true);
    setError('');
    try {
      if (gameRef.current.status !== 'finalizada') {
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
            Formação {game.formacao.nome} · {filled}/{slots.length} escalados
          </p>
        </div>
        <div className={styles.badge}>
          Giros extras: <b>{Math.max(0, regirosLeft)}</b>/{MAX_REGIROS}
        </div>
      </div>

      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}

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
              <button className={styles.link} onClick={() => setPending(null)}>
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
              <button className="btn big" onClick={jogar} disabled={finishing || saving}>
                {finishing ? 'Finalizando...' : 'Jogar'}
              </button>
            </div>
          ) : (
            <>
              <Roulette spin={spin} onDone={onSpinDone} />

              {!cur && !busy && (
                <div className={styles.cta}>
                  <p className="muted">
                    {filled === 0
                      ? 'Gire a roleta para sortear o primeiro time.'
                      : 'Gire a roleta para sortear o próximo time.'}
                  </p>
                  <button className="btn big" onClick={() => girar()} disabled={saving}>
                    Girar roleta
                  </button>
                </div>
              )}

              {busy && <p className={styles.spinning}>Girando...</p>}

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
                      className="btn ghost"
                      disabled={regirosLeft <= 0 || saving}
                      onClick={() => girar()}
                      title="RN03: até 5 giros extras"
                    >
                      Girar de novo ({Math.max(0, regirosLeft)})
                    </button>
                  </div>

                  {(stuck || noAthletes) && (
                    <div className={styles.stuck}>
                      {noAthletes
                        ? 'Esse time não tem atletas cadastrados.'
                        : 'Nenhum jogador desse time cabe nas vagas que sobraram.'}{' '}
                      {regirosLeft <= 0 ? (
                        <button className={styles.link} onClick={() => girar({ free: true })}>
                          Girar sem custo
                        </button>
                      ) : (
                        'Use um giro extra.'
                      )}
                    </div>
                  )}

                  <p className="muted" style={{ margin: '4px 0 10px' }}>
                    Escolha 1 jogador:
                  </p>
                  <ul className={styles.list}>
                    {athletes.map((item) => {
                      const { a, opt } = item;
                      const blocked = opt.mode === 'blocked';
                      const pos = atletaPosicaoNome(a);
                      return (
                        <li key={idOf(a)}>
                          <button
                            className={`${styles.player} ${
                              pending && idOf(pending) === idOf(a) ? styles.sel : ''
                            }`}
                            disabled={blocked || saving}
                            onClick={() => escolher(item)}
                          >
                            <span className={styles.num}>{a.numero ?? '–'}</span>
                            <span className={styles.pname}>
                              {a.nome}
                              <small>
                                {pos ?? 'Posição livre'}
                                {blocked ? ' · vaga já preenchida' : ''}
                              </small>
                            </span>
                            {atletaTemNota(a) && (
                              <span className={styles.nota}>{atletaNota(a)}</span>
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
