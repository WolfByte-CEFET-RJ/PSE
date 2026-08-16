import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Input } from "../../../components/ui/Input/Input";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { Modal } from "../../../components/ui/Modal/Modal";
import { navigationItems } from "../../platform/home/mocks/home.data";
import { CreateDynamicModal } from "../components/CreateDynamicModal";
import { Can } from "../../../app/auth/Can";
import { PERMISSIONS } from "../../../app/auth/permissions";
import { useAuth } from "../../../app/auth/AuthContext";

function BackArrowIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
    >
      <line x1="12" y1="5" x2="12" y2="19" strokeLinecap="round" />
      <line x1="5" y1="12" x2="19" y2="12" strokeLinecap="round" />
    </svg>
  );
}

const initialSessions = [
  {
    id: "slot-1",
    date: "Quinta-feira, 12/08",
    time: "14:00 - 17:00",
    location: "Sala 02 (Bloco A)",
    availableSeats: 10,
    bookedCount: 6,
    instructor: "Profa. Helena & Equipe WolfByte",
    status: "agendada",
  },
  {
    id: "slot-2",
    date: "Sexta-feira, 13/08",
    time: "09:00 - 12:00",
    location: "Sala 04 (Bloco B)",
    availableSeats: 8,
    bookedCount: 6,
    instructor: "Prof. Ricardo & Equipe WolfBotz",
    status: "agendada",
  },
  {
    id: "slot-3",
    date: "Sexta-feira, 13/08",
    time: "14:00 - 17:00",
    location: "Auditório Principal",
    availableSeats: 12,
    bookedCount: 6,
    instructor: "Banca Geral do PSE",
    status: "agendada",
  },
];

const initialPendingReschedules = [
  {
    id: "resched-1",
    candidateName: "Rafael Souza",
    email: "rafael@pse.com.br",
    team: "WolfByte (IA & Web)",
    currentSlot: "Quinta-feira, 12/08 às 14:00",
    requestedSlot: "Sexta-feira, 13/08 às 09:00",
    justification: "Terei uma prova presencial na faculdade no horário atual.",
    status: "pendente",
    dateSent: "Hoje às 10:30",
  },
];

const initialDynamicApplicants = [
  {
    id: "d-1",
    name: "João Silva",
    email: "joao.silva@email.com",
    matricula: "20261001ABC",
    team: "WolfByte (IA & Web)",
    initials: "JS",
    status: "aprovado",
    managerNote: "Forte candidato para a WolfByte. Manter prioridade no Case.",
    evaluations: [
      { evaluator: "Profa. Helena", comunicacao: 5, lideranca: 5, trabalhoEquipe: 4, resolucaoProblemas: 4, parecer: "Articulou bem as ideias do grupo e tomou a iniciativa no desafio lógico." },
      { evaluator: "Eng. Ricardo", comunicacao: 4, lideranca: 4, trabalhoEquipe: 5, resolucaoProblemas: 5, parecer: "Demonstrou foco técnico excelente e postura colaborativa." }
    ]
  },
  {
    id: "d-2",
    name: "Maria Santos",
    email: "maria.santos@email.com",
    matricula: "20261002DEF",
    team: "WolfBotz (Robótica)",
    initials: "MS",
    status: "pendente",
    managerNote: "",
    evaluations: [
      { evaluator: "Profa. Helena", comunicacao: 4, lideranca: 3, trabalhoEquipe: 4, resolucaoProblemas: 4, parecer: "Participou ativamente, ouvindo os colegas com atenção." }
    ]
  },
  {
    id: "d-3",
    name: "Carlos Eduardo",
    email: "carlos.edu@email.com",
    matricula: "20261003GHI",
    team: "RocketWolf (Aeroespacial)",
    initials: "CE",
    status: "pendente",
    managerNote: "",
    evaluations: [
      { evaluator: "Eng. Ricardo", comunicacao: 3, lideranca: 3, trabalhoEquipe: 3, resolucaoProblemas: 4, parecer: "Perfil mais reservado durante as discussões do grupo." }
    ]
  },
  {
    id: "d-4",
    name: "Ana Clara Oliveira",
    email: "ana.clara@email.com",
    matricula: "20261004JKL",
    team: "WolfByte (IA & Web)",
    initials: "AO",
    status: "aprovado",
    managerNote: "Ótima mediação de conflitos, recomendada para liderança.",
    evaluations: [
      { evaluator: "Profa. Helena", comunicacao: 5, lideranca: 4, trabalhoEquipe: 5, resolucaoProblemas: 4, parecer: "Excelente inteligência emocional e resolução de divergências." }
    ]
  },
  {
    id: "d-5",
    name: "Pedro Henrique",
    email: "pedro.h@email.com",
    matricula: "20261005MNO",
    team: "FótonWolf (Optoeletrônica)",
    initials: "PH",
    status: "reprovado",
    managerNote: "Reprovado por dispersão nas tarefas em grupo.",
    evaluations: [
      { evaluator: "Eng. Ricardo", comunicacao: 2, lideranca: 2, trabalhoEquipe: 2, resolucaoProblemas: 3, parecer: "Pouca interação com a equipe e dispersão durante as tarefas propostas." }
    ]
  },
  {
    id: "d-6",
    name: "Lucas Ferreira",
    email: "lucas.ferreira@email.com",
    matricula: "20261006PQR",
    team: "Gestão Operacional",
    initials: "LF",
    status: "desistiu",
    managerNote: "Informou choque de horários com estágio presencial.",
    evaluations: []
  }
];

