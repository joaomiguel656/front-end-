'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, clearSession, loadSession, saveSession, unwrap } from '@/lib/api';

const AuthContext = createContext(null);

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(escape(atob(payload))));
  } catch {
    return null;
  }
}

// O PDF diz que o login devolve "normalmente token e usuário, se implementados".
// Aqui aceitamos as variações mais comuns.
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

  // A sessão só pode ser lida no cliente (localStorage não existe no servidor).
  useEffect(() => {
    const { usuario } = loadSession();
    setUsuario(usuario);
    setReady(true);
  }, []);

  const login = useCallback(async (email, senha) => {
    const json = await api.auth.login(email, senha);
    const { token, usuario: u } = parseLogin(json);
    if (!u?.id) {
      throw new Error(
        'Login feito, mas a API não devolveu o usuário (id). Confira a resposta de /auth/login.',
      );
    }
    saveSession({ token, usuario: u });
    setUsuario(u);
    return u;
  }, []);

  const register = useCallback(
    async (nome, email, senha) => {
      await api.auth.register(nome, email, senha);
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