'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, asList, idOf, unwrap } from '@/lib/api';
import { useRequireAuth } from '@/context/AuthContext';
import { buildSlots, saveGame } from '@/lib/game';
import styles from './formacao.module.css';

function summary(slots) {
  const count = new Map();
  slots.forEach((s) => count.set(s.nome, (count.get(s.nome) || 0) + 1));
  return [...count.entries()].map(([nome, n]) => `${n} ${nome}`).join(' · ');
}

export default function FormacaoPage() {
  const { usuario, ready } = useRequireAuth();
  const router = useRouter();
  const [formacoes, setFormacoes] = useState([]);
  const [posicoes, setPosicoes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [nome, setNome] = useState('Meu time');
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!usuario) return;
    (async () => {
      try {
        const [f, p] = await Promise.all([api.formacoes.list(), api.posicoes.list()]);
        setFormacoes(asList(f, ['formacoes']));
        setPosicoes(asList(p, ['posicoes']));
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [usuario]);

  const cards = useMemo(
    () => formacoes.map((f) => ({ f, slots: buildSlots(f, posicoes) })),
    [formacoes, posicoes],
  );

  async function start(e) {
    e?.preventDefault();
    if (!selected || starting) return;
    setError('');
    setStarting(true);
    try {
      let formacao = selected;
      let slots = buildSlots(formacao, posicoes);
      if (!slots.length) {
        formacao = unwrap(await api.formacoes.get(idOf(selected)), ['formacao']);
        slots = buildSlots(formacao, posicoes);
      }
      if (!slots.length) {
        throw new Error('Essa formação não tem posições cadastradas.');
      }

      const nomeFinal = nome.trim() || 'Meu time';
      const created = unwrap(
        await api.escalacoes.create(usuario.id, nomeFinal, idOf(selected)),
        ['escalacao'],
      );
      const escalacaoId = idOf(created);
      if (!escalacaoId) throw new Error('A API não devolveu o id da escalação criada.');

      saveGame(escalacaoId, {
        escalacaoId,
        nome: nomeFinal,
        formacao: { id: idOf(selected), nome: selected.nome, slots },
        picks: {},
        current: null,
        drawn: [],
        regirosUsados: 0,
        status: 'montando',
      });
      router.push(`/jogar/${escalacaoId}`);
    } catch (err) {
      setError(err.message);
      setStarting(false);
    }
  }

  if (!ready || !usuario) return <div className="center-screen">Carregando...</div>;

  return (
    <main className="container">
      <h1 className={styles.title}>Escolha a formação</h1>
      <p className="muted">Ela define as 11 vagas do seu time. Você posiciona cada craque livremente.</p>

      {error && (
        <div className="error" role="alert" style={{ marginTop: 16 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="center-screen">Carregando formações...</div>
      ) : cards.length === 0 && !error ? (
        <div className="center-screen">Nenhuma formação cadastrada na API.</div>
      ) : (
        <div className={styles.grid}>
          {cards.map(({ f, slots }) => {
            const active = selected != null && idOf(selected) === idOf(f);
            return (
              <button
                key={idOf(f)}
                type="button"
                aria-pressed={active}
                className={`${styles.card} ${active ? styles.active : ''}`}
                onClick={() => setSelected(f)}
              >
                <strong>{f.nome}</strong>
                <span>{slots.length ? summary(slots) : 'Toque para selecionar'}</span>
              </button>
            );
          })}
        </div>
      )}

      <form className={styles.footer} onSubmit={start}>
        <label>
          Nome da escalação
          <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={100} />
        </label>
        <button className="btn big" type="submit" disabled={!selected || starting}>
          {starting ? 'Criando...' : 'Começar'}
        </button>
      </form>
    </main>
  );
}
