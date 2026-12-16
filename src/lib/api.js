// Cliente da API. Todas as rotas vêm do PDF "Documentação da API".
// Por padrão chama /backend/... (proxy configurado em next.config.mjs).

const BASE = process.env.NEXT_PUBLIC_API_URL || '/backend';

const TOKEN_KEY = 'fut_token';
const USER_KEY = 'fut_usuario';



export function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function saveSession({ token, usuario }) {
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
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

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
    const msg =
      (json && typeof json === 'object' &&
        (json.message || json.mensagem || json.error || json.erro)) ||
      `Erro ${res.status}`;
    throw new ApiError(typeof msg === 'string' ? msg : `Erro ${res.status}`, res.status, json);
  }
  return json;
}

// O PDF diz "mensagem + dados", mas não fixa o formato.
// Estes helpers aceitam tanto o objeto direto quanto { message, data: ... }.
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
  return Array.isArray(v) ? v : [];
}

export const idOf = (o) => o?.id ?? o?.uuid ?? null;

export const api = {
  auth: {
    login: (email, senha) => request('/auth/login', { method: 'POST', body: { email, senha } }),
    register: (nome, email, senha) =>
      request('/auth/register', { method: 'POST', body: { nome, email, senha } }),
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
    // formacaoId não está no PDF, mas o escopo diz que a escalação "usa" uma formação.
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
    create: (escalacaoId, { eRegiro = false, giroAnteriorId } = {}) =>
      request('/giros', {
        method: 'POST',
        body: { escalacaoId, eRegiro, giroAnteriorId },
      }),
  },
  campeonatos: {
    create: (nome) => request('/campeonatos', { method: 'POST', body: { nome } }),
  
join: (campeonatoId, escalacaoId, usuarioId) =>
  request('/campeonatos/participantes', {
    method: 'POST',
    body: { campeonatoId, escalacaoId, usuarioId },
  }),

  },
};
