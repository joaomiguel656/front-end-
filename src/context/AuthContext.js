'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  api,
  clearSession,
  loadSession,
  saveSession,
  setUnauthorizedHandler,
  unwrap,
} from '@/lib/api';

const AuthContext = createContext(null);

function decodeJwt(token) {
  try {
    const raw = token.split('.')[1];
    if (!raw) return null;
    let base64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4 !== 0) base64 += '=';
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

function parseLogin(json) {
  const body = unwrap(json);
  const token = json?.token ?? json?.accessToken ?? body?.token ?? body?.accessToken ?? null;
  let usuario = json?.usuario ?? json?.user ?? body?.usuario ?? body?.user ?? null;
  if (!usuario && body && (body.id || body.email)) usuario = body;
  if (!usuario && token) {
    const p = decodeJwt(token);
    if (p) usuario = { id: p.id ?? p.sub ?? p.userId, nome: p.nome ?? p.name, email: p.email };
  }
  return { token, usuario };
}

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [ready, setReady] = useState(false);
  const router = useRouter();

  // Escuta respostas 401 da API e limpa sessão automaticamente
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUsuario(null);
      router.replace('/login');
    });
    return () => setUnauthorizedHandler(null);
  }, [router]);

  // Valida a sessão salva via GET /auth/me ao carregar no cliente
  useEffect(() => {
    let active = true;
    const { token, usuario: storedUser } = loadSession();

    if (!token) {
      if (storedUser) clearSession();
      setUsuario(null);
      setReady(true);
      return;
    }

    // Exibe o usuário salvo enquanto valida com /auth/me
    if (storedUser?.id) {
      setUsuario(storedUser);
    }

    api.auth
      .me()
      .then((res) => {
        if (!active) return;
        const fresh = unwrap(res, ['usuario']);
        if (fresh?.id) {
          saveSession({ token, usuario: fresh });
          setUsuario(fresh);
        }
      })
      .catch((err) => {
        if (!active) return;
        // Só derruba a sessão em 401/404; em erro de rede (status 0), mantém sessão local se houver
        if (err?.status === 401 || err?.status === 404) {
          clearSession();
          setUsuario(null);
        }
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email, senha) => {
    const json = await api.auth.login(email.trim().toLowerCase(), senha);
    const { token, usuario: u } = parseLogin(json);
    if (!token || !u?.id) {
      throw new Error(
        'Login realizado, mas a API não devolveu token e usuário válidos. Confira /auth/login.',
      );
    }
    saveSession({ token, usuario: u });
    setUsuario(u);
    return u;
  }, []);

  const register = useCallback(
    async (nome, email, senha) => {
      const json = await api.auth.register(nome.trim(), email.trim().toLowerCase(), senha);
      const { token, usuario: u } = parseLogin(json);
      if (token && u?.id) {
        saveSession({ token, usuario: u });
        setUsuario(u);
        return u;
      }
      return login(email, senha);
    },
    [login],
  );

  const logout = useCallback(() => {
    clearSession();
    setUsuario(null);
  }, []);

  return (
    <AuthContext.Provider value={{ usuario, ready, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

// Use nas páginas que exigem login.
export function useRequireAuth() {
  const auth = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (auth.ready && !auth.usuario) router.replace('/login');
  }, [auth.ready, auth.usuario, router]);
  return auth;
}