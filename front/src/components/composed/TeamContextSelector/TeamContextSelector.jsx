// ============================================================================
// TeamContextSelector.jsx
// Barra de Contexto de Equipe (Etapa 04).
//
// O que este componente faz?
//   - Para Admin: permite alternar entre "Visão Global" e qualquer equipe
//     (WolfByte / WolfBotz).
//   - Para Gestor ou Líder com 2+ equipes: permite trocar apenas entre suas equipes.
//   - Para Gestor ou Líder com 1 equipe: exibe um crachá informativo travado na equipe.
//   - Para Gestor ou Líder sem equipe vinculada: exibe alerta orientando falar com o Admin.
// ============================================================================

import { Card } from '../../ui/Card/Card';
import { Badge } from '../../ui/Badge/Badge';
import { useAuth } from '../../../app/auth/AuthContext';
import { ROLES } from '../../../app/auth/roles';
import {
  GLOBAL_SCOPE,
  formatEquipeDisplayName,
} from '../../../app/services/cargosService';

export function TeamContextSelector({
  title = 'Contexto de Equipe',
  className = '',
}) {
  const {
    user,
    currentRole,
    userTeamScopes,
    activeTeamScope,
    setActiveTeamScope,
  } = useAuth();

  const isAdmin = currentRole === ROLES.ADMIN;

  // Caso de segurança: Gestor ou Líder ainda sem equipe vinculada em cargosAtivos/equipes
  if (!isAdmin && userTeamScopes.length === 0) {
    return (
      <Card className={`border-warning/50 bg-warning-light/30 py-3.5 px-4 ${className}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-warning">
              ⚠️ Equipe não vinculada
            </span>
            <p className="text-xs text-text-primary mt-0.5">
              Sua conta ({user?.roleLabel ?? currentRole}) ainda não possui vínculo com WolfByte ou WolfBotz.
              Solicite ao Administrador Geral que vincule seu cargo em <strong>Admin → Usuários</strong>.
            </p>
          </div>
          <Badge variant="warning">Sem Escopo</Badge>
        </div>
      </Card>
    );
  }

  // Constrói os botões disponíveis conforme o nível de acesso do usuário
  const scopeOptions = isAdmin
    ? [
        { value: GLOBAL_SCOPE, label: '🌐 Visão Global (Todas)' },
        ...userTeamScopes.map((sigla) => ({
          value: sigla,
          label: formatEquipeDisplayName(sigla),
        })),
      ]
    : userTeamScopes.map((sigla) => ({
        value: sigla,
        label: formatEquipeDisplayName(sigla),
      }));

  const isMultiChoice = scopeOptions.length > 1;

  return (
    <Card className={`py-3.5 px-4 border-primary/20 bg-white ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
            {title}:
          </span>
          {!isMultiChoice && (
            <Badge variant="primary">
              🔒 {formatEquipeDisplayName(activeTeamScope)}
            </Badge>
          )}
        </div>

        {isMultiChoice ? (
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none">
            {scopeOptions.map((opt) => {
              const isSelected = activeTeamScope === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setActiveTeamScope(opt.value)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-primary text-white shadow-sm'
                      : 'bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-[11px] font-medium text-text-secondary">
            Exibindo apenas dados e candidatos vinculados à sua equipe.
          </p>
        )}
      </div>
    </Card>
  );
}
