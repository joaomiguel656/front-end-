'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, asList, idOf } from '@/lib/api';
import { useRequireAuth } from '@/context/AuthContext';
import { lastGameId, loadGame } from '@/lib/game';
import styles from './home.module.css';

export default function HomePage() {
  const { usuario, ready } = useRequireAuth();
  const [resume, setResume] = useState(null);

  useEffect(() => {
    if (!usuario?.id) return;
    let active = true;

    const id = lastGameId();
    if (id) {
      const g = loadGame(id);
      if (g) {
        setResume({
          id,
          nome: g.nome,
          filled: Object.keys(g.picks || {}).length,
          total: g.formacao?.slots?.length || 11,
          finalizada: g.status === 'finalizada',
        });
        return;
      }
    }

    // Fallback no backend: recupera a escalação mais recente do usuário
    api.escalacoes
      .byUsuario(usuario.id)
      .then((raw) => {
        if (!active) return;
        const lista = asList(raw, ['escalacoes']);
        if (!lista.length) return;
        const sorted = [...lista].sort(
          (a, b) => new Date(b.criadaEm || 0) - new Date(a.criadaEm || 0),
        );
        const ultima = sorted[0];
        const eid = idOf(ultima);
        if (!eid) return;
        setResume({
          id: eid,
          nome: ultima.nome || 'Meu time',
          filled: ultima.status === 'FINALIZADA' ? 11 : null,
          total: 11,
          finalizada: ultima.status === 'FINALIZADA',
        });
      })
      .catch(() => {
        /* silencioso na home */
      });

    return () => {
      active = false;
    };
  }, [usuario?.id]);

  if (!ready || !usuario) return <div className="center-screen">Carregando...</div>;

  const complete = resume && (resume.finalizada || (resume.filled != null && resume.filled >= resume.total));

  return (
    <main className={styles.hero}>
      <p className={styles.kicker}>Olá, {usuario.nome ?? 'craque'}</p>
      <h1>
        Gire a roleta.
        <br />
        <span>Monte o time.</span>
        <br />
        Seja campeão.
      </h1>
      <p className={styles.lead}>
        A roleta sorteia um time histórico de um ano específico. Escolha o melhor jogador dele,
        preencha o elenco e encare o mata-mata solo ou contra outros jogadores.
      </p>

      <div className={styles.actions}>
        <Link href="/jogar/formacao" className="btn big">
          Jogar
        </Link>
        {resume && (
          <Link
            href={complete ? `/jogar/${resume.id}/mata-mata` : `/jogar/${resume.id}`}
            className="btn big ghost"
          >
            {resume.filled != null
              ? `Continuar (${resume.filled}/${resume.total})`
              : `Continuar: ${resume.nome}`}
          </Link>
        )}
        <Link href="/campeonatos" className="btn big ghost">
          Campeonatos PvP
        </Link>
      </div>

      <ul className={styles.rules}>
        <li>
          <b>1 jogador por time</b>
          <span>Cada time sorteado rende uma única escolha.</span>
        </li>
        <li>
          <b>Posicionamento livre</b>
          <span>Encaixe cada atleta em qualquer vaga livre da formação.</span>
        </li>
        <li>
          <b>5 giros extras</b>
          <span>Não gostou do time? Gire de novo.</span>
        </li>
      </ul>
    </main>
  );
}
