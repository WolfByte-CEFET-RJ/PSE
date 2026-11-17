// ============================================================================
// cargosService.js
// Serviço de leitura e manipulação do Catálogo Institucional de Cargos.
//
// POR QUE ESTE ARQUIVO EXISTE?
//   Em vez de deixarmos a estrutura de cargos exposta em um arquivo fixo no
//   Front-end (onde qualquer candidato veria pelo F12), os cargos ficam salvos
//   no servidor do Firebase em `/config/cargos` (protegidos por firestore.rules).
//   Este serviço busca o catálogo sob demanda apenas para usuários autorizados.
// ============================================================================

import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { ROLES } from '../auth/roles';
import { formatEquipeDisplayName } from '../config/pseTeams';

export { formatEquipeDisplayName };

// Cache em memória durante a sessão para gastar apenas 1 leitura no Firestore
let cachedCatalog = null;

// Mapa que traduz os nomes populares usados no formulário de inscrição do PSE
// para a sigla oficial da Equipe na planilha institucional.
const TEAM_ALIAS_TO_ROOT = {
    // WolfByte (Capítulo CS) e suas subequipes
    CS: 'CS',
    WOLFBYTE: 'CS',
    WOLFBYTEIA: 'CS',
    WOLFBYTEWEB: 'CS',
    WOLFBYTEHARDWARE: 'CS',
    WOLFBYTEGAMES: 'CS',

    // WolfBotz (Capítulo RAS) e suas subequipes
    RAS: 'RAS',
    WOLFBOTZ: 'RAS',
    WOLFBOTZCOMBATE: 'RAS',
    WOLFBOTZSEGUIDORDELINHA: 'RAS',
    WOLFBOTZSUMO: 'RAS',
    WOLFBOTZMINISUMO: 'RAS',
};

// Ordem de prioridade dos perfis de acesso (do menor para o maior poder)
const ROLE_PRIORITY = {
    [ROLES.TRAINEE]: 1,
    [ROLES.MEMBRO]: 2,
    [ROLES.AVALIADOR]: 3,
    [ROLES.LIDER]: 4,
    [ROLES.GESTOR]: 5,
    [ROLES.ADMIN]: 6,
};

/**
 * 1. Busca o catálogo de equipes e cargos salvo em `/config/cargos` no Firestore.
 *    Usa cache em memória para não repetir leituras desnecessárias na nuvem.
 *
 * @param {boolean} forceRefresh - Se true, ignora o cache e busca novamente no banco.
 * @returns {Promise<{ equipes: Array, cargos: Array }>}
 */
export async function getCargosCatalog(forceRefresh = false) {
    if (cachedCatalog && !forceRefresh) {
        return cachedCatalog;
    }

    try {
        const ref = doc(db, 'config', 'cargos');
        const snap = await getDoc(ref);

        if (!snap.exists()) {
            return { equipes: [], cargos: [] };
        }

        const data = snap.data();
        cachedCatalog = {
            equipes: Array.isArray(data.equipes) ? data.equipes : [],
            cargos: Array.isArray(data.cargos) ? data.cargos : [],
        };
        return cachedCatalog;
    } catch (_err) {
        // Se um trainee tentar chamar esta função, o firestore.rules bloqueia
        // e caímos aqui com segurança devolvendo listas vazias.
        return { equipes: [], cargos: [] };
    }
}

/**
 * 2. Busca um cargo específico pelo seu ID (ex: "CS-WEB-FRONT-LID").
 */
export function getCargoById(cargos = [], cargoId) {
    if (!cargoId || !Array.isArray(cargos)) return null;
    return cargos.find((c) => c.id === cargoId) ?? null;
}

/**
 * 3. Filtra todos os cargos de uma equipe (ex: "CS" ou "RAS")
 *    e ordena pela hierarquia do organograma (nivelOrganizacional: 1 -> 14).
 */
export function getCargosByEquipe(cargos = [], siglaEquipe) {
    const root = normalizeTeamRoot(siglaEquipe);
    if (!root || !Array.isArray(cargos)) return [];

    return cargos
        .filter((c) => c.equipe === root)
        .sort((a, b) => (a.nivelOrganizacional ?? 99) - (b.nivelOrganizacional ?? 99));
}

/**
 * 4. Lista as subequipes únicas de uma equipe (ex: ["Diretoria", "Web", "IA", "Games", "Hardware"]).
 */
export function getSubequipesByEquipe(cargos = [], siglaEquipe) {
    const cargosDaEquipe = getCargosByEquipe(cargos, siglaEquipe);
    const subequipesUnicas = new Set(
        cargosDaEquipe.map((c) => c.subequipe).filter(Boolean)
    );
    return Array.from(subequipesUnicas);
}

/**
 * 5. Traduz qualquer variação de nome de equipe/subequipe (ex: "WolfByteIA")
 *    para a sigla oficial da planilha (ex: "CS" ou "RAS").
 */
export function normalizeTeamRoot(teamName) {
    if (!teamName || typeof teamName !== 'string') return '';
    const cleanKey = teamName.trim().toUpperCase().replace(/[\s_-]+/g, '');
    return TEAM_ALIAS_TO_ROOT[cleanKey] ?? teamName.trim();
}

/**
 * 6. Quando um membro possui mais de um cargo (ex: Membro em uma área e Líder em outra),
 *    calcula qual é o perfil de acesso mais alto que ele deve ter no sistema RBAC.
 *
 * @param {Array<string|object>} userCargos - Lista de objetos de cargo ou strings de nivelAcesso
 * @returns {string} O perfil de maior autoridade ('admin' | 'gestor' | 'lider' | 'membro' | 'trainee')
 */
export function deriveHighestRoleFromCargos(userCargos = []) {
    if (!Array.isArray(userCargos) || userCargos.length === 0) {
        return ROLES.TRAINEE;
    }

    let highestRole = ROLES.TRAINEE;
    let maxScore = ROLE_PRIORITY[ROLES.TRAINEE];

    for (const item of userCargos) {
        const rawRole = typeof item === 'string' ? item : item?.nivelAcesso;
        const normalizedRole = String(rawRole ?? '').trim().toLowerCase();
        const score = ROLE_PRIORITY[normalizedRole] ?? 0;

        if (score > maxScore) {
            maxScore = score;
            highestRole = normalizedRole;
        }
    }

    return highestRole;
}