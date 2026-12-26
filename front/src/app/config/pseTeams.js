// ============================================================================
// pseTeams.js
// Fonte Única de Verdade (Single Source of Truth) das Equipes e Subequipes
// abertas para candidatura no Processo Seletivo Estudantil (PSE).
//
// POR QUE ESTE ARQUIVO FICA NO CÓDIGO E NÃO NO BANCO DE DADOS?
//   1. Economia de Leituras (Quota Gratuita do Firebase): A tela de cadastro
//      (/signup) é pública. Manter esta lista estática no Front-end evita gastar
//      leituras extras no Firestore a cada visitante que abre a página.
//   2. Segurança do Catálogo Completo: O documento `/config/cargos` guarda todos
//      os 61 cargos internos (Diretoria, Liderança, Gestão) e é bloqueado para
//      usuários não logados. Aqui expomos apenas as opções públicas de Trainee.
//   3. Reaproveitamento Centralizado: Tanto o Cadastro (`Signup.jsx`), quanto o
//      Resumo da Inscrição (`ApplicationSummaryPage.jsx`) e o Serviço de Criação
//      de Conta (`authService.js`) importam esta mesma lista.
// ============================================================================

/**
 * Mapa amigável que traduz a sigla técnica do Capítulo IEEE para o nome
 * popular da equipe usado pelos estudantes no dia a dia.
 * - CS  -> WolfByte
 * - RAS -> WolfBotz
 */
export const EQUIPE_DISPLAY_NAMES = {
  CS: 'WolfByte',
  RAS: 'WolfBotz',
};

/**
 * Converte a sigla técnica ('CS' ou 'RAS') no nome amigável ('WolfByte' ou 'WolfBotz').
 * Caso receba outro valor, devolve o próprio texto sem quebrar a tela.
 *
 * @param {string} siglaOuNome - Ex: 'CS', 'RAS', 'WolfByte'
 * @returns {string} Nome amigável para exibição na interface
 */
export function formatEquipeDisplayName(siglaOuNome) {
  if (!siglaOuNome || typeof siglaOuNome !== 'string') return '';
  const chave = siglaOuNome.trim().toUpperCase();
  return EQUIPE_DISPLAY_NAMES[chave] ?? siglaOuNome.trim();
}

/**
 * Lista oficial das 7 subequipes abertas no PSE atual (WolfByte e WolfBotz).
 * Cada opção já sabe a qual equipe-mãe ('CS' ou 'RAS'), subequipe e ID de cargo
 * oficial de Trainee ela corresponde no catálogo `/config/cargos`.
 */
export const PSE_TEAM_OPTIONS = [
  // ─── WolfByte (Capítulo CS) ───
  {
    value: 'WolfByteIA',
    label: 'WolfByte - IA',
    equipe: 'CS',
    equipeNome: 'WolfByte',
    subequipe: 'IA',
    traineeCargoId: 'CS-TEC-GER-TRA',
  },
  {
    value: 'WolfByteWeb',
    label: 'WolfByte - Web',
    equipe: 'CS',
    equipeNome: 'WolfByte',
    subequipe: 'Web',
    traineeCargoId: 'CS-TEC-GER-TRA',
  },
  {
    value: 'WolfByteHardware',
    label: 'WolfByte - Hardware',
    equipe: 'CS',
    equipeNome: 'WolfByte',
    subequipe: 'Hardware',
    traineeCargoId: 'CS-TEC-GER-TRA',
  },
  {
    value: 'WolfByteGames',
    label: 'WolfByte - Games',
    equipe: 'CS',
    equipeNome: 'WolfByte',
    subequipe: 'Games',
    traineeCargoId: 'CS-TEC-GER-TRA',
  },

  // ─── WolfBotz (Capítulo RAS) ───
  {
    value: 'WolfBotzCombate',
    label: 'WolfBotz - Combate',
    equipe: 'RAS',
    equipeNome: 'WolfBotz',
    subequipe: 'Combate',
    traineeCargoId: 'RAS-TEC-GER-TRA',
  },
  {
    value: 'WolfBotzSeguidorDeLinha',
    label: 'WolfBotz - Seguidor de Linha',
    equipe: 'RAS',
    equipeNome: 'WolfBotz',
    subequipe: 'Seguidor de Linha',
    traineeCargoId: 'RAS-TEC-GER-TRA',
  },
  {
    value: 'WolfBotzSumo',
    label: 'WolfBotz - Sumô',
    equipe: 'RAS',
    equipeNome: 'WolfBotz',
    subequipe: 'Sumô',
    traineeCargoId: 'RAS-TEC-GER-TRA',
  },
];

// Apelidos legados para manter compatibilidade com inscrições antigas no banco
const LEGACY_TEAM_ALIASES = {
  WolfBotzMiniSumo: {
    value: 'WolfBotzSumo',
    label: 'WolfBotz - Sumô',
    equipe: 'RAS',
    equipeNome: 'WolfBotz',
    subequipe: 'Sumô',
    traineeCargoId: 'RAS-TEC-GER-TRA',
  },
};

/**
 * Busca os metadados completos de uma opção de equipe pelo seu `value` (ex: 'WolfByteIA').
 */
export function getPseTeamOptionByValue(teamValue) {
  if (!teamValue || typeof teamValue !== 'string') return null;
  const trimmed = teamValue.trim();
  return (
    PSE_TEAM_OPTIONS.find((opt) => opt.value === trimmed) ??
    LEGACY_TEAM_ALIASES[trimmed] ??
    null
  );
}

/**
 * Retorna o rótulo amigável (ex: "WolfByte - IA") a partir do valor salvo na inscrição.
 */
export function getPseTeamOptionLabel(teamValue) {
  const found = getPseTeamOptionByValue(teamValue);
  return found ? found.label : teamValue || 'Não informada';
}

/**
 * Monta automaticamente o vínculo inicial de Trainee (`cargosAtivos[0]` e `equipes[0]`)
 * no momento em que o candidato conclui sua inscrição em `/signup`.
 *
 * Exemplo de retorno para 'WolfByteIA':
 * {
 *   equipe: 'CS',
 *   equipeNome: 'WolfByte',
 *   subequipe: 'IA',
 *   cargoItem: {
 *     id: 'CS-TEC-GER-TRA',
 *     equipe: 'CS',
 *     subequipe: 'IA',
 *     area: 'Geral',
 *     nome: 'Trainee',
 *     nivelAcesso: 'trainee',
 *   }
 * }
 */
export function resolveInitialTraineeCargo(teamValue) {
  const found = getPseTeamOptionByValue(teamValue);

  if (found) {
    return {
      equipe: found.equipe,
      equipeNome: found.equipeNome,
      subequipe: found.subequipe,
      cargoItem: {
        id: found.traineeCargoId,
        equipe: found.equipe,
        subequipe: found.subequipe,
        area: 'Geral',
        nome: 'Trainee',
        nivelAcesso: 'trainee',
      },
    };
  }

  // Fallback seguro caso venha algum valor inesperado
  const isRas = String(teamValue ?? '').toUpperCase().includes('BOTZ') ||
    String(teamValue ?? '').toUpperCase() === 'RAS';
  const equipe = isRas ? 'RAS' : 'CS';

  return {
    equipe,
    equipeNome: formatEquipeDisplayName(equipe),
    subequipe: 'Geral',
    cargoItem: {
      id: isRas ? 'RAS-TEC-GER-TRA' : 'CS-TEC-GER-TRA',
      equipe,
      subequipe: 'Geral',
      area: 'Geral',
      nome: 'Trainee',
      nivelAcesso: 'trainee',
    },
  };
}

