// ============================================================================
// systemService.js
// Serviço de Governança do Semestre Global do Ramo Estudantil IEEE CEFET/RJ.
//
// Por que este arquivo existe?
//   O Ramo IEEE funciona o ano inteiro (projetos, capacitações, coleta de PCH),
//   mesmo nos meses em que NÃO existe um PSE aberto. Por isso, o aplicativo
//   mantém um documento único no Firestore (/config/system) como "relógio oficial".
//
// Como funciona o cálculo de semestreIndex:
//   Como cada ano tem 2 semestres (.1 e .2), convertemos "AAAA.P" na fórmula:
//     semestreIndex = ano * 2 + (periodo - 1)
//   Exemplos:
//     "2026.1" -> 2026 * 2 + 0 = 4052
//     "2026.2" -> 2026 * 2 + 1 = 4053 (+1 semestre)
//     "2027.1" -> 2027 * 2 + 0 = 4054 (+1 semestre, sem quebrar na virada do ano!)
//   Isso permite calcular a carência de 6 meses (2 semestres) para banca avaliadora
//   com uma simples subtração inteira, tanto no React quanto no firestore.rules.
// ============================================================================

import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';

const SYSTEM_CONFIG_COLLECTION = 'config';
const SYSTEM_CONFIG_DOC_ID = 'system';

// Gera uma sugestão inicial baseada na data atual APENAS como fallback seguro
// caso o documento /config/system ainda não tenha sido salvo pela primeira vez.
export function getDefaultSemesterFromDate(referenceDate = new Date()) {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth() + 1; // 1 (jan) a 12 (dez)
  const period = month >= 7 ? 2 : 1;
  return `${year}.${period}`;
}

// Valida uma string no padrão "AAAA.1" ou "AAAA.2" (aceitando também legado "AA.P")
// e retorna suas partes numéricas + semestreIndex sequencial.
// Retorna null caso o formato seja inválido (ex: "2026.3" ou texto solto).
export function parseSemesterString(semestre) {
  if (!semestre) return null;

  const raw = String(semestre).trim();
  const normalized = /^\d{2}\.(1|2)$/.test(raw) ? `20${raw}` : raw;

  const match = /^(\d{4})\.(1|2)$/.exec(normalized);
  if (!match) return null;

  const ano = Number(match[1]);
  const periodo = Number(match[2]);

  if (ano < 2000 || ano > 2099) return null;

  const semestreIndex = ano * 2 + (periodo - 1);

  return {
    semestreAtivo: `${ano}.${periodo}`,
    ano,
    periodo,
    semestreIndex,
  };
}

// Calcula qual é o PRÓXIMO semestre acadêmico (ex: "2026.1" -> "2026.2" -> "2027.1")
export function getNextSemesterString(semestre) {
  const parsed = parseSemesterString(semestre) ?? parseSemesterString(getDefaultSemesterFromDate());
  if (!parsed) return getDefaultSemesterFromDate();

  if (parsed.periodo === 1) {
    return `${parsed.ano}.2`;
  }
  return `${parsed.ano + 1}.1`;
}

// Calcula qual é o semestre ANTERIOR (ex: "2026.2" -> "2026.1"; "2026.1" -> "2025.2")
// Será usado também na Etapa 06 para o botão "Copiar PCH do Semestre Anterior".
export function getPreviousSemesterString(semestre) {
  const parsed = parseSemesterString(semestre) ?? parseSemesterString(getDefaultSemesterFromDate());
  if (!parsed) return getDefaultSemesterFromDate();

  if (parsed.periodo === 2) {
    return `${parsed.ano}.1`;
  }
  return `${parsed.ano - 1}.2`;
}

// Perfis que já exercem liderança/diretoria e NÃO precisam esperar carência para avaliar
const ROLES_ISENTOS_CARENCIA = ['lider', 'gestor', 'admin'];

