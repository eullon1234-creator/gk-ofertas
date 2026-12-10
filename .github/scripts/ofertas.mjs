#!/usr/bin/env node
/* Validação e limpeza do catálogo data/ofertas.json (sem dependências).
 *
 * Uso:
 *   node .github/scripts/ofertas.mjs validar   -> confere o arquivo; sai com erro se algo estiver quebrado
 *   node .github/scripts/ofertas.mjs limpar    -> remove ofertas vencidas e regrava o arquivo
 *
 * As categorias abaixo precisam ficar iguais às de CATEGORY_DEFINITIONS em scripts/app.js.
 */
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILE = path.join(ROOT, 'data', 'ofertas.json');

// Sem expiraEm, o site considera a oferta válida por 72h a partir de criadoEm.
const OFFER_TTL_MS = 72 * 60 * 60 * 1000;

const CATEGORIAS_VALIDAS = new Set([
  'Celulares & Tech',
  'Casa & Cozinha',
  'Áudio & Games',
  'Moda & Beleza',
  'Beleza & Cabelo',
  'Joias & Acessórios',
  'Cuidados Pessoais',
  'Esporte & Lazer',
  'Bebês & Crianças',
  'Automotivo',
  'Pet Shop',
  'Utilidades',
]);

const isNonEmptyString = (v) => typeof v === 'string' && v.trim() !== '';
const isValidDate = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isHttpsUrl = (v) => {
  if (!isNonEmptyString(v)) return false;
  try {
    return new URL(v).protocol === 'https:';
  } catch {
    return false;
  }
};

const loadWarnings = [];

function loadCatalog() {
  const raw = readFileSync(FILE, 'utf8').replace(/^\uFEFF/, '');
  try {
    return JSON.parse(raw);
  } catch (error) {
    // O site tolera vírgula sobrando antes de } ou ]; aqui isso vira só um aviso.
    try {
      const data = JSON.parse(raw.replace(/,\s*([}\]])/g, '$1'));
      loadWarnings.push('JSON com vírgula sobrando antes de } ou ] — o site tolera, mas vale corrigir.');
      return data;
    } catch {
      throw new Error(`JSON inválido em data/ofertas.json: ${error.message}`);
    }
  }
}

function getExpiryMs(oferta) {
  if (isValidDate(oferta.expiraEm)) return Date.parse(oferta.expiraEm);
  if (isValidDate(oferta.criadoEm)) return Date.parse(oferta.criadoEm) + OFFER_TTL_MS;
  return null;
}

function validar(data) {
  const errors = [];
  const warnings = [...loadWarnings];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { errors: ['A raiz do arquivo precisa ser um objeto { "atualizadoEm", "ofertas": [...] }.'], warnings };
  }
  if (!Array.isArray(data.ofertas)) {
    return { errors: ['O campo "ofertas" precisa ser uma lista.'], warnings };
  }
  if (!isValidDate(data.atualizadoEm)) {
    warnings.push('"atualizadoEm" ausente ou com data inválida.');
  }

  const ids = new Map();
  data.ofertas.forEach((o, index) => {
    const ref = `Oferta #${index + 1}${isNonEmptyString(o?.id) ? ` (${o.id})` : ''}`;
    const err = (msg) => errors.push(`${ref}: ${msg}`);
    const warn = (msg) => warnings.push(`${ref}: ${msg}`);

    if (!o || typeof o !== 'object' || Array.isArray(o)) {
      err('precisa ser um objeto.');
      return;
    }

    if (!isNonEmptyString(o.id)) {
      err('"id" é obrigatório.');
    } else if (ids.has(o.id)) {
      err(`"id" repetido (também usado na oferta #${ids.get(o.id)}).`);
    } else {
      ids.set(o.id, index + 1);
    }

    if (!isNonEmptyString(o.titulo)) err('"titulo" é obrigatório.');
    if (!isNonEmptyString(o.loja)) err('"loja" é obrigatória.');

    if (!CATEGORIAS_VALIDAS.has(o.categoria)) {
      err(`"categoria" inválida: ${JSON.stringify(o.categoria)}. Use uma de: ${[...CATEGORIAS_VALIDAS].join(', ')}.`);
    }

    if (typeof o.precoAtual !== 'number' || !Number.isFinite(o.precoAtual) || o.precoAtual <= 0) {
      err(`"precoAtual" precisa ser um número maior que zero (ex.: 99.90), recebido ${JSON.stringify(o.precoAtual)}.`);
    }
    if (o.precoAntigo !== null && o.precoAntigo !== undefined) {
      if (typeof o.precoAntigo !== 'number' || !Number.isFinite(o.precoAntigo)) {
        err(`"precoAntigo" precisa ser número ou null, recebido ${JSON.stringify(o.precoAntigo)}.`);
      } else if (typeof o.precoAtual === 'number' && o.precoAntigo <= o.precoAtual) {
        warn('"precoAntigo" não é maior que "precoAtual" — o desconto não vai aparecer.');
      }
    }

    if (!isHttpsUrl(o.link)) err(`"link" precisa ser uma URL https válida, recebido ${JSON.stringify(o.link)}.`);
    if (!isHttpsUrl(o.imagem)) warn('"imagem" ausente ou não é uma URL https — o site vai usar a imagem padrão.');

    if (!isValidDate(o.criadoEm)) err(`"criadoEm" precisa ser uma data ISO válida, recebido ${JSON.stringify(o.criadoEm)}.`);
    if (o.expiraEm !== undefined && o.expiraEm !== null && o.expiraEm !== '') {
      if (!isValidDate(o.expiraEm)) {
        err(`"expiraEm" com data inválida: ${JSON.stringify(o.expiraEm)}.`);
      } else if (isValidDate(o.criadoEm) && Date.parse(o.expiraEm) <= Date.parse(o.criadoEm)) {
        err('"expiraEm" precisa ser depois de "criadoEm".');
      }
    }

    if (o.destaque !== undefined && typeof o.destaque !== 'boolean') err('"destaque" precisa ser true ou false.');
    if (o.cupom !== undefined && typeof o.cupom !== 'string') err('"cupom" precisa ser texto ("" quando não houver).');
    if (o.beneficios !== undefined && (!Array.isArray(o.beneficios) || o.beneficios.some((b) => typeof b !== 'string'))) {
      err('"beneficios" precisa ser uma lista de textos.');
    }

    const expiry = getExpiryMs(o);
    if (expiry !== null && expiry <= Date.now()) warn('já está vencida (será removida na limpeza automática).');
  });

  return { errors, warnings };
}

