'use client';

import { rowOrder } from '@/lib/game';
import styles from './Pitch.module.css';

// slots: [{ key, nome, posicaoId }]   picks: { [slotKey]: { atleta, time } }
// highlight: Set com as chaves das vagas que podem ser clicadas agora
export default function Pitch({ slots, picks = {}, highlight, onSlotClick }) {
  const rows = new Map();
  slots.forEach((s) => {
    const r = rowOrder(s.nome);
    if (!rows.has(r)) rows.set(r, []);
    rows.get(r).push(s);
  });
  // ataque em cima, goleiro embaixo
  const ordered = [...rows.entries()].sort((a, b) => b[0] - a[0]);

  return (
    <div className={styles.pitch}>
      <div className={styles.center} />
      <div className={styles.boxTop} />
      <div className={styles.boxBottom} />
      {ordered.map(([r, list]) => (
        <div key={r} className={styles.row}>
          {list.map((s) => {
            const pick = picks[s.key];
            const canClick = highlight?.has(s.key);
            return (
              <button
                key={s.key}
                type="button"
                disabled={!canClick}
                onClick={() => onSlotClick?.(s)}
                className={`${styles.slot} ${pick ? styles.filled : ''} ${
                  canClick ? styles.target : ''
                }`}
              >
                <span className={styles.shirt}>
                  {pick ? pick.atleta.nota ?? pick.atleta.numero ?? '•' : '+'}
                </span>
                <span className={styles.name}>
                  {pick ? pick.atleta.nome : s.nome}
                </span>
                {pick && <span className={styles.sub}>{pick.time?.nome}</span>}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
