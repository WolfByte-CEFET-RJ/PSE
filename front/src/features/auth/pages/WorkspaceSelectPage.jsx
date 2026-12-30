import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../app/auth/AuthContext';
import { ROLES } from '../../../app/auth/roles';
import { fazerLogout } from '../../../app/services/authService';
import {
  GLOBAL_SCOPE,
  formatEquipeDisplayName,
  normalizeTeamRoot,
} from '../../../app/services/cargosService';
import { Card } from '../../../components/ui/Card/Card';
import { Badge } from '../../../components/ui/Badge/Badge';
import { Button } from '../../../components/ui/Button/Button';
import { Avatar } from '../../../components/ui/Avatar/Avatar';
import logo from '../../../assets/logo.svg';

export function WorkspaceSelectPage() {
  const navigate = useNavigate();
  const {
    user,
    currentRole,
    userTeamScopes,
    activeTeamScope,
    setActiveTeamScope,
    needsPchOnboarding,
  } = useAuth();

  const isAdmin = currentRole === ROLES.ADMIN;

  // Constrói os botões de visão disponíveis para o usuário já autenticado:
  // - Admin: Visão Global + todas as equipes (WolfByte, WolfBotz, etc.)
  // - Gestor / Líder / Membro: cada equipe em que participa, com resumo dos seus cargos nela
  const viewOptions = useMemo(() => {
    const options = [];
    const seen = new Set();

    if (isAdmin) {
      options.push({
        value: GLOBAL_SCOPE,
        title: 'Visão Global (Todas as equipes)',
        subtitle: 'Acesso administrativo completo a todas as equipes e processos',
        icon: '🌐',
        isAdminScope: true,
      });
    }

    // Reúne equipes de escopo administrativo + equipes em que o usuário atua como membro
    const allRoots = [
      ...(userTeamScopes ?? []),
      ...(user?.cargosAtivos ?? []).map((c) => normalizeTeamRoot(c?.equipe)),
      ...(user?.teams ?? []).map((t) => normalizeTeamRoot(t)),
    ].filter(Boolean);

    for (const root of allRoots) {
      if (seen.has(root)) continue;
      seen.add(root);

      const cargosNaEquipe = (user?.cargosAtivos ?? []).filter(
        (c) => normalizeTeamRoot(c?.equipe) === root
      );
      const isManagedScope = isAdmin || (userTeamScopes ?? []).includes(root);

      let subtitle = user?.roleLabel || 'Membro';
      if (isAdmin) {
        subtitle = `Administração • Escopo focado em ${formatEquipeDisplayName(root)}`;
      } else if (cargosNaEquipe.length > 0) {
        subtitle = cargosNaEquipe
          .map((c) => `${c.subequipe ? `${c.subequipe} — ` : ''}${c.nome}`)
          .join(' • ');
      }

      options.push({
        value: root,
        title: formatEquipeDisplayName(root),
        subtitle,
        icon: root === 'CS' ? '💻' : root === 'RAS' ? '🤖' : '🐺',
        isAdminScope: isManagedScope,
      });
    }

    return options;
  }, [isAdmin, userTeamScopes, user?.cargosAtivos, user?.teams, user?.roleLabel]);

  const userInitials = (user?.name ?? 'U')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleEnterView = (option) => {
    if (option?.isAdminScope && option?.value) {
      setActiveTeamScope(option.value);
    }
    navigate(needsPchOnboarding ? '/pch' : '/home', { replace: true });
  };

  const handleSwitchAccount = async () => {
    await fazerLogout();
    navigate('/login', { replace: true });
  };

  return (
    <main className="min-h-screen bg-primary flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md flex flex-col gap-4">
        {/* LOGO */}
        <div className="flex justify-center mb-1">
          <img src={logo} alt="Logo IEEE CEFET" className="h-24 w-auto object-contain" />
        </div>

        <Card className="w-full flex flex-col gap-5 p-6">
          {/* Cabeçalho da sessão ativa */}
          <div className="flex flex-col items-center text-center gap-2 border-b border-border/60 pb-4">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.name}
                className="h-16 w-16 rounded-full object-cover border-2 border-primary/20 shadow-xs"
              />
            ) : (
              <Avatar initials={userInitials} size="lg" />
            )}

            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-success">
                ● Sessão ativa
              </span>
              <h1 className="text-xl font-bold text-text-primary mt-0.5">
                Olá, {user?.name?.split(' ')[0] ?? 'usuário'}!
              </h1>
              <p className="text-xs text-text-secondary truncate max-w-[300px]">
                {user?.email}
              </p>
            </div>

            {user?.roleLabel && (
              <Badge variant="primary">🏛️ {user.roleLabel}</Badge>
            )}
          </div>

          {/* Botões para entrar diretamente sem pedir login e senha */}
          <div className="flex flex-col gap-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-text-secondary text-center">
              {viewOptions.length > 1
                ? 'Escolha com qual visão deseja entrar'
                : 'Continue para a plataforma'}
            </p>

            {viewOptions.length > 0 ? (
              viewOptions.map((opt) => {
                const isCurrentActive = opt.isAdminScope && activeTeamScope === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleEnterView(opt)}
                    className={`group w-full flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                      isCurrentActive
                        ? 'border-primary bg-primary-light/40 shadow-xs'
                        : 'border-border bg-background hover:border-primary/50 hover:bg-primary-light/20'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-border/70 text-lg shadow-2xs">
                        {opt.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-text-primary truncate">
                          {opt.title}
                        </p>
                        <p className="text-[11px] text-text-secondary truncate">
                          {opt.subtitle}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-primary transition-transform group-hover:translate-x-0.5">
                      ➔
                    </span>
                  </button>
                );
              })
            ) : (
              <Button
                type="button"
                fullWidth
                onClick={() => handleEnterView(null)}
              >
                Entrar na plataforma ➔
              </Button>
            )}
          </div>

          {/* Ação secundária para trocar de conta */}
          <div className="border-t border-border/60 pt-3 flex flex-col items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              fullWidth
              onClick={handleSwitchAccount}
              className="text-xs font-bold text-text-secondary hover:text-error"
            >
              Entrar com outra conta (sair)
            </Button>
          </div>
        </Card>
      </div>
    </main>
  );
}
