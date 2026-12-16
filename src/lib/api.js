// Cliente da API. Por padrão chama /backend/... (proxy configurado em next.config.mjs).

const BASE = (process.env.NEXT_PUBLIC_API_URL || '/backend').replace(/\/+$/, '');

const TOKEN_KEY = 'fut_token';
const USER_KEY = 'fut_usuario';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function saveSession({ token, usuario }) {
  if (typeof window === 'undefined') return;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  if (usuario) localStorage.setItem(USER_KEY, JSON.stringify(usuario));
}

export function loadSession() {
  if (typeof window === 'undefined') return { token: null, usuario: null };
  try {
    const usuario = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    return { token: getToken(), usuario };
  } catch {
    return { token: getToken(), usuario: null };
  }
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem('fut_last_game');

  // Remove jogos e chaveamentos em cache para evitar vazamento entre contas no mesmo navegador
  const keysToRemove = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && (k.startsWith('fut_game_') || k.startsWith('fut_bracket_'))) {
      keysToRemove.push(k);
    }
  }
  keysToRemove.forEach((k) => localStorage.removeItem(k));
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(
      'Não foi possível conectar à API. Confira se o backend está rodando.',
      0,
    );
  }

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }

  if (!res.ok) {
    if (res.status === 401 && auth) {
      clearSession();
      unauthorizedHandler?.();
    }
    const msg =
      (json &&
        typeof json === 'object' &&
        (json.message || json.mensagem || json.error || json.erro)) ||
      `Erro ${res.status}`;
    throw new ApiError(typeof msg === 'string' ? msg : `Erro ${res.status}`, res.status, json);
  }
  return json;
}

export function unwrap(json, keys = []) {
  if (json == null || Array.isArray(json) || typeof json !== 'object') return json;
  for (const k of [...keys, 'data', 'dados', 'resultado', 'result']) {
    if (json[k] !== undefined && json[k] !== null && typeof json[k] === 'object') {
      return json[k];
    }
  }
  return json;
}

export function asList(json, keys = []) {
  const v = unwrap(json, keys);
  if (Array.isArray(v)) return v;
  if (v && typeof v === 'object') {
    for (const k of keys) {
      if (Array.isArray(v[k])) return v[k];
    }
  }
  return [];
}

export const idOf = (o) => o?.id ?? o?.uuid ?? null;

export const api = {
  auth: {
    login: (email, senha) =>
      request('/auth/login', { method: 'POST', body: { email, senha }, auth: false }),
    register: (nome, email, senha) =>
      request('/auth/register', { method: 'POST', body: { nome, email, senha }, auth: false }),
    me: () => request('/auth/me'),
  },
  times: {
    list: () => request('/times'),
    get: (id) => request(`/times/${id}`),
  },
  atletas: {
    list: () => request('/atletas'),
    byTime: (timeId) => request(`/atletas/time/${timeId}`),
  },
  posicoes: {
    list: () => request('/posicoes'),
  },
  formacoes: {
    list: () => request('/formacoes'),
    get: (id) => request(`/formacoes/${id}`),
  },
  escalacoes: {
    list: () => request('/escalacoes'),
    byUsuario: (usuarioId) => request(`/escalacoes/usuario/${usuarioId}`),
    detalhes: (id) => request(`/escalacoes/${id}/detalhes`),
    create: (usuarioId, nome, formacaoId) =>
      request('/escalacoes', { method: 'POST', body: { usuarioId, nome, formacaoId } }),
    finalizar: (id) => request(`/escalacoes/${id}/finalizar`, { method: 'PATCH' }),
  },
  escalacaoAtletas: {
    add: (escalacaoId, atletaId, posicaoId, giroId) =>
      request('/escalacao-atletas', {
        method: 'POST',
        body: { escalacaoId, atletaId, posicaoId, giroId },
      }),
    byEscalacao: (escalacaoId) => request(`/escalacao-atletas/escalacao/${escalacaoId}`),
  },
  giros: {
    byEscalacao: (escalacaoId) => request(`/giros/escalacao/${escalacaoId}`),
    create: (escalacaoId, { eRegiro = false, giroAnteriorId } = {}) =>
      request('/giros', {
        method: 'POST',
        body: {
          escalacaoId,
          eRegiro,
          ...(eRegiro && giroAnteriorId ? { giroAnteriorId } : {}),
        },
      }),
  },
  campeonatos: {
    list: () => request('/campeonatos'),
    get: (id) => request(`/campeonatos/${id}`),
    participantes: (id) => request(`/campeonatos/${id}/participantes`),
    create: (nome) => request('/campeonatos', { method: 'POST', body: { nome } }),
    join: (campeonatoId, escalacaoId, usuarioId) =>
      request('/campeonatos/participantes', {
        method: 'POST',
        body: { campeonatoId, escalacaoId, usuarioId },
      }),
    solo: (escalacaoId, { nome, tamanho } = {}) =>
      request('/campeonatos/solo', {
        method: 'POST',
        body: {
          escalacaoId,
          ...(nome ? { nome } : {}),
          ...(tamanho ? { tamanho } : {}),
        },
      }),
    byEscalacao: (escalacaoId) => request(`/campeonatos/escalacao/${escalacaoId}`),
  },
  partidas: {
    chaveamento: (campeonatoId) => request(`/partidas/campeonato/${campeonatoId}`),
    gerar: (campeonatoId) =>
      request(`/partidas/campeonato/${campeonatoId}/gerar`, { method: 'POST' }),
    simularRodada: (campeonatoId) =>
      request(`/partidas/campeonato/${campeonatoId}/simular-rodada`, { method: 'POST' }),
    simularTudo: (campeonatoId) =>
      request(`/partidas/campeonato/${campeonatoId}/simular-tudo`, { method: 'POST' }),
  },
};
