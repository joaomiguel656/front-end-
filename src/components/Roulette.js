'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './Roulette.module.css';

const SPIN_MS = 4500;

// spin = { id, names: string[], targetIndex }
// A cada novo `spin.id` a roda gira até parar com o time sorteado sob o ponteiro.
export default function Roulette({ spin, onDone }) {
  const [rotation, setRotation] = useState(0);
  const [animate, setAnimate] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const names = spin?.names?.length ? spin.names : ['?', '?', '?', '?', '?', '?'];
  const n = names.length;
  const seg = 360 / n;

  useEffect(() => {
    if (!spin) return;
    setAnimate(false);
    setRotation(0);
    const target = 360 * 5 + (360 - (spin.targetIndex + 0.5) * seg);
    let raf2;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setAnimate(true);
        setRotation(target);
      });
    });
    const t = setTimeout(() => doneRef.current?.(), SPIN_MS + 150);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spin?.id]);

  const colors = ['#1d5a35', '#f1f7f2'];
  const gradient = `conic-gradient(${names
    .map((_, i) => {
      const c = n % 2 === 1 && i === n - 1 ? '#c99a0b' : colors[i % 2];
      return `${c} ${i * seg}deg ${(i + 1) * seg}deg`;
    })
    .join(', ')})`;

  return (
    <div className={styles.wrap}>
      <div className={styles.pointer} />
      <div
        className={styles.wheel}
        style={{
          background: gradient,
          transform: `rotate(${rotation}deg)`,
          transition: animate ? `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.7, 0.1, 1)` : 'none',
        }}
      >
        {names.map((name, i) => {
          const light = (n % 2 === 1 && i === n - 1) || i % 2 === 1;
          return (
            <span
              key={i}
              className={styles.label}
              style={{
                transform: `rotate(${(i + 0.5) * seg}deg) translateY(-118px)`,
                color: light ? '#0b2314' : '#f1f7f2',
              }}
            >
              {name.length > 13 ? `${name.slice(0, 12)}…` : name}
            </span>
          );
        })}
      </div>
      <div className={styles.hub}>⚽</div>
    </div>
  );
}
