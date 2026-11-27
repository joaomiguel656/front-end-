'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRequireAuth } from '@/context/AuthContext';
import { lastGameId, loadGame } from '@/lib/game';
import styles from './home.module.css';

export default function HomePage() {
  const { usuario, ready } = useRequireAuth();
  const [resume, setResume] = useState(null);

  useEffect(() => {
    const id = lastGameId();
    if (!id) return;
    const g = loadGame(id);
    if (g) setResume({ id, g });
  }, []);

  if (!ready || !usuario) return <div className="center-screen">Carregando...</div>;

  const filled = resume ? Object.keys(resume.g.picks || {}).length : 0;
  const total = resume ? resume.g.formacao?.slots?.length || 0 : 0;
  const complete = resume && total > 0 && filled >= total;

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
        preencha o elenco e encare o mata-mata contra outros times históricos.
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
            Continuar ({filled}/{total})
          </Link>
        )}
      </div>

      <ul className={styles.rules}>
        <li>
          <b>1 jogador por time</b>
          <span>Cada time sorteado rende uma única escolha.</span>
        </li>
        <li>
          <b>Posição não repete</b>
          <span>Preencheu a vaga, ela está fechada.</span>
        </li>
        <li>
          <b>5 giros extras</b>
          <span>Não gostou do time? Gire de novo.</span>
        </li>
      </ul>
    </main>
  );
}
