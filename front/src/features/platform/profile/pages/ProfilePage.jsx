import { useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader"
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation"
import { Card } from "../../../../components/ui/Card/Card"
import { Badge } from "../../../../components/ui/Badge/Badge"
import { ROLES } from "../../../../app/auth/roles"
import { getEvaluatorEligibilityDetails } from "../../../../app/services/systemService"
import { formatEquipeDisplayName } from "../../../../app/services/cargosService"
import { Button } from "../../../../components/ui/Button/Button"
import { navigationItems } from "../../../../app/config/navigation"
import { useAuth } from "../../../../app/auth/AuthContext"
import { ProfileIcon } from "../../../../components/icons/icons"
import { MetricsCard } from "../../../../components/composed/MetricsCard/MetricsCard"
// Importa a função real de logout do Firebase
import { atualizarFotoPerfil, fazerLogout } from "../../../../app/services/authService"

export const ProfilePage = () => {
  const navigate = useNavigate();
  // Pega o usuário logado e o cargo do contexto global (AuthContext)
  const { user, setUser, activeSemester } = useAuth();
  const eligibility = getEvaluatorEligibilityDetails(
    user?.semestreIngresso,
    activeSemester,
    user?.role
  );
  const photoInputRef = useRef(null);
  const [photoError, setPhotoError] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    if (!file || !user?.id) return;

    setPhotoError("");
    if (!file.type.startsWith("image/")) {
      setPhotoError("Escolha um arquivo de imagem.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("A imagem deve ter no máximo 5 MB.");
      return;
    }

    setUploadingPhoto(true);
    try {
      const photoURL = await atualizarFotoPerfil(user.id, file);
      setUser((currentUser) => ({ ...currentUser, photoURL }));
    } catch (error) {
      // console.error("Não foi possível atualizar a foto de perfil.", error);
      setPhotoError("Não foi possível enviar a foto. Tente novamente.");
    } finally {
      setUploadingPhoto(false);
      event.target.value = "";
    }
  }

  const analyticsMetrics = [
    { label: 'Check-ins realizados', value: '10' },
    { label: 'Presenças confirmadas', value: '5' },
    { label: 'Entrevistas realizadas', value: '1' }
  ];
  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 md:px-8">
        <DashboardHeader title="Perfil" initials="RF" />

        <Card className="py-10 flex justify-center flex-col gap-10">
          <div className="flex items-center w-full gap-2 flex-col">
            <div className="relative flex h-32 w-32 items-center justify-center overflow-visible rounded-full bg-blue-200">
              {user?.photoURL ? (
                <img src={user.photoURL} alt="Foto de perfil" className="h-full w-full rounded-full object-cover" />
              ) : (
                <ProfileIcon />
              )}
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={handlePhotoChange}
              />
              <button
                type="button"
                aria-label="Adicionar foto de perfil"
                title="Adicionar foto de perfil"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-primary text-white shadow-sm transition hover:bg-primary/90 disabled:cursor-wait disabled:opacity-70"
              >
                {uploadingPhoto ? (
                  <span className="text-xl leading-none">…</span>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                  </svg>
                )}
              </button>
            </div>
            <div className="flex flex-col justify-center items-center gap-1.5 text-center">
              {/* Exibe o nome real do usuário logado vindo do Firestore */}
              <h2 className="text-xl font-bold">{user?.name ?? 'Usuário'}</h2>
              {/* Exibe a matrícula real do usuário logado vindo do Firestore */}
              <p className="text-sm text-text-secondary font-medium">
                Matrícula: {user?.matricula ?? '---'}
              </p>

              {/* Crachá do Perfil de Acesso na plataforma */}
              {user?.roleLabel && (
                <Badge variant="primary" className="mt-1">
                  🏛️ {user.roleLabel}
                </Badge>
              )}
            </div>

            {photoError && <p className="text-xs text-error">{photoError}</p>}
            {!photoError && <p className="text-xs text-text-secondary">Adicione uma foto de perfil (opcional).</p>}
          </div>

          {/* Bloco de Cargos no Ramo & Situação na Banca (visível quando houver vínculos/equipes ou ingresso) */}
          {(user?.cargosAtivos?.length > 0 || user?.teams?.length > 0 || user?.role !== ROLES.TRAINEE) && (
            <div className="rounded-2xl border border-border/80 bg-surface-muted/30 p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
                  Atuação no Ramo IEEE
                </span>
                {user?.semestreIngresso && (
                  <span className="text-[11px] font-semibold text-text-secondary">
                    Ingresso: <strong>{user.semestreIngresso}</strong>
                  </span>
                )}
              </div>

              {/* Lista os múltiplos cargos oficiais ou equipes extras (usando nome amigável WolfByte / WolfBotz) */}
              <div className="flex flex-wrap gap-1.5">
                {user?.cargosAtivos?.length > 0 ? (
                  user.cargosAtivos.map((link) => (
                    <span
                      key={`${link.id}-${link.subequipe}`}
                      className="rounded-xl bg-primary-light/70 px-3 py-1 text-xs font-bold text-primary"
                    >
                      {formatEquipeDisplayName(link.equipe)} • {link.subequipe} — {link.nome}
                    </span>
                  ))
                ) : user?.teams?.length > 0 ? (
                  user.teams.map((team) => (
                    <span
                      key={team}
                      className="rounded-xl bg-surface-muted px-3 py-1 text-xs font-bold text-text-primary"
                    >
                      {formatEquipeDisplayName(team)}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-text-secondary italic">
                    Nenhum cargo específico vinculado ainda.
                  </span>
                )}
              </div>

              {/* Situação para atuar como Avaliador no PSE */}
              {user?.role !== ROLES.TRAINEE && (
                <div className="pt-1 border-t border-border/60">
                  {eligibility.eligible ? (
                    <p className="text-xs font-semibold text-success">
                      {eligibility.reason === 'exempt_role'
                        ? '✅ Apto para banca avaliadora (isenção por cargo de liderança/gestão).'
                        : `✅ Apto para banca avaliadora (${eligibility.semestersDiff} semestres no Ramo).`}
                    </p>
                  ) : eligibility.reason === 'in_grace_period' ? (
                    <p className="text-xs font-semibold text-warning">
                      ⏳ Em carência para avaliação: libera automaticamente em {eligibility.unlockSemester}.
                    </p>
                  ) : null}
                </div>
              )}
            </div>
          )}

          {/* Card de Frequência & Desempenho do Trainee na Etapa do Case */}
          <div className="rounded-2xl border border-primary/20 bg-primary-light/30 p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">Desempenho no Case • Frequência</span>
                <h3 className="text-lg font-bold text-text-primary mt-0.5">Porcentagem de Presença</h3>
              </div>
              <span className="rounded-full bg-success-soft px-3.5 py-1 text-sm font-extrabold text-success border border-success/30">
                85% Frequência
              </span>
            </div>

            {/* Barra de Progresso em Porcentagem */}
            <div className="w-full bg-surface rounded-full h-3.5 overflow-hidden border border-border/80">
              <div
                className="bg-primary h-full rounded-full transition-all duration-500"
                style={{ width: "85%" }}
              />
            </div>

            <div className="flex items-center justify-between text-xs font-medium text-text-secondary pt-1">
              <span>10 de 12 Aulas Assistidas</span>
              <span>2 Faltas</span>
            </div>
          </div>

          <MetricsCard
            metrics={[
              { label: 'Check-ins realizados', value: 10 },
              { label: 'Presenças confirmadas', value: 5 },
              { label: 'Entrevistas realizadas', value: 1 }
            ]}
          />

        </Card>


        {/* Botão de logout real — chama o Firebase e redireciona para /login */}
        <Button
          variant="ghost"
          className="text-warning font-bold mt-2 hover:bg-warning-light/50"
          onClick={async () => {
            // fazerLogout() encerra a sessão no Firebase.
            // O onAuthStateChanged no AuthContext detecta isso e limpa o user.
            await fazerLogout();
            navigate('/login');
          }}
        >
          Sair da conta
        </Button>

      </div>
      <BottomNavigation items={navigationItems} />
    </main>
  );
};