function limpar(data) {
  const now = Date.now();
  const antes = data.ofertas.length;
  const removidas = [];
  data.ofertas = data.ofertas.filter((o) => {
    const expiry = getExpiryMs(o);
    const vencida = expiry !== null && expiry <= now;
    if (vencida) removidas.push(o.id || o.titulo || '(sem id)');
    return !vencida;
  });
  return { antes, depois: data.ofertas.length, removidas };
}

function summary(markdown) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}

function main() {
  const mode = process.argv[2] || 'validar';
  let data;
  try {
    data = loadCatalog();
  } catch (error) {
    console.error(`::error file=data/ofertas.json::${error.message}`);
    summary(`### ❌ Catálogo quebrado\n\n${error.message}`);
    process.exit(1);
  }

  if (mode === 'validar') {
    const { errors, warnings } = validar(data);
    warnings.forEach((w) => console.log(`::warning file=data/ofertas.json::${w}`));
    errors.forEach((e) => console.log(`::error file=data/ofertas.json::${e}`));
    const total = data.ofertas?.length ?? 0;
    console.log(`\n${total} ofertas • ${errors.length} erro(s) • ${warnings.length} aviso(s)`);
    summary(
      [
        errors.length ? '### ❌ Catálogo com erros' : '### ✅ Catálogo válido',
        '',
        `${total} ofertas • ${errors.length} erro(s) • ${warnings.length} aviso(s)`,
        '',
        ...errors.map((e) => `- ❌ ${e}`),
        ...warnings.map((w) => `- ⚠️ ${w}`),
      ].join('\n')
    );
    process.exit(errors.length ? 1 : 0);
  }

  if (mode === 'limpar') {
    const { antes, depois, removidas } = limpar(data);
    if (removidas.length === 0) {
      console.log(`Nenhuma oferta vencida (${antes} ofertas).`);
      summary(`### 🧹 Nenhuma oferta vencida (${antes} ofertas)`);
      return;
    }
    writeFileSync(FILE, `${JSON.stringify(data, null, 2)}\n`);
    console.log(`Removidas ${removidas.length} ofertas vencidas (${antes} -> ${depois}):`);
    removidas.forEach((id) => console.log(`- ${id}`));
    summary(`### 🧹 ${removidas.length} ofertas vencidas removidas (${antes} → ${depois})\n\n${removidas.map((id) => `- ${id}`).join('\n')}`);
    return;
  }

  console.error(`Modo desconhecido: ${mode}. Use "validar" ou "limpar".`);
  process.exit(2);
}

main();
