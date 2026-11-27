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
          ⚽ ROLETA <span>FC</span>
        </Link>
        {usuario && (
          <div className={styles.user}>
            <span>{usuario.nome ?? usuario.email}</span>
            <button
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
