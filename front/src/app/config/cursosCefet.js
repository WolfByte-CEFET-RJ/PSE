// ============================================================================
// cursosCefet.js
// Mapeamento local das siglas de matrícula dos cursos de graduação do CEFET/RJ
// (campus Maracanã) para identificação automática no cadastro, sem leituras
// extras no Firebase Firestore.
//
// Observação: alguns cursos possuem 2 siglas devido a reformas curriculares
// no sistema acadêmico (SIE), ex: GAUT/GECA, GPRO/GPROD, GEEL/GEL, GTSI/WEB.
// ============================================================================

export const CURSOS_CEFET = {
  GADM: 'Administração',
  BCC: 'Ciência da Computação',
  GAMB: 'Engenharia Ambiental',
  GCIV: 'Engenharia Civil',
  GAUT: 'Engenharia de Controle e Automação',
  GECA: 'Engenharia de Controle e Automação',
  GPRO: 'Engenharia de Produção',
  GPROD: 'Engenharia de Produção',
  GTEL: 'Engenharia de Telecomunicações',
  GEEL: 'Engenharia Elétrica',
  GEL: 'Engenharia Elétrica',
  GELT: 'Engenharia Eletrônica',
  GMEC: 'Engenharia Mecânica',
  GFIS: 'Física',
  GLEA: 'Línguas Estrangeiras Aplicadas às Negociações Internacionais',
  GGAM: 'Gestão Ambiental',
  GTSI: 'Sistemas para Internet',
  WEB: 'Sistemas para Internet',
};

// Lista única de nomes de cursos (sem duplicatas) ordenada em PT-BR
export const CURSOS_CEFET_UNICOS = Array.from(new Set(Object.values(CURSOS_CEFET))).sort((a, b) =>
  a.localeCompare(b, 'pt-BR')
);

// Opções prontas para uso no componente <Select />
export const CURSOS_CEFET_OPTIONS = CURSOS_CEFET_UNICOS.map((curso) => ({
  value: curso,
  label: curso,
}));

// Extrai de 3 a 5 letras maiúsculas no final da matrícula
const SUFIXO_CURSO_REGEX = /([A-Z]{3,5})$/;
// Matrícula antiga composta apenas por números (6 ou mais dígitos)
const MATRICULA_NUMERICA_REGEX = /^\d{6,}$/;

/** Remove espaços nas pontas e converte para maiúsculas. */
export function normalizarMatricula(valor) {
  return String(valor ?? '').trim().toUpperCase();
}

/**
 * Identifica o curso a partir da matrícula do CEFET/RJ.
 *
 * Retorna:
 * - matriculaNormalizada: string sem espaços nas pontas e em maiúsculas
 * - sigla: sufixo alfabético extraído (3 a 5 letras) ou null
 * - curso: nome oficial do curso ou null quando não identificado
 * - isLegacyNumeric: true quando possui apenas números (6+)
 * - needsManualFallback: true quando o aluno deve selecionar o curso manualmente
 */
export function identificarCursoPorMatricula(matricula) {
  const matriculaNormalizada = normalizarMatricula(matricula);

  if (!matriculaNormalizada) {
    return {
      matriculaNormalizada: '',
      sigla: null,
      curso: null,
      isLegacyNumeric: false,
      needsManualFallback: false,
    };
  }

  const match = matriculaNormalizada.match(SUFIXO_CURSO_REGEX);
  const sigla = match ? match[1] : null;
  const curso = sigla && Object.prototype.hasOwnProperty.call(CURSOS_CEFET, sigla)
    ? CURSOS_CEFET[sigla]
    : null;

  if (curso) {
    return {
      matriculaNormalizada,
      sigla,
      curso,
      isLegacyNumeric: false,
      needsManualFallback: false,
    };
  }

  const isLegacyNumeric = MATRICULA_NUMERICA_REGEX.test(matriculaNormalizada);
  const hasUnknownSuffix = Boolean(sigla);

  return {
    matriculaNormalizada,
    sigla,
    curso: null,
    isLegacyNumeric,
    needsManualFallback: isLegacyNumeric || hasUnknownSuffix,
  };
}