const teamFilterOptions = [
  "Todos",
  "WolfByte (IA & Web)",
  "WolfBotz (Robótica)",
  "RocketWolf (Aeroespacial)",
  "FótonWolf (Optoeletrônica)",
  "Gestão Operacional",
];

export function ManagerDynamicPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const isManager = hasPermission(PERMISSIONS.MANAGE_DYNAMIC);

  // DIDÁTICO: Estado de navegação por abas ('sessoes' | 'remarcacoes' | 'aprovacao')
  const [activeTab, setActiveTab] = useState("sessoes");
  const [sessions, setSessions] = useState(initialSessions);
  const [reschedules, setReschedules] = useState(initialPendingReschedules);

  // DIDÁTICO: Estado do gerenciamento de aprovação dos candidatos na Etapa de Dinâmica
  const [dynamicApplicants, setDynamicApplicants] = useState(initialDynamicApplicants);
  const [applicantSearch, setApplicantSearch] = useState("");
  const [applicantStatusFilter, setApplicantStatusFilter] = useState("Todos");
  const [applicantTeamFilter, setApplicantTeamFilter] = useState("Todos");

  // DIDÁTICO: Estado do modal de visualização de avaliações da banca
  const [selectedApplicantForDetails, setSelectedApplicantForDetails] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [feedback, setFeedback] = useState("");

  const pendingCount = reschedules.filter((r) => r.status === "pendente").length;

  // DIDÁTICO: Regra do Gate — calcula quantos trainees ainda estão sem decisão nesta etapa
  const pendingApprovalCount = dynamicApplicants.filter((a) => a.status === "pendente").length;
  const isGateUnlocked = pendingApprovalCount === 0;

  const handleCreateSession = (newSession) => {
    setSessions((prev) => [newSession, ...prev]);
    showToast(`✨ Dinâmica "${newSession.date}" criada com sucesso!`);
  };

  const handleAcceptReschedule = (id) => {
    setReschedules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: "aprovado" } : r))
    );
    showToast("✅ Solicitação de remarcação APROVADA com sucesso!");
  };

  const handleRejectReschedule = (id) => {
    setReschedules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: "recusado" } : r))
    );
    showToast("❌ Solicitação de remarcação recusada.");
  };

  // DIDÁTICO: Altera a decisão de aprovação de um candidato (aprovado, reprovado, desistiu, pendente)
  const handleApplicantStatusChange = (id, newStatus) => {
    setDynamicApplicants((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a))
    );
    const labels = {
      aprovado: "🟢 Candidato APROVADO para a próxima etapa!",
      reprovado: "🔴 Candidato marcado como REPROVADO.",
      desistiu: "⚪ Desistência registrada.",
      pendente: "↺ Status retornado para Pendente.",
    };
    showToast(labels[newStatus] || "Status atualizado!");
  };

  // DIDÁTICO: Atualiza a observação interna exclusiva do Gestor/Admin
  const handleManagerNoteChange = (id, noteText) => {
    setDynamicApplicants((prev) =>
      prev.map((a) => (a.id === id ? { ...a, managerNote: noteText } : a))
    );
  };

  const showToast = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(""), 4000);
  };

  // DIDÁTICO: Filtro dos candidatos por busca, status e equipe
  const filteredApplicants = dynamicApplicants.filter((applicant) => {
    const matchesSearch =
      applicant.name.toLowerCase().includes(applicantSearch.toLowerCase()) ||
      applicant.email.toLowerCase().includes(applicantSearch.toLowerCase()) ||
      applicant.matricula.toLowerCase().includes(applicantSearch.toLowerCase());

    const matchesTeam =
      applicantTeamFilter === "Todos" || applicant.team === applicantTeamFilter;

    const matchesStatus =
      applicantStatusFilter === "Todos" ||
      applicant.status === applicantStatusFilter.toLowerCase();

    return matchesSearch && matchesTeam && matchesStatus;
  });

  const statusBadgeMap = {
    aprovado: { label: "Aprovado ✅", variant: "success" },
    reprovado: { label: "Reprovado ❌", variant: "danger" },
    desistiu: { label: "Desistiu ⚪", variant: "secondary" },
    pendente: { label: "Pendente ⏳", variant: "warning" },
  };

  return (
    <main className="min-h-screen bg-background pb-28 relative">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">
        
        {/* Cabeçalho com botão de Voltar */}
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
            <DashboardHeader title={isManager ? "Gestão de Dinâmicas" : "Agenda de Avaliação"} initials="RF" />
          </div>
        </div>

        {/* Banner de Métrica Limpo do Gestor */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              {isManager ? "PSE 2026 • Painel do Gestor" : "PSE 2026 • Painel do Avaliador"}
            </span>
            <h2 className="text-2xl font-bold text-text-primary mt-1">
              {isManager ? "Dinâmicas em Grupo Organizadas" : "Sua Agenda de Avaliações"}
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              {isManager
                ? "Gerencie os dias de avaliação, avaliadores, remarcações e aprovações de trainees."
                : "Visualize as sessões de dinâmica em grupo atribuídas a você."}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-primary/20 text-center min-w-[100px]">
              <span className="text-xs font-bold uppercase text-text-secondary">Sessões</span>
              <p className="text-2xl font-headline font-bold text-primary">{sessions.length}</p>
            </div>
            {isManager ? (
              <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-warning/40 text-center min-w-[100px]">
                <span className="text-xs font-bold uppercase text-warning-dark">Pedidos</span>
                <p className="text-2xl font-headline font-bold text-warning-dark">{pendingCount}</p>
              </div>
            ) : null}
          </div>
        </Card>

        {/* Feedback Temporário (Toast) */}
        {feedback ? (
          <div className="rounded-xl border border-primary bg-primary-light p-4 text-sm font-bold text-primary animate-fade-in">
            {feedback}
          </div>
        ) : null}

        {/* Navegação por Abas (Sessões vs Remarcações vs Aprovação) */}
        <Card className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => setActiveTab("sessoes")}
              className={`
                rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 shrink-0
                ${activeTab === "sessoes"
                  ? "bg-primary text-white shadow-sm"
                  : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
              `}
            >
              Sessões Criadas ({sessions.length})
            </button>

            <Can permission={PERMISSIONS.MANAGE_DYNAMIC}>
              <button
                type="button"
                onClick={() => setActiveTab("remarcacoes")}
                className={`
                  relative rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 shrink-0 flex items-center gap-2
                  ${activeTab === "remarcacoes"
                    ? "bg-warning text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                `}
              >
                <span>Remarcações</span>
                {pendingCount > 0 && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-danger text-[11px] font-bold text-white">
                    {pendingCount}
                  </span>
                )}
              </button>
            </Can>

            {/* DIDÁTICO: Aba de Aprovação de Trainees para a Etapa de Dinâmicas */}
            <Can permission={PERMISSIONS.MANAGE_DYNAMIC}>
              <button
                type="button"
                onClick={() => setActiveTab("aprovacao")}
                className={`
                  relative rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 shrink-0 flex items-center gap-2
                  ${activeTab === "aprovacao"
                    ? "bg-success text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                `}
              >
                <span>Aprovação de Trainees ({dynamicApplicants.length})</span>
                {pendingApprovalCount > 0 && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-warning text-[11px] font-bold text-white">
                    {pendingApprovalCount}
                  </span>
                )}
              </button>
            </Can>
          </div>

          <Can permission={PERMISSIONS.MANAGE_DYNAMIC}>
            <Button
              variant="primary"
              className="hidden sm:flex items-center gap-1.5 shadow-sm"
              onClick={() => setIsModalOpen(true)}
            >
              <PlusIcon />
              <span>Nova Dinâmica</span>
            </Button>
          </Can>
        </Card>

        {/* CONTEÚDO DA ABA 1: SESSÕES CRIADAS */}
        {activeTab === "sessoes" && (
          <div className="grid gap-4 md:grid-cols-3">
            {sessions.map((session) => (
              <Card
                key={session.id}
                className="flex flex-col justify-between gap-5 p-5 border-border/80 hover:border-primary/40 transition-all duration-200"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-text-primary text-sm">{session.date}</span>
                    <Badge variant="primary">{session.bookedCount}/{session.availableSeats} Inscritos</Badge>
                  </div>

                  <div className="rounded-xl border border-border/60 bg-background/60 p-3">
                    <p className="text-lg font-bold font-headline text-primary">{session.time}</p>
                    <p className="text-xs text-text-secondary mt-1">📍 {session.location}</p>
                  </div>

                  <div className="text-xs text-text-secondary">
                    <span>Avaliadores: <strong className="text-text-primary">{session.instructor}</strong></span>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2 border-t border-border/60">
                  <Button
                    fullWidth
                    variant="primary"
                    className="shadow-sm"
                    onClick={() => navigate(`/admin/dinamicas/${session.id}/execucao`)}
                  >
                    🚀 Iniciar Dinâmica ao Vivo
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* CONTEÚDO DA ABA 2: SOLICITAÇÕES DE REMARCAÇÃO */}
        {activeTab === "remarcacoes" && (
          <div className="flex flex-col gap-4">
            {reschedules.length > 0 ? (
              reschedules.map((req) => (
                <Card
                  key={req.id}
                  className={`
                    flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-5 transition-all duration-200
                    ${req.status === "pendente" ? "border-warning/50 bg-warning-light/20" : ""}
                  `}
                >
                  <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-text-primary text-base">{req.candidateName}</h3>
                      <span className="text-xs text-text-secondary">({req.team})</span>
                      {req.status === "pendente" && <Badge variant="warning">Pendente de Análise</Badge>}
                      {req.status === "aprovado" && <Badge variant="success">Aprovado</Badge>}
                      {req.status === "recusado" && <Badge variant="danger">Recusado</Badge>}
                    </div>

                    <p className="text-xs text-text-secondary">
                      Horário Atual: <strong className="text-danger">{req.currentSlot}</strong> ➔ Solicitado: <strong className="text-success">{req.requestedSlot}</strong>
                    </p>

                    <div className="mt-2 rounded-xl bg-white p-3 border border-border/60 text-xs text-text-primary">
                      <span className="font-bold text-text-secondary uppercase text-[10px] block mb-1">Justificativa enviada pelo candidato:</span>
                      "{req.justification}"
                    </div>
                  </div>

                  {/* Ações de Aprovação / Recusa */}
                  {req.status === "pendente" ? (
                    <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                      <Button
                        variant="ghost"
                        className="text-danger hover:bg-danger-light"
                        onClick={() => handleRejectReschedule(req.id)}
                      >
                        Recusar ❌
                      </Button>
                      <Button
                        variant="primary"
                        onClick={() => handleAcceptReschedule(req.id)}
                      >
                        Aceitar Remarcação ✅
                      </Button>
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-text-secondary shrink-0">
                      Processado ({req.status})
                    </span>
                  )}
                </Card>
              ))
            ) : (
              <Card className="py-10 text-center text-text-secondary">
                <p className="text-base font-semibold">Nenhuma solicitação de remarcação pendente.</p>
              </Card>
            )}
          </div>
        )}

        {/* CONTEÚDO DA ABA 3: APROVAÇÃO DE TRAINEES (REGRA DO GATE E RESULTADO DA ETAPA) */}
        {activeTab === "aprovacao" && (
          <div className="flex flex-col gap-5">
            
            {/* DIDÁTICO: Banner do Gate de Transição de Etapa */}
            <Card className={`p-5 transition-all duration-200 border-2 ${isGateUnlocked ? "border-success bg-success-light/20" : "border-warning/60 bg-warning-light/20"}`}>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Etapa 2 • Dinâmicas de Grupo</span>
                    <Badge variant={isGateUnlocked ? "success" : "warning"}>
                      {isGateUnlocked ? "Gate Liberado 🟢" : "Gate Bloqueado ⚠️"}
                    </Badge>
                  </div>
                  <h3 className="text-lg font-bold text-text-primary mt-1">
                    {isGateUnlocked
                      ? "✨ Todos os trainees desta etapa foram avaliados e processados!"
                      : `Aguardando decisão para ${pendingApprovalCount} trainee(s) nesta etapa`}
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {isGateUnlocked
                      ? "O Admin pode agora avançar com segurança para a Etapa 3 (Entrevistas Individuais)."
                      : "Para liberar a transição de etapa, defina o status (Aprovado, Reprovado ou Desistiu) de cada candidato."}
                  </p>
                </div>

                <Button
                  variant={isGateUnlocked ? "primary" : "ghost"}
                  disabled={!isGateUnlocked}
                  className={!isGateUnlocked ? "opacity-60 cursor-not-allowed" : "shadow-md"}
                  onClick={() => {
                    if (isGateUnlocked) {
                      showToast("🚀 Transição de etapa realizada! Trainees aprovados avançaram para a Etapa 3.");
                    }
                  }}
                >
                  {isGateUnlocked ? "Avançar para Etapa 3 (Entrevistas) ➔" : "🔒 Transição Bloqueada"}
                </Button>
              </div>
            </Card>

            {/* Filtros e Busca de Candidatos na Aba de Aprovação */}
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

              {/* Filtro por Status da Decisão */}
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

              {/* Filtro por Equipe */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 scrollbar-none">
                {teamFilterOptions.map((team) => (
                  <button
                    key={team}
                    type="button"
                    onClick={() => setApplicantTeamFilter(team)}
                    className={`
                      shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-200
                      ${applicantTeamFilter === team
                        ? "bg-primary text-white shadow-sm"
                        : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                    `}
                  >
                    {team}
                  </button>
                ))}
              </div>
            </Card>

            {/* Grid de Cards de Candidatos com Decisão e Observação do Gestor */}
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredApplicants.length > 0 ? (
                filteredApplicants.map((applicant) => (
                  <Card
                    key={applicant.id}
                    className={`
                      flex flex-col justify-between gap-4 p-5 transition-all duration-200
                      ${applicant.status === "aprovado" ? "hover:border-success/50" : ""}
                      ${applicant.status === "reprovado" ? "opacity-80 hover:border-error/40" : ""}
                      ${applicant.status === "desistiu" ? "opacity-60 bg-surface-muted/50" : ""}
                      ${applicant.status === "pendente" ? "border-warning/40 hover:border-warning" : ""}
                    `}
                  >
                    <div className="flex items-start gap-3.5">
                      <Avatar initials={applicant.initials} size="md" />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-bold text-text-primary text-base truncate">
                            {applicant.name}
                          </h3>
                          {statusBadgeMap[applicant.status] ? (
                            <Badge variant={statusBadgeMap[applicant.status].variant}>
                              {statusBadgeMap[applicant.status].label}
                            </Badge>
                          ) : null}
                        </div>

                        <p className="text-xs text-text-secondary mt-0.5 truncate">
                          {applicant.email} • {applicant.matricula}
                        </p>

                        <div className="mt-2 inline-block rounded-lg bg-primary-light/50 px-2.5 py-1 text-xs font-bold text-primary">
                          {applicant.team}
                        </div>
                      </div>
                    </div>

                    {/* DIDÁTICO: Observação Exclusiva da Gestão/Admin */}
                    <div className="rounded-xl border border-border/70 bg-background/80 p-3">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-text-secondary mb-1">
                        Observação Interna da Gestão (Visível apenas para Gestores/Admins):
                      </label>
                      <Input
                        placeholder="Ex: Candidato forte para a WolfByte. Acompanhar no Case."
                        value={applicant.managerNote || ""}
                        onChange={(e) => handleManagerNoteChange(applicant.id, e.target.value)}
                        className="bg-white text-xs"
                      />
                    </div>

                    {/* Botões de Ação de Aprovação + Ver Pareceres da Banca */}
                    <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
                      <div className="flex items-center justify-between">
                        <Button
                          variant="ghost"
                          className="text-xs py-1 px-2 min-h-0 text-primary font-bold"
                          onClick={() => setSelectedApplicantForDetails(applicant)}
                        >
                          🔍 Ver Pareceres da Banca ({applicant.evaluations?.length || 0})
                        </Button>

                        <div className="flex items-center gap-1">
                          {applicant.status !== "aprovado" && (
                            <Button
                              variant="ghost"
                              className="text-xs py-1 px-2 min-h-0 text-success font-bold"
                              onClick={() => handleApplicantStatusChange(applicant.id, "aprovado")}
                            >
                              Aprovar ✅
                            </Button>
                          )}
                          {applicant.status !== "reprovado" && (
                            <Button
                              variant="ghost"
                              className="text-xs py-1 px-2 min-h-0 text-error font-bold"
                              onClick={() => handleApplicantStatusChange(applicant.id, "reprovado")}
                            >
                              Reprovar ❌
                            </Button>
                          )}
                          {applicant.status !== "desistiu" && (
                            <Button
                              variant="ghost"
                              className="text-xs py-1 px-2 min-h-0 text-text-secondary font-bold"
                              onClick={() => handleApplicantStatusChange(applicant.id, "desistiu")}
                            >
                              Desistiu ⚪
                            </Button>
                          )}
                          {applicant.status !== "pendente" && (
                            <Button
                              variant="ghost"
                              className="text-xs py-1 px-2 min-h-0 text-text-muted font-bold"
                              onClick={() => handleApplicantStatusChange(applicant.id, "pendente")}
                            >
                              ↺ Desfazer
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </Card>
                ))
              ) : (
                <Card className="col-span-full py-10 text-center text-text-secondary">
                  <p className="text-base font-semibold">Nenhum candidato encontrado com os filtros selecionados.</p>
                </Card>
              )}
            </div>
          </div>
        )}

      </div>

      {/* DIDÁTICO: Modal de Visualização Detalhada dos Pareceres da Banca */}
      <Modal
        open={!!selectedApplicantForDetails}
        onClose={() => setSelectedApplicantForDetails(null)}
        title={selectedApplicantForDetails ? `Avaliações da Banca — ${selectedApplicantForDetails.name}` : ""}
      >
        {selectedApplicantForDetails && (
          <div className="flex flex-col gap-4 text-xs text-text-primary">
            <div className="flex items-center justify-between rounded-xl bg-primary-light/30 p-3 border border-primary/20">
              <div>
                <p className="font-bold text-sm text-primary">{selectedApplicantForDetails.name}</p>
                <p className="text-text-secondary">{selectedApplicantForDetails.email} • {selectedApplicantForDetails.team}</p>
              </div>
              <Badge variant="primary">
                {selectedApplicantForDetails.evaluations?.length || 0} Avaliação(ões)
              </Badge>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-xs uppercase tracking-wider text-text-secondary">Pareceres e Notas dos Avaliadores:</h4>
              {selectedApplicantForDetails.evaluations && selectedApplicantForDetails.evaluations.length > 0 ? (
                selectedApplicantForDetails.evaluations.map((ev, index) => (
                  <Card key={index} className="flex flex-col gap-2 p-3 bg-background border-border/80">
                    <div className="flex items-center justify-between border-b border-border/50 pb-2">
                      <span className="font-bold text-text-primary">👤 Avaliador: {ev.evaluator}</span>
                      <span className="text-[11px] font-bold text-primary bg-primary-light px-2 py-0.5 rounded-full">
                        Média: {(((ev.comunicacao + ev.lideranca + ev.trabalhoEquipe + ev.resolucaoProblemas) / 4)).toFixed(1)} / 5.0
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-white p-2 rounded-lg border border-border/50">
                      <span>Comunicação: <strong className="text-primary">{ev.comunicacao}/5</strong></span>
                      <span>Liderança: <strong className="text-primary">{ev.lideranca}/5</strong></span>
                      <span>Trabalho em Equipe: <strong className="text-primary">{ev.trabalhoEquipe}/5</strong></span>
                      <span>Resolução de Problemas: <strong className="text-primary">{ev.resolucaoProblemas}/5</strong></span>
                    </div>
                    <p className="text-xs text-text-secondary italic mt-1 bg-white p-2 rounded-lg border border-border/50">
                      "{ev.parecer}"
                    </p>
                  </Card>
                ))
              ) : (
                <Card className="py-6 text-center text-text-secondary">
                  <p className="text-sm font-semibold">Nenhum parecer preenchido para este candidato ainda.</p>
                </Card>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Botão Flutuante (FAB) para Mobile / Acesso Rápido */}
      <Can permission={PERMISSIONS.MANAGE_DYNAMIC}>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="fixed bottom-20 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white shadow-xl hover:scale-105 active:scale-95 transition-all duration-200 sm:hidden"
          aria-label="Criar nova dinâmica"
        >
          <PlusIcon />
        </button>
      </Can>

      {/* Modal de Criação de Dinâmica */}
      <CreateDynamicModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onCreate={handleCreateSession}
      />

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
