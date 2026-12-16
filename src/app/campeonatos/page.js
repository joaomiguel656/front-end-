'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, asList, idOf } from '@/lib/api';
import { useRequireAuth } from '@/context/AuthContext';
import { roundName } from '@/lib/game';
import styles from './campeonatos.module.css';

export default function CampeonatosPage() {
  const { usuario, ready } = useRequireAuth();

  const [campeonatos, setCampeonatos] = useState([]);
  const [escalacoes, setEscalacoes] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [chaveamento, setChaveamento] = useState(null);

  const [novoNome, setNovoNome] = useState('');
  const [escalacaoEscolhida, setEscalacaoEscolhida] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const carregarListas = useCallback(async () => {
    if (!usuario?.id) return;
    try {
      const [campsRaw, escRaw] = await Promise.all([
        api.campeonatos.list(),
        api.escalacoes.byUsuario(usuario.id),
      ]);
      const camps = asList(campsRaw, ['campeonatos']);
      const escs = asList(escRaw, ['escalacoes']).filter((e) => e.status === 'FINALIZADA');
      setCampeonatos(camps);
      setEscalacoes(escs);
      if (escs.length && !escalacaoEscolhida) {
        setEscalacaoEscolhida(idOf(escs[0]));
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [usuario?.id, escalacaoEscolhida]);

  const carregarChaveamento = useCallback(async (campId) => {
    if (!campId) return;
    setError('');
    try {
      const res = await api.partidas.chaveamento(campId);
      setChaveamento(res);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (usuario) carregarListas();
  }, [usuario, carregarListas]);

  useEffect(() => {
    if (selectedId) carregarChaveamento(selectedId);
  }, [selectedId, carregarChaveamento]);

  async function criarCampeonato(e) {
    e.preventDefault();
    if (!novoNome.trim() || busy) return;
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const res = await api.campeonatos.create(novoNome.trim());
      const created = res?.campeonato ?? res;
      setNovoNome('');
      setInfo('Campeonato criado! Inscreva escalações finalizadas (2, 4 ou 8 jogadores).');
      await carregarListas();
      if (idOf(created)) setSelectedId(idOf(created));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function inscrever() {
    if (!selectedId || !escalacaoEscolhida || busy) return;
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await api.campeonatos.join(selectedId, escalacaoEscolhida, usuario.id);
      setInfo('Escalação inscrita com sucesso!');
      await carregarChaveamento(selectedId);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function gerarChave() {
    if (!selectedId || busy) return;
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const res = await api.partidas.gerar(selectedId);
      setChaveamento(res);
      await carregarListas();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function simularRodada() {
    if (!selectedId || busy) return;
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const res = await api.partidas.simularRodada(selectedId);
      setChaveamento(res);
      await carregarListas();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!ready || !usuario) return <div className="center-screen">Carregando...</div>;

  const camp = chaveamento?.campeonato;
  const participantes = chaveamento?.participantes ?? [];
  const rodadas = chaveamento?.rodadas ?? [];
  const totalRodadas = Math.max(chaveamento?.totalRodadas ?? 0, rodadas.length);
  const byId = Object.fromEntries(participantes.map((p) => [p.id, p]));
  const jaInscrito = participantes.some((p) => p.usuarioId === usuario.id);

  return (
    <main className="container">
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Campeonatos PvP</h1>
          <p className="muted">
            Crie torneios entre usuários com escalações finalizadas (2, 4 ou 8 participantes) ou
            acompanhe seus mata-matas.
          </p>
        </div>
        <Link href="/jogar/formacao" className="btn ghost">
          Montar nova escalação
        </Link>
      </div>

      {error && (
        <div className="error" role="alert" style={{ marginTop: 14 }}>
          {error}
        </div>
      )}
      {info && <div className={styles.info}>{info}</div>}

      <form className={styles.createForm} onSubmit={criarCampeonato}>
        <input
          value={novoNome}
          onChange={(e) => setNovoNome(e.target.value)}
          placeholder="Nome do novo campeonato PvP..."
          maxLength={100}
          required
        />
        <button className="btn" type="submit" disabled={busy}>
          Criar campeonato
        </button>
      </form>

      <div className={styles.layout}>
        <section className={styles.listCol}>
          <h2>Campeonatos</h2>
          {loading ? (
            <p className="muted">Carregando...</p>
          ) : campeonatos.length === 0 ? (
            <p className="muted">Nenhum campeonato cadastrado ainda.</p>
          ) : (
            <ul className={styles.list}>
              {campeonatos.map((c) => {
                const cid = idOf(c);
                const active = selectedId === cid;
                return (
                  <li key={cid}>
                    <button
                      type="button"
                      className={`${styles.item} ${active ? styles.active : ''}`}
                      onClick={() => setSelectedId(cid)}
                    >
                      <strong>{c.nome}</strong>
                      <span className={styles.status}>{c.status}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={styles.detailCol}>
          {!camp ? (
            <div className="center-screen">Selecione um campeonato ao lado para ver detalhes.</div>
          ) : (
            <>
              <div className={styles.detailHead}>
                <div>
                  <h2>{camp.nome}</h2>
                  <p className="muted">
                    Status: <b>{camp.status}</b> · {participantes.length} participante(s)
                  </p>
                </div>
                <div className={styles.detailActions}>
                  {camp.status === 'AGUARDANDO' && (
                    <button
                      type="button"
                      className="btn"
                      onClick={gerarChave}
                      disabled={busy || participantes.length < 2}
                    >
                      Gerar chaveamento
                    </button>
                  )}
                  {camp.status === 'EM_ANDAMENTO' && (
                    <button type="button" className="btn" onClick={simularRodada} disabled={busy}>
                      {busy ? 'Simulando...' : 'Simular próxima rodada'}
                    </button>
                  )}
                </div>
              </div>

              {camp.status === 'AGUARDANDO' && !jaInscrito && (
                <div className={styles.joinBox}>
                  {escalacoes.length === 0 ? (
                    <p className="muted">
                      Você precisa ter uma escalação finalizada (11 atletas) para se inscrever.{' '}
                      <Link href="/jogar/formacao">Montar agora</Link>.
                    </p>
                  ) : (
                    <>
                      <select
                        value={escalacaoEscolhida}
                        onChange={(e) => setEscalacaoEscolhida(e.target.value)}
                      >
                        {escalacoes.map((esc) => (
                          <option key={idOf(esc)} value={idOf(esc)}>
                            {esc.nome || 'Escalação sem nome'}
                          </option>
                        ))}
                      </select>
                      <button type="button" className="btn ghost" onClick={inscrever} disabled={busy}>
                        Inscrever escalação
                      </button>
                    </>
                  )}
                </div>
              )}

              <div className={styles.partGrid}>
                {participantes.map((p) => (
                  <div key={p.id} className={styles.partCard}>
                    <strong>{p.nome}</strong>
                    <span className="muted">
                      {p.sub} · Força {p.forca}
                    </span>
                  </div>
                ))}
              </div>

              {rodadas.length > 0 && (
                <div className={styles.rounds}>
                  {rodadas.map((matches, r) => (
                    <div key={r} className={styles.roundCol}>
                      <h3>{roundName(totalRodadas, r)}</h3>
                      {matches.map((m) => {
                        const a = byId[m.participanteAId];
                        const b = byId[m.participanteBId];
                        const shown = m.status === 'FINALIZADA';
                        return (
                          <div key={m.id} className={styles.match}>
                            <div
                              className={`${styles.row} ${
                                shown && m.vencedorId === m.participanteAId ? styles.win : ''
                              }`}
                            >
                              <span>{a?.nome || 'A definir'}</span>
                              <b>{shown ? m.placarA : '–'}</b>
                            </div>
                            <div
                              className={`${styles.row} ${
                                shown && m.vencedorId === m.participanteBId ? styles.win : ''
                              }`}
                            >
                              <span>{b?.nome || 'A definir'}</span>
                              <b>{shown ? m.placarB : '–'}</b>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              {chaveamento?.campeao && (
                <div className={styles.champ}>
                  <span aria-hidden="true">🏆</span> Campeão:{' '}
                  <b>{chaveamento.campeao.nome}</b> ({chaveamento.campeao.sub})
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