// Calcula quantos semestres completos de casa um integrante possui em relação ao semestre ativo.
// Retorna null se algum dos dois semestres não estiver preenchido ou for inválido.
export function getSemestersTenureCount(semestreIngresso, semestreAtivo) {
  const ingresso = parseSemesterString(semestreIngresso);
  const ativo = parseSemesterString(semestreAtivo);

  if (!ingresso || !ativo) return null;

  return ativo.semestreIndex - ingresso.semestreIndex;
}

  // Regra Institucional de Antiguidade (1 semestre completo de vivência como membro):
  //   Ex: Aprovado no PSE "2026.2":
  //     - Em "2026.2": diferença = 0 -> false (ingressando)
  //     - Em "2027.1": diferença = 1 -> false (cumprindo seu 1º semestre como membro)
  //     - Em "2027.2": diferença = 2 -> true  (apto automaticamente para avaliar!)
  //
  // Exceção: 'lider', 'gestor' e 'admin' são isentos por já ocuparem cargos altos.
  export function isEligibleForEvaluator(semestreIngresso, semestreAtivo, role = null) {
    if (ROLES_ISENTOS_CARENCIA.includes(role)) {
      return true;
    }

    const diff = getSemestersTenureCount(semestreIngresso, semestreAtivo);
    return diff !== null && diff >= 2;
  }

  // Retorna um resumo completo da elegibilidade para mostrar badges explicativas na tela.
  export function getEvaluatorEligibilityDetails(semestreIngresso, semestreAtivo, role = null) {
    if (role === 'trainee') {
      return { eligible: false, reason: 'trainee', semestersDiff: null, unlockSemester: null };
    }

    if (ROLES_ISENTOS_CARENCIA.includes(role)) {
      return { eligible: true, reason: 'exempt_role', semestersDiff: null, unlockSemester: null };
    }

    const parsedIngresso = parseSemesterString(semestreIngresso);
    if (!parsedIngresso) {
      return { eligible: false, reason: 'missing_semester', semestersDiff: null, unlockSemester: null };
    }

    const diff = getSemestersTenureCount(semestreIngresso, semestreAtivo);
    // 1 semestre de vivência (+1) e libera no semestre seguinte (+2) -> ex: 2026.2 -> 2027.1 -> 2027.2
    const unlockSemester = getNextSemesterString(getNextSemesterString(parsedIngresso.semestreAtivo));

    if (diff !== null && diff >= 2) {
      return { eligible: true, reason: 'tenure_met', semestersDiff: diff, unlockSemester };
    }

    return { eligible: false, reason: 'in_grace_period', semestersDiff: diff, unlockSemester };
  }

  // Constrói o estado padrão seguro quando o banco ainda não tem /config/system
  // DIDÁTICO: A coleta da PCH permanece sempre aberta (sem trava manual), mantendo
  // os booleanos true por compatibilidade com o firestore.rules publicado.
  export function buildFallbackSystemConfig() {
    const fallbackStr = getDefaultSemesterFromDate();
    const parsed = parseSemesterString(fallbackStr);

    return {
      semestreAtivo: parsed.semestreAtivo,
      ano: parsed.ano,
      periodo: parsed.periodo,
      semestreIndex: parsed.semestreIndex,
      pchObrigatorio: true,
      pchAlertaHome: true,
      isInitialized: false,
      atualizadoEm: null,
      atualizadoPor: null,
    };
  }

  // Lê o documento único /config/system no Firestore (apenas 1 leitura por sessão)
  export async function getSystemConfig() {
    const ref = doc(db, SYSTEM_CONFIG_COLLECTION, SYSTEM_CONFIG_DOC_ID);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
      return buildFallbackSystemConfig();
    }

    const data = snap.data();
    const parsed = parseSemesterString(data.semestreAtivo);

    if (!parsed) {
      return buildFallbackSystemConfig();
    }

    // DIDÁTICO: Como não existe mais trava manual de coleta, a PCH é sempre considerada aberta.
    const pchObrigatorio = true;
    const pchAlertaHome = data.pchAlertaHome !== undefined ? Boolean(data.pchAlertaHome) : true;

    return {
      semestreAtivo: parsed.semestreAtivo,
      ano: data.ano ?? parsed.ano,
      periodo: data.periodo ?? parsed.periodo,
      semestreIndex: data.semestreIndex ?? parsed.semestreIndex,
      pchObrigatorio,
      pchAlertaHome,
      isInitialized: true,
      atualizadoEm: data.atualizadoEm ?? null,
      atualizadoPor: data.atualizadoPor ?? null,
    };
  }

  // Cria ou atualiza oficialmente o Semestre Global e as chaves de PCH.
  // No servidor, o firestore.rules exige cargo == 'admin' e valida os campos booleanos.
  export async function updateSystemConfig({
    semestreAtivo,
    pchObrigatorio = true,
    pchAlertaHome = true,
    uid,
  }) {
    const parsed = parseSemesterString(semestreAtivo);

    if (!parsed) {
      throw new Error('Formato de semestre inválido. Use AAAA.1 ou AAAA.2 (ex: 2026.1).');
    }

    const isPchOpen = Boolean(pchObrigatorio);
    const showHomeAlert =
      pchAlertaHome !== undefined ? Boolean(pchAlertaHome) : isPchOpen;

    const payload = {
      semestreAtivo: parsed.semestreAtivo,
      ano: parsed.ano,
      periodo: parsed.periodo,
      semestreIndex: parsed.semestreIndex,
      pchObrigatorio: isPchOpen,
      pchAlertaHome: showHomeAlert,
      atualizadoEm: serverTimestamp(),
      atualizadoPor: uid ?? null,
    };

    const ref = doc(db, SYSTEM_CONFIG_COLLECTION, SYSTEM_CONFIG_DOC_ID);
    await setDoc(ref, payload, { merge: true });

    return {
      ...payload,
      isInitialized: true,
    };
  }

