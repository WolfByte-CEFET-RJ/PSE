import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, getDocs, doc, getDoc, updateDoc } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Input } from "../../../components/ui/Input/Input";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { navigationItems } from "../../../app/config/navigation";
import { getPseTeamOptionLabel } from "../../../app/config/pseTeams";
import { useAuth } from "../../../app/auth/AuthContext";
import { ROLES } from "../../../app/auth/roles";
import { GLOBAL_SCOPE, matchesTeamScope } from "../../../app/services/cargosService";
import { TeamContextSelector } from "../../../components/composed/TeamContextSelector/TeamContextSelector";
import { getManagerNotes, saveManagerNote } from "../../../app/services/applicationService";
import { formatPseEdition } from "../../../app/services/pseService";

function BackArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}


export function ManagerCasePage() {
  const navigate = useNavigate();
  const { currentRole, activePse, activeTeamScope } = useAuth();
  const isAdmin = currentRole === ROLES.ADMIN;

  const [activeTab, setActiveTab] = useState("aprovacao");
  const [loading, setLoading] = useState(true);

  // Trainees na etapa de Case
  const [caseApplicants, setCaseApplicants] = useState([]);
  const [applicantSearch, setApplicantSearch] = useState("");
  const [applicantStatusFilter, setApplicantStatusFilter] = useState("Todos");
  const [applicantTeamFilter, setApplicantTeamFilter] = useState("Todos");

  const [toastMessage, setToastMessage] = useState("");

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4000);
  };

  // Buscar candidatos na etapa de Case reais do Firestore
  useEffect(() => {
    const fetchCaseData = async () => {
      try {
        if (!activePse) {
          setLoading(false);
          return;
        }

        // DIDÁTICO: Filtra estritamente os candidatos que estão na 4ª Etapa (Case)
        const appsQ = query(
          collection(db, 'applications'),
          where('edition', '==', activePse.edition),
          where('etapaAtual', '==', 'case')
        );
        const appsSnap = await getDocs(appsQ);

        const enriched = await Promise.all(
          appsSnap.docs.map(async (appDoc) => {
            const app = appDoc.data();
            let perfil = {};
            try {
              const userSnap = await getDoc(doc(db, 'users', app.userId));
              if (userSnap.exists()) perfil = userSnap.data();
            } catch (_e) { /* ignore */ }

            const nome = perfil.nome ?? 'Sem nome';
            const initials = nome.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

            const stageStatus = app.historicoEtapas?.case?.status ?? (app.status ?? 'pendente');
            // DIDÁTICO: Anotação interna lida da subcoleção privada (fallback para o campo legado)
            const privateNotes = await getManagerNotes(appDoc.id);

            return {
              id: appDoc.id,
              userId: app.userId,
              name: nome,
              email: perfil.email ?? '---',
              matricula: perfil.matricula ?? '---',
              team: app.equipeDesejada ?? '---',
              initials,
              status: stageStatus,
              managerNote: privateNotes.case ?? app.observacaoGestor ?? '',
              deliveryLink: app.caseDeliveryLink ?? '',
            };
          })
        );

        setCaseApplicants(enriched);
      } catch (_err) {
        // console.error('[ManagerCase] Erro ao carregar dados do Case:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchCaseData();
  }, [activePse]);

  // DIDÁTICO [ETAPA 04]: No Case, Gestor e Líder enxergam e avaliam apenas os trainees
  // da própria equipe (WolfByte ou WolfBotz); Admin alterna entre Global e equipes.
  const scopedApplicants = caseApplicants.filter((applicant) =>
    matchesTeamScope(applicant.team, activeTeamScope)
  );

  // Subequipes presentes dentro do escopo ativo
  const teamFilterOptions = ["Todos", ...new Set(scopedApplicants.map(a => a.team).filter(Boolean))];
  const effectiveTeamFilter = teamFilterOptions.includes(applicantTeamFilter)
    ? applicantTeamFilter
    : "Todos";

  // DIDÁTICO: Regra do Gate — calcula quantos trainees ainda estão sem decisão na etapa final (no escopo exibido)
  const pendingApprovalCount = scopedApplicants.filter((a) => a.status === "pendente").length;
  const isGateUnlocked = pendingApprovalCount === 0 && scopedApplicants.length > 0;

  // DIDÁTICO: Altera o status da decisão final do candidato no Case e persiste no Firestore
  const handleApplicantStatusChange = async (id, newStatus) => {
    try {
      const updates = {
        status: newStatus,
        'historicoEtapas.case': {
          status: newStatus,
          atualizadoEm: new Date(),
        }
      };
      await updateDoc(doc(db, 'applications', id), updates);

      // DIDÁTICO: A decisão fica salva na inscrição (applications) e só é oficializada no fechamento do PSE
      setCaseApplicants((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a))
      );
      const labels = {
        aprovado: "🟢 Trainee marcado como APROVADO no Case!",
        reprovado: "🔴 Trainee marcado como REPROVADO no Case.",
        desistiu: "⚪ Desistência registrada.",
        pendente: "↺ Status retornado para Pendente.",
      };
      showToast(labels[newStatus] || "Status atualizado!");
    } catch (_err) {
      // console.error('[ManagerCase] Erro ao atualizar status:', err);
      showToast("❌ Erro ao salvar decisão no banco de dados.");
    }
  };

  // DIDÁTICO: Atualiza a observação interna do Gestor/Banca do Case
  const handleManagerNoteChange = async (id, noteText) => {
    setCaseApplicants((prev) =>
      prev.map((a) => (a.id === id ? { ...a, managerNote: noteText } : a))
    );
    try {
      await saveManagerNote(id, 'case', noteText);
    } catch (_err) {
      // console.warn('[ManagerCase] Erro ao salvar observação:', err);
    }
  };

  // Filtro de busca, subequipe e status dentro do escopo permitido
  const filteredApplicants = scopedApplicants.filter((applicant) => {
    const matchesSearch =
      applicant.name.toLowerCase().includes(applicantSearch.toLowerCase()) ||
      applicant.email.toLowerCase().includes(applicantSearch.toLowerCase()) ||
      applicant.matricula.toLowerCase().includes(applicantSearch.toLowerCase());

    const matchesTeam =
      effectiveTeamFilter === "Todos" || applicant.team === effectiveTeamFilter;

    const matchesStatus =
      applicantStatusFilter === "Todos" ||
      applicant.status === applicantStatusFilter.toLowerCase();

    return matchesSearch && matchesTeam && matchesStatus;
  });

  const statusBadgeMap = {
    aprovado: { label: "Membro Aprovado 🏆", variant: "success" },
    reprovado: { label: "Não Aprovado ❌", variant: "danger" },
    desistiu: { label: "Desistiu ⚪", variant: "secondary" },
    pendente: { label: "Pendente ⏳", variant: "warning" },
  };

  // DIDÁTICO: Guarda de carregamento — evita renderizar o JSX antes dos dados do Firebase estarem prontos
  if (loading) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-text-secondary animate-pulse">Carregando etapa de Case...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">

        {/* Cabeçalho */}
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para a Home"
            variant="secondary"
            onClick={() => navigate(-1)}
            className="h-10 w-10 shrink-0"
          >
            <BackArrowIcon />
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title="Gestão de Case & Capacitação" initials="RF" />
          </div>
        </div>

        {/* Banner de Métrica da Etapa 4 */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              PSE {formatPseEdition(activePse?.edition)} • Etapa 4 (Final)
            </span>
            <h2 className="text-2xl font-bold text-text-primary mt-1">
              Case Prático & Admissão Final
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Avalie o desempenho prático dos trainees da sua equipe e decida quem se tornará Membro Efetivo.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white p-3 border border-border/60 text-center shadow-xs">
              <span className="block text-2xl font-extrabold text-primary">{scopedApplicants.length}</span>
              <span className="text-[10px] font-bold uppercase text-text-secondary">Trainees no Case</span>
            </div>
            <div className="rounded-2xl bg-white p-3 border border-border/60 text-center shadow-xs">
              <span className="block text-2xl font-extrabold text-success">
                {scopedApplicants.filter(a => a.status === 'aprovado').length}
              </span>
              <span className="text-[10px] font-bold uppercase text-text-secondary">Aprovados (Membros)</span>
            </div>
          </div>
        </Card>

        {/* Seletor de Contexto / Isolamento por Equipe (Etapa 04) */}
        <TeamContextSelector title="Escopo do Case" />

        {/* Feedback Temporário (Toast) */}
        {toastMessage ? (
          <div className="rounded-xl border border-primary/30 bg-primary-light/40 p-3 text-xs font-bold text-primary animate-fade-in">
            {toastMessage}
          </div>
        ) : null}

        {/* Navegação por Abas */}
        <Card className="flex items-center justify-between py-3">
          <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap scrollbar-none w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab("aprovacao")}
              className={`
                relative rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 shrink-0 flex items-center gap-2
                ${activeTab === "aprovacao"
                  ? "bg-primary text-white shadow-sm"
                  : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
              `}
            >
              <span>Aprovação Final ({scopedApplicants.length})</span>
              {pendingApprovalCount > 0 && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-warning text-[11px] font-bold text-white">
                  {pendingApprovalCount}
                </span>
              )}
            </button>
          </div>
        </Card>

        {/* CONTEÚDO DA ABA 1: APROVAÇÃO FINAL DE TRAINEES (RUMO A MEMBRO) */}
        {activeTab === "aprovacao" && (
          <div className="flex flex-col gap-5">

            {/* Banner do Gate de Encerramento */}
            <Card className={`p-5 transition-all duration-200 border-2 ${isGateUnlocked ? "border-success bg-success-light/20" : "border-warning/60 bg-warning-light/20"}`}>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Etapa Final • Decisão de Admissão</span>
                    <Badge variant={isGateUnlocked ? "success" : "warning"}>
                      {isGateUnlocked ? "Gate Liberado 🟢" : "Gate Bloqueado ⚠️"}
                    </Badge>
                  </div>
                  <h3 className="text-lg font-bold text-text-primary mt-1">
                    {isGateUnlocked
                      ? (activeTeamScope === GLOBAL_SCOPE
                          ? "✨ Todos os candidatos do Case foram avaliados com sucesso!"
                          : "✨ Todos os candidatos da sua equipe no Case foram avaliados!")
                      : `Aguardando decisão para ${pendingApprovalCount} trainee(s) nesta etapa`}
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {isGateUnlocked
                      ? "O PSE pode ser encerrado em definitivo pelo Admin no Painel Geral para oficializar os novos Membros."
                      : "Defina a situação (Aprovado, Reprovado ou Desistiu) de cada trainee para habilitar a conclusão oficial do PSE."}
                  </p>
                </div>

                <Button
                  variant={isGateUnlocked && isAdmin ? "primary" : "ghost"}
                  disabled={!isGateUnlocked || !isAdmin}
                  className={(!isGateUnlocked || !isAdmin) ? "opacity-60 cursor-not-allowed text-xs" : "shadow-md text-xs"}
                  onClick={() => isAdmin && navigate('/admin')}
                >
                  {isGateUnlocked
                    ? (isAdmin ? "Ir para Painel de Encerramento ➔" : "✅ Equipe Avaliada (Aguardando Admin)")
                    : "🔒 Aguardando Avaliações"}
                </Button>
              </div>
            </Card>

            {/* Filtros e Busca */}
            <Card className="flex flex-col gap-4 py-4">
              <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                <div className="relative flex-1">
                  <Input
                    placeholder="Buscar trainee por nome, e-mail ou matrícula..."
                    value={applicantSearch}
                    onChange={(e) => setApplicantSearch(e.target.value)}
                  />
                </div>
              </div>

              {/* Filtro por Status */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                <span className="text-xs font-bold text-text-secondary shrink-0">Decisão:</span>
                {["Todos", "Pendente", "Aprovado", "Reprovado", "Desistiu"].map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setApplicantStatusFilter(status)}
                    className={`
                      shrink-0 rounded-full px-3 py-1 text-xs font-bold transition-all duration-200
                      ${applicantStatusFilter === status
                        ? "bg-primary text-white shadow-sm"
                        : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                    `}
                  >
                    {status}
                  </button>
                ))}
              </div>

              {/* Filtro por Subequipe */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 scrollbar-none">
                {teamFilterOptions.map((team) => (
                  <button
                    key={team}
                    type="button"
                    onClick={() => setApplicantTeamFilter(team)}
                    className={`
                      shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-200
                      ${effectiveTeamFilter === team
                        ? "bg-primary text-white shadow-sm"
                        : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                    `}
                  >
                    {team === "Todos" ? "Todos" : getPseTeamOptionLabel(team)}
                  </button>
                ))}
              </div>
            </Card>

            {/* Grid de Cards dos Trainees do Case */}
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredApplicants.length > 0 ? (
                filteredApplicants.map((applicant) => (
                  <Card
                    key={applicant.id}
                    className={`
                      min-w-0 overflow-hidden flex flex-col justify-between gap-4 p-4 sm:p-5 transition-all duration-200
                      ${applicant.status === "aprovado" ? "hover:border-success/50 border-success/30 bg-success-light/5" : ""}
                      ${applicant.status === "reprovado" ? "opacity-80 hover:border-error/40" : ""}
                      ${applicant.status === "desistiu" ? "opacity-60 bg-surface-muted/50" : ""}
                      ${applicant.status === "pendente" ? "border-warning/40 hover:border-warning" : ""}
                    `}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <Avatar initials={applicant.initials} size="md" className="shrink-0" />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h3 className="font-bold text-text-primary text-base truncate min-w-0">
                            {applicant.name}
                          </h3>
                          {statusBadgeMap[applicant.status] ? (
                            <Badge variant={statusBadgeMap[applicant.status].variant} className="shrink-0">
                              {statusBadgeMap[applicant.status].label}
                            </Badge>
                          ) : null}
                        </div>

                        <p className="text-xs text-text-secondary mt-0.5 truncate">
                          {applicant.email} • {applicant.matricula}
                        </p>

                        <div className="mt-2 inline-block max-w-full rounded-lg bg-primary-light/50 px-2.5 py-1 text-xs font-bold text-primary">
                          {getPseTeamOptionLabel(applicant.team)}
                        </div>
                      </div>
                    </div>

                    {/* Observação Exclusiva da Gestão/Banca do Case */}
                    <div className="rounded-xl border border-border/70 bg-background/80 p-3">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-text-secondary mb-1.5">
                        Parecer da Banca do Case (Visível apenas para Liderança/Gestão/Admin):
                      </label>
                      <Input
                        placeholder="Ex: Entregou case exemplar com boa arquitetura. Recomendado para admissão."
                        value={applicant.managerNote || ""}
                        onChange={(e) => handleManagerNoteChange(applicant.id, e.target.value)}
                        className="bg-white text-xs !min-h-[42px] !py-2"
                      />
                    </div>

                    {/* Botões de Decisão Final */}
                    <div className="flex flex-col gap-2.5 border-t border-border/60 pt-3">
                      <span className="text-[11px] text-text-secondary font-medium">Decisão de Membro:</span>
                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-border/40">
                        {applicant.status !== "aprovado" && (
                          <Button
                            variant="ghost"
                            className="text-xs !py-1.5 !px-3 !min-h-0 whitespace-nowrap text-success font-bold"
                            onClick={() => handleApplicantStatusChange(applicant.id, "aprovado")}
                          >
                            Aprovar ✅
                          </Button>
                        )}
                        {applicant.status !== "reprovado" && (
                          <Button
                            variant="ghost"
                            className="text-xs !py-1.5 !px-3 !min-h-0 whitespace-nowrap text-error font-bold"
                            onClick={() => handleApplicantStatusChange(applicant.id, "reprovado")}
                          >
                            Reprovar ❌
                          </Button>
                        )}
                        {applicant.status !== "desistiu" && (
                          <Button
                            variant="ghost"
                            className="text-xs !py-1.5 !px-3 !min-h-0 whitespace-nowrap text-text-secondary font-bold"
                            onClick={() => handleApplicantStatusChange(applicant.id, "desistiu")}
                          >
                            Desistiu ⚪
                          </Button>
                        )}
                        {applicant.status !== "pendente" && (
                          <Button
                            variant="ghost"
                            className="text-xs !py-1.5 !px-3 !min-h-0 whitespace-nowrap text-text-muted font-bold"
                            onClick={() => handleApplicantStatusChange(applicant.id, "pendente")}
                          >
                            ↺ Desfazer
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                ))
              ) : (
                <Card className="col-span-full py-10 text-center text-text-secondary">
                  <p className="text-base font-semibold">
                    {scopedApplicants.length === 0
                      ? "Nenhum trainee desta equipe está na etapa de Case no momento."
                      : "Nenhum candidato encontrado com os filtros selecionados."}
                  </p>
                </Card>
              )}
            </div>
          </div>
        )}


      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
