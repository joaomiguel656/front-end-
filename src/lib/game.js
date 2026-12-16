// Regras e utilitários do jogo (roleta, vagas, força do time e hidratação do backend).
import { idOf } from './api.js';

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
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/* ---------- atleta ---------- */

export function atletaTemNota(a) {
  const raw = a?.nota ?? a?.overall ?? a?.rating;
  if (raw === null || raw === undefined || raw === '') return false;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0;
}

export function atletaNota(a) {
  const raw = a?.nota ?? a?.overall ?? a?.rating;
  const n = Number(raw);
  if (raw !== null && raw !== undefined && raw !== '' && Number.isFinite(n) && n > 0) {
    return n;
  }
  return 60;
}

/* ---------- formação e vagas ---------- */

export function buildSlots(formacao, posicoes = []) {
  const nameById = new Map(posicoes.map((p) => [String(idOf(p)), p.nome]));
  const items = formacao?.posicoes ?? formacao?.formacaoPosicoes ?? [];
  const slots = [];
  items.forEach((it) => {
    const posicaoId = it.posicaoId ?? idOf(it.posicao) ?? (it.nome ? idOf(it) : null);
    const nome =
      it.posicao?.nome ?? it.nome ?? (posicaoId != null ? nameById.get(String(posicaoId)) : null) ?? 'Posição';
    const qtd = Math.max(1, Number(it.quantidade ?? it.vagas ?? 1) || 1);
    for (let i = 0; i < qtd; i++) {
      slots.push({
        key: String(slots.length),
        posicaoId,
        numeroVaga: i + 1,
        nome,
      });
    }
  });
  return slots;
}

// Posicionamento livre: o usuário pode encaixar o atleta em qualquer vaga ainda livre da formação.
export function slotOptions(_atleta, slots, picks) {
  const empty = slots.filter((s) => !picks[s.key]);
  return empty.length ? { mode: 'free', slots: empty } : { mode: 'blocked', slots: [] };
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

/* ---------- força e nomes das fases ---------- */

// Escopo: a força da escalação vem das notas dos atletas; vence a maior força.
export function strengthOf(atletas) {
  const validas = atletas
    .filter(atletaTemNota)
    .map(atletaNota)
    .sort((a, b) => b - a)
    .slice(0, MAX_JOGADORES_FORCA);

  if (!validas.length) return 60;
  return Math.round((validas.reduce((s, n) => s + n, 0) / validas.length) * 10) / 10;
}

export function roundName(totalRounds, index) {
  const fromEnd = totalRounds - index;
  if (fromEnd === 1) return 'Final';
  if (fromEnd === 2) return 'Semifinal';
  if (fromEnd === 3) return 'Quartas de final';
  return `Rodada ${index + 1}`;
}

/* ---------- hidratação a partir do backend ---------- */

export function hydrateGameFromApi(detalhes) {
  const slots = buildSlots(detalhes.formacao || {});
  const picks = {};

  for (const reg of detalhes.atletas || []) {
    // Tenta casar pela posicaoId + numeroVaga exato; fallback para primeira vaga livre daquela posição
    const targetSlot =
      slots.find(
        (s) =>
          String(s.posicaoId) === String(reg.posicaoId) &&
          s.numeroVaga === reg.numeroVaga &&
          !picks[s.key],
      ) ||
      slots.find((s) => String(s.posicaoId) === String(reg.posicaoId) && !picks[s.key]) ||
      slots.find((s) => !picks[s.key]);

    if (targetSlot) {
      picks[targetSlot.key] = {
        atleta: reg.atleta || { id: reg.atletaId, nome: 'Atleta', nota: 60 },
        time: reg.time || null,
      };
    }
  }

  let current = null;
  if (detalhes.giroAberto && detalhes.giroAberto.time) {
    current = {
      time: {
        id: idOf(detalhes.giroAberto.time),
        nome: detalhes.giroAberto.time.nome,
        ano: detalhes.giroAberto.time.ano ?? null,
      },
      atletas: detalhes.giroAberto.atletas || [],
      giroId: idOf(detalhes.giroAberto),
    };
  }

  return {
    escalacaoId: idOf(detalhes),
    nome: detalhes.nome || 'Meu time',
    formacao: {
      id: idOf(detalhes.formacao),
      nome: detalhes.formacao?.nome || '',
      slots,
    },
    picks,
    current,
    drawn: (detalhes.giros || []).map((g) => g.timeId).filter(Boolean),
    regirosUsados: detalhes.regirosUsados ?? 0,
    status: detalhes.status === 'FINALIZADA' ? 'finalizada' : 'montando',
  };
}

/* ---------- cache local (fallback rápido) ---------- */

const gameKey = (id) => `fut_game_${id}`;

export function loadGame(id) {
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(localStorage.getItem(gameKey(id)) || 'null');
  } catch {
    return null;
  }
}

export function saveGame(id, game) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(gameKey(id), JSON.stringify(game));
  localStorage.setItem('fut_last_game', String(id));
}

export function lastGameId() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('fut_last_game');
}
