'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import styles from './Header.module.css';

export default function Header() {
  const { usuario, logout } = useAuth();
  const router = useRouter();

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.logo}>
          <span aria-hidden="true">⚽</span> ROLETA <span>FC</span>
        </Link>
        {usuario && (
          <div className={styles.user}>
            <Link href="/campeonatos" className={styles.out}>
              Campeonatos PvP
            </Link>
            <span>{usuario.nome ?? usuario.email}</span>
            <button
              type="button"
              className={styles.out}
              onClick={() => {
                logout();
                router.replace('/login');
              }}
            >
              Sair
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
