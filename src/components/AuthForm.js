'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import styles from './AuthForm.module.css';

export default function AuthForm({ mode }) {
  const isRegister = mode === 'register';
  const { usuario, ready, login, register } = useAuth();
  const router = useRouter();
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (ready && usuario) {
      router.replace('/');
    }
  }, [ready, usuario, router]);

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isRegister) await register(nome.trim(), email.trim(), senha);
      else await login(email.trim(), senha);
      router.replace('/');
    } catch (err) {
      setError(err.message || 'Algo deu errado.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className={styles.wrap}>
      <form className={styles.card} onSubmit={onSubmit}>
        <h1>{isRegister ? 'Criar conta' : 'Entrar'}</h1>
        <p className="muted">
          {isRegister
            ? 'Cadastre-se para montar seu time e disputar o mata-mata.'
            : 'Entre para girar a roleta e montar sua escalação.'}
        </p>

        {isRegister && (
          <label>
            Nome
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
              minLength={2}
              maxLength={100}
              autoComplete="name"
            />
          </label>
        )}
        <label>
          E-mail
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>
        <label>
          Senha
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            required
            minLength={isRegister ? 8 : 1}
            maxLength={72}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
          />
        </label>

        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}

        <button className="btn" type="submit" disabled={loading}>
          {loading ? 'Aguarde...' : isRegister ? 'Cadastrar' : 'Entrar'}
        </button>

        <p className={styles.alt}>
          {isRegister ? (
            <>
              Já tem conta? <Link href="/login">Entrar</Link>
            </>
          ) : (
            <>
              Ainda não tem conta? <Link href="/cadastro">Cadastre-se</Link>
            </>
          )}
        </p>
      </form>
    </main>
  );
}
