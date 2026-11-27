// Regras e utilitários do jogo (roleta, vagas, força do time e mata-mata).
import { idOf } from './api';

export const MAX_REGIROS = 5; // RN03: o usuário pode girar de novo até 5 vezes
export const MAX_JOGADORES_FORCA = 11;

/* ---------- utilidades ---------- */

export const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const norm = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

function hash(str) {
  let h = 0;
  for (let i = 0; i < String(str).length; i++) h = (h * 31 + String(str).charCodeAt(i)) | 0;
  return Math.abs(h);
}

/* ---------- atleta ---------- */

// A API (PDF) só documenta nome, numero e timeId. Se existirem nota/posição, usamos.
export function atletaNota(a) {
  const n = Number(a?.nota ?? a?.overall ?? a?.rating);
  if (Number.isFinite(n) && n > 0) return n;
  return 60 + (hash(idOf(a) ?? a?.nome) % 31); // fallback estável entre 60 e 90
}

export const atletaTemNota = (a) => Number.isFinite(Number(a?.nota ?? a?.overall ?? a?.rating));

export const atletaPosicaoId = (a) => a?.posicaoId ?? a?.posicao?.id ?? null;

export function atletaPosicaoNome(a) {
  if (a?.posicao?.nome) return a.posicao.nome;
  if (typeof a?.posicao === 'string') return a.posicao;
  return null;
}

/* ---------- formação e vagas ---------- */

export function buildSlots(formacao, posicoes = []) {
  const nameById = new Map(posicoes.map((p) => [idOf(p), p.nome]));
  const items = formacao?.posicoes ?? formacao?.formacaoPosicoes ?? [];
  const slots = [];
  items.forEach((it) => {
    const posicaoId = it.posicaoId ?? it.posicao?.id ?? (it.nome ? idOf(it) : null);
    const nome = it.posicao?.nome ?? it.nome ?? nameById.get(posicaoId) ?? 'Posição';
    const qtd = Math.max(1, Number(it.quantidade ?? it.vagas ?? 1) || 1);
    for (let i = 0; i < qtd; i++) slots.push({ key: String(slots.length), posicaoId, nome });
  });
  return slots;
}

// true / false quando dá para comparar; null quando não há informação de posição.
function slotMatches(slot, atleta) {
  const aId = atletaPosicaoId(atleta);
  if (aId && slot.posicaoId) return aId === slot.posicaoId;
  const aNome = atletaPosicaoNome(atleta);
  if (aNome && slot.nome && slot.nome !== 'Posição') return norm(aNome) === norm(slot.nome);
  return null;
}

// RN02: não pode haver dois atletas na mesma vaga.
// Retorna como o atleta pode entrar no time:
//  - auto: a posição dele é conhecida e há vaga livre
//  - free: a API não informa posição, o usuário escolhe a vaga
//  - blocked: a posição dele já está preenchida
export function slotOptions(atleta, slots, picks) {
  const empty = slots.filter((s) => !picks[s.key]);
  const results = empty.map((s) => ({ s, m: slotMatches(s, atleta) }));
  if (results.length && results.every((r) => r.m === null)) {
    return { mode: 'free', slots: empty };
  }
  const ok = results.filter((r) => r.m === true).map((r) => r.s);
  return ok.length ? { mode: 'auto', slots: ok } : { mode: 'blocked', slots: [] };
}

// Ordem das linhas no campo (ataque em cima, goleiro embaixo).
export function rowOrder(nome) {
  const n = norm(nome);
  if (/gol/.test(n)) return 0;
  if (/zag|lat|def|libero/.test(n)) return 1;
  if (/vol|meio|meia|armador/.test(n)) return 2;
  if (/ata|pont|centro|cent|extre|segundo/.test(n)) return 3;
  return 2;
}

/* ---------- força e mata-mata ---------- */

// Escopo: a força da escalação vem das notas dos atletas; vence a maior força.
export function strengthOf(atletas) {
  if (!atletas.length) return 60;
  const notas = atletas
    .map(atletaNota)
    .sort((a, b) => b - a)
    .slice(0, MAX_JOGADORES_FORCA);
  return Math.round((notas.reduce((s, n) => s + n, 0) / notas.length) * 10) / 10;
}

function simulateMatch(a, b) {
  let winner;
  let pens = false;
  if (a.forca > b.forca) winner = a;
  else if (b.forca > a.forca) winner = b;
  else {
    winner = Math.random() < 0.5 ? a : b; // empate de força: decide nos pênaltis
    pens = true;
  }
  const diff = Math.abs(a.forca - b.forca);
  let wg;
  let lg;
  if (pens) {
    wg = lg = randInt(0, 2);
  } else {
    wg = Math.min(6, 1 + Math.round(diff / 4) + randInt(0, 1));
    lg = randInt(0, Math.max(0, wg - 1));
  }
  return {
    a: a.id,
    b: b.id,
    scoreA: winner === a ? wg : lg,
    scoreB: winner === b ? wg : lg,
    winner: winner.id,
    pens,
  };
}

export function buildBracket(teams) {
  const rounds = [];
  let current = shuffle(teams);
  while (current.length > 1) {
    const matches = [];
    const next = [];
    for (let i = 0; i < current.length; i += 2) {
      const m = simulateMatch(current[i], current[i + 1]);
      matches.push(m);
      next.push(m.winner === current[i].id ? current[i] : current[i + 1]);
    }
    rounds.push(matches);
    current = next;
  }
  return rounds;
}

export function roundName(totalRounds, index) {
  const fromEnd = totalRounds - index;
  if (fromEnd === 1) return 'Final';
  if (fromEnd === 2) return 'Semifinal';
  if (fromEnd === 3) return 'Quartas de final';
  return `Rodada ${index + 1}`;
}

/* ---------- estado salvo no navegador ---------- */
// A API do PDF não devolve a escalação em andamento (formação, giro atual...),
// então o front guarda esse estado para o jogo sobreviver a um F5.

const gameKey = (id) => `fut_game_${id}`;
const bracketKey = (id) => `fut_bracket_${id}`;

export function loadGame(id) {
  try {
    return JSON.parse(localStorage.getItem(gameKey(id)) || 'null');
  } catch {
    return null;
  }
}

export function saveGame(id, game) {
  localStorage.setItem(gameKey(id), JSON.stringify(game));
  localStorage.setItem('fut_last_game', id);
}

export function lastGameId() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('fut_last_game');
}

export function loadBracket(id) {
  try {
    return JSON.parse(localStorage.getItem(bracketKey(id)) || 'null');
  } catch {
    return null;
  }
}

export function saveBracket(id, bracket) {
  localStorage.setItem(bracketKey(id), JSON.stringify(bracket));
}
