import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader"
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation"
import { Card } from "../../../../components/ui/Card/Card"
import { Badge } from "../../../../components/ui/Badge/Badge"
import { ROLES } from "../../../../app/auth/roles"
import {
  getEvaluatorEligibilityDetails,
  getPreviousSemesterString,
} from "../../../../app/services/systemService"
import {
  formatEquipeDisplayName,
  normalizeTeamRoot,
} from "../../../../app/services/cargosService"
import {
  PCH_MIN_WEEKDAY_HOURS,
  getUserPch,
  getPreviousSemesterPch,
  sanitizeSlotModes,
  saveUserPch,
} from "../../../../app/services/pchService"
import { PchScheduleGrid } from "../../../../components/composed/PchScheduleGrid/PchScheduleGrid"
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
  const { user, setUser, activePse, activeSemester } = useAuth();
  const eligibility = getEvaluatorEligibilityDetails(
    user?.semestreIngresso,
    activeSemester,
    user?.role
  );
  const photoInputRef = useRef(null);
  const [photoError, setPhotoError] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Estados do PCH Semestral do Membro (Etapa 05)
  const isMember = Boolean(user && user.role !== ROLES.TRAINEE);
  const prevSemesterLabel = getPreviousSemesterString(activeSemester);
  const isPchUpToDate = Boolean(
    activeSemester && String(user?.ultimoPchSemestre ?? "") === String(activeSemester)
  );

  const [pchSlots, setPchSlots] = useState([]);
  const [pchSlotModes, setPchSlotModes] = useState({});
  const [loadingPch, setLoadingPch] = useState(false);
  const [copyingPrevPch, setCopyingPrevPch] = useState(false);
  const [savingPch, setSavingPch] = useState(false);
  const [pchMessage, setPchMessage] = useState("");
  const [pchError, setPchError] = useState("");

  useEffect(() => {
    let active = true;
    if (!user?.id || !isMember || !activeSemester) return;

    const carregarPch = async () => {
      setLoadingPch(true);
      try {
        const docData = await getUserPch(user.id, activeSemester);
        if (!active) return;
        const loadedSlots = Array.isArray(docData?.slots) ? docData.slots : [];
        setPchSlots(loadedSlots);
        setPchSlotModes(sanitizeSlotModes(loadedSlots, docData?.slotModes));
      } catch (_err) {
        // Mantém lista vazia em caso de falha de rede
      } finally {
        if (active) setLoadingPch(false);
      }
    };

    carregarPch();
    return () => {
      active = false;
    };
  }, [user?.id, isMember, activeSemester]);

  const handleCopyFromPreviousSemester = async () => {
    if (!user?.id || copyingPrevPch) return;
    setCopyingPrevPch(true);
    setPchError("");
    setPchMessage("");
    try {
      const { prevSemester, data } = await getPreviousSemesterPch(user.id, activeSemester);
      if (data && Array.isArray(data.slots) && data.slots.length > 0) {
        setPchSlots(data.slots);
        setPchSlotModes(sanitizeSlotModes(data.slots, data.slotModes));
        setPchMessage(
          `📋 ${data.slots.length} horários livres copiados de ${prevSemester}! Revise e clique em Salvar.`
        );
      } else {
        setPchError(`ℹ️ Nenhuma grade salva encontrada no semestre anterior (${prevSemester}).`);
      }
    } catch (_err) {
      setPchError("❌ Não foi possível buscar a grade do semestre anterior.");
    } finally {
      setCopyingPrevPch(false);
    }
  };

  const handleSaveMemberPch = async () => {
    if (!user?.id || savingPch) return;
    setSavingPch(true);
    setPchError("");
    setPchMessage("");
    try {
      const result = await saveUserPch({
        userId: user.id,
        semestre: activeSemester,
        tipoUsuario: "membro",
        equipes: user?.teams ?? [],
        slots: pchSlots,
        slotModes: pchSlotModes,
      });

      setPchSlots(result.slots);
      setPchSlotModes(result.slotModes);
      setUser((prev) =>
        prev
          ? {
            ...prev,
            ultimoPchSemestre: activeSemester,
            pchTotalHoras: result.totalHorasLivres,
          }
          : prev
      );
      setPchMessage(
        `✅ PCH do semestre ${activeSemester} salvo com sucesso (${result.totalHorasLivres}h livres)!`
      );
    } catch (err) {
      setPchError(
        err?.code === "pch/min-weekday-hours"
          ? `⚠️ ${err.message}`
          : "❌ Erro ao salvar o PCH no banco de dados. Tente novamente."
      );
    } finally {
      setSavingPch(false);
    }
  };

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

  // Métricas reais do perfil (zero leituras extras no Firestore — derivadas do AuthContext)
  const uniqueTeamRoots = Array.from(
    new Set([
      ...(user?.cargosAtivos ?? []).map((c) => normalizeTeamRoot(c?.equipe)).filter(Boolean),
      ...(user?.teams ?? []).map((t) => normalizeTeamRoot(t)).filter(Boolean),
    ])
  );
  const teamDisplayList = uniqueTeamRoots.map(formatEquipeDisplayName).filter(Boolean);
  const cargosCount = user?.cargosAtivos?.length ?? 0;
  const uniqueSubequipes = Array.from(
    new Set((user?.cargosAtivos ?? []).map((c) => c?.subequipe).filter(Boolean))
  );
  const pseHistory = Array.isArray(user?.pseHistory) ? user.pseHistory : [];
  const lastPseEntry = pseHistory.length > 0 ? pseHistory[pseHistory.length - 1] : null;
  const isTraineeEliminated =
    user?.pseStatus === "reprovado" || user?.pseStatus === "desistiu";
  const isTraineePchUpToDate = Boolean(
    activePse?.edition && String(user?.ultimoPchSemestre ?? "") === String(activePse.edition)
  );
  const savedPchHours = Number(user?.pchTotalHoras ?? 0);

  const profileMetrics = isMember
    ? [
      {
        label: uniqueTeamRoots.length === 1 ? "Equipe participante" : "Equipes participantes",
        value: uniqueTeamRoots.length,
        description:
          teamDisplayList.length > 0
            ? teamDisplayList.join(", ")
            : "Nenhuma equipe vinculada",
      },
      {
        label: cargosCount === 1 ? "Cargo ativo" : "Cargos ativos",
        value: cargosCount,
        description:
          uniqueSubequipes.length > 0
            ? uniqueSubequipes.join(" • ")
            : "Sem cargos vinculados",
      },
      {
        label: "Horas livres no PCH",
        value: isPchUpToDate ? `${savedPchHours}h` : "—",
        description: isPchUpToDate
          ? `Salvo em ${activeSemester}`
          : user?.ultimoPchSemestre
            ? `Pendente em ${activeSemester} (último: ${user.ultimoPchSemestre})`
            : `Pendente em ${activeSemester}`,
      },
      {
        label: eligibility.semestersDiff === 1 ? "Semestre no Ramo" : "Semestres no Ramo",
        value:
          eligibility.semestersDiff !== null && eligibility.semestersDiff >= 0
            ? eligibility.semestersDiff
            : "—",
        description: user?.semestreIngresso
          ? `Ingresso em ${user.semestreIngresso}`
          : "Semestre de ingresso não informado",
      },
    ]
    : [
      {
        label: "Equipe de candidatura",
        value: teamDisplayList[0] ?? "—",
        description: uniqueSubequipes[0] ?? "Sem subequipe vinculada",
      },
      {
        label: "Horas livres no PCH",
        value: isTraineePchUpToDate ? `${savedPchHours}h` : "—",
        description: activePse?.edition
          ? isTraineePchUpToDate
            ? `Salvo no PSE ${activePse.edition}`
            : `Pendente no PSE ${activePse.edition}`
          : "Sem PSE ativo no momento",
      },
      {
        label: pseHistory.length === 1 ? "Edição anterior no PSE" : "Edições anteriores no PSE",
        value: pseHistory.length,
        description: lastPseEntry?.edition
          ? `Última: ${lastPseEntry.edition}`
          : "Primeira participação",
      },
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
                        : `✅ Apto para banca avaliadora (mais de 1 semestre no Ramo).`}
                    </p>
                  ) : eligibility.reason === 'in_grace_period' ? (
                    <p className="text-xs font-semibold text-warning">
                      ⏳ Não pode se tornar avaliador de PSE: libera automaticamente em {eligibility.unlockSemester}.
                    </p>
                  ) : null}
                </div>
              )}

              {/* Strikes registrados por ausência em avaliações */}
              {Number(user?.strikesCount ?? 0) > 0 && (
                <div className="rounded-xl border border-error/40 bg-error-light/30 p-3 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-error">
                      ⚠️ Strikes de Avaliação: {user.strikesCount}
                    </span>
                    <Badge variant="error">{user.strikesCount}</Badge>
                  </div>
                  <ul className="space-y-1 text-[11px] text-text-primary">
                    {(user?.strikes ?? []).map((st) => (
                      <li key={st.id} className="leading-snug">
                        <strong>{st.tipo === 'entrevista' ? 'Entrevista' : 'Dinâmica'}:</strong>{' '}
                        {st.titulo || 'Sessão'}{st.data ? ` (${st.data})` : ''} — {st.motivo}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Para Membros: Grade Semanal do PCH (Etapa 05). Para Trainees: Card de Frequência no Case */}
          {isMember ? (
            <div className="rounded-2xl border border-primary/20 bg-primary-light/15 p-5 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-primary">
                    Plano de Capacidade Horária • Semestre {activeSemester}
                  </span>
                  <h3 className="text-lg font-bold text-text-primary mt-0.5">
                    🗓️ Minha Disponibilidade Semanal (PCH)
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Marque seus horários livres para reuniões de equipe, capacitações e bancas do PSE neste semestre.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info">
                    ✏️ Edição Livre
                  </Badge>
                  <Badge variant={isPchUpToDate ? "success" : "warning"}>
                    {isPchUpToDate
                      ? `✅ Em dia (${activeSemester} • ${pchSlots.length}h)`
                      : `⏳ Pendente em ${activeSemester}`}
                  </Badge>
                </div>
              </div>

              {loadingPch ? (
                <p className="text-xs text-text-secondary animate-pulse py-6 text-center">
                  Carregando sua grade horária de {activeSemester}...
                </p>
              ) : (
                <PchScheduleGrid
                  value={pchSlots}
                  onChange={setPchSlots}
                  slotModes={pchSlotModes}
                  onSlotModesChange={setPchSlotModes}
                  minWeekdayHours={PCH_MIN_WEEKDAY_HOURS}
                  onCopyPrevious={handleCopyFromPreviousSemester}
                  previousSemesterLabel={prevSemesterLabel}
                  copyLoading={copyingPrevPch}
                />
              )}

              {pchMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-success bg-success-light p-3 text-xs font-bold text-success"
                >
                  {pchMessage}
                </div>
              )}

              {pchError && (
                <div
                  role="alert"
                  className="rounded-xl border border-warning/50 bg-warning-light/40 p-3 text-xs font-bold text-text-primary"
                >
                  {pchError}
                </div>
              )}

              <div className="flex items-center justify-end border-t border-border/60 pt-3">
                <Button
                  type="button"
                  variant="primary"
                  disabled={savingPch || loadingPch}
                  onClick={handleSaveMemberPch}
                >
                  {savingPch ? "Salvando PCH..." : `💾 Salvar PCH de ${activeSemester}`}
                </Button>
              </div>

              {/* Atalho para o Formulário de Saúde Anual junto da PCH */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border/70 bg-white/80 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-lg">🩺</span>
                  <div>
                    <p className="text-xs font-bold text-text-primary">
                      Formulário de Saúde Anual ({new Date().getFullYear()})
                    </p>
                    <p className="text-[11px] text-text-secondary">
                      {String(user?.ultimoFormSaudeAno ?? "") === String(new Date().getFullYear())
                        ? "Atualizado neste ano."
                        : "PCD, neurodivergência e contato de emergência — renovação anual."}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  className="shrink-0 !min-h-[36px] !py-1.5 !px-3 text-xs"
                  onClick={() => navigate("/perfil/saude")}
                >
                  Abrir Formulário ➔
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-primary/20 bg-primary-light/20 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  Processo Seletivo {activePse?.edition ? `• ${activePse.edition}` : ""}
                </span>
                <h3 className="text-lg font-bold text-text-primary">
                  {isTraineeEliminated
                    ? "Acompanhamento do Resultado"
                    : "🗓️ Sua Disponibilidade (PCH)"}
                </h3>
                <p className="text-xs text-text-secondary">
                  {isTraineeEliminated
                    ? "Consulte o status final da sua participação no processo seletivo."
                    : activePse?.edition
                      ? isTraineePchUpToDate
                        ? `Grade horária salva com ${savedPchHours}h livres para o PSE ${activePse.edition}.`
                        : `Preencha seus horários livres na tela da inscrição para facilitar o agendamento das dinâmicas.`
                      : "Nenhum processo seletivo ativo no momento."}
                </p>
              </div>
              <Button
                type="button"
                variant={isTraineePchUpToDate || isTraineeEliminated ? "secondary" : "primary"}
                onClick={() => navigate(isTraineeEliminated ? "/pse/status" : "/pse/inscricao")}
                className="shrink-0"
              >
                {isTraineeEliminated
                  ? "Ver resultado"
                  : isTraineePchUpToDate
                    ? "Revisar PCH"
                    : "Preencher PCH"}
              </Button>
            </div>
          )}

          <MetricsCard metrics={profileMetrics} />

        </Card>


        {/* Atalho para trocar a visão de equipe sem precisar digitar login/senha novamente */}
        {isMember && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate('/selecionar-visao')}
          >
            🔄 Trocar visão / equipe
          </Button>
        )}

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
