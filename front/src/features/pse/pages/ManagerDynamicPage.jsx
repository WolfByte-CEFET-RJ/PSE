import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { navigationItems } from "../../platform/home/mocks/home.data";
import { useAuth } from "../../../app/auth/AuthContext";
import { Can } from "../../../app/auth/Can";
import { PERMISSIONS } from "../../../app/auth/permissions";
import { CreateDynamicModal } from "../components/CreateDynamicModal";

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
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M12 5v14M5 12h14" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const initialSessions = [
  {
    id: "1208",
    title: "Sessão 12/08 • Presencial",
    date: "Quinta, 12/08",
    time: "14:00 - 17:00",
    location: "Sala 02 (Bloco A)",
    totalCandidates: 6,
    evaluatedCandidates: 6,
    status: "em_andamento",
    evaluators: ["Profa. Helena", "Prof. Ricardo"],
  },
  {
    id: "1308",
    title: "Sessão 13/08 • Presencial",
    date: "Sexta, 13/08",
    time: "09:00 - 12:00",
    location: "Auditório Principal",
    totalCandidates: 8,
    evaluatedCandidates: 0,
    status: "agendada",
    evaluators: ["Profa. Helena"],
  },
  {
    id: "1408",
    title: "Sessão 14/08 • Online",
    date: "Sábado, 14/08",
    time: "15:00 - 18:00",
    location: "Google Meet",
    totalCandidates: 5,
    evaluatedCandidates: 5,
    status: "concluida",
    evaluators: ["Prof. Ricardo"],
  },
];

const initialRescheduleRequests = [
  {
    id: "req-1",
    candidateName: "Maria Santos",
    candidateTeam: "WolfBotz",
    currentSessionDate: "Quinta, 12/08 • 14:00",
    requestedSessionDate: "Sexta, 13/08 • 09:00",
    reason: "Conflito de horário com prova da faculdade na quinta à tarde.",
    status: "pendente",
  },
];

export function ManagerDynamicPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();

  const [activeTab, setActiveTab] = useState("sessoes"); // 'sessoes' | 'remarcacoes'
  const [sessions, setSessions] = useState(initialSessions);
  const [rescheduleRequests, setRescheduleRequests] = useState(initialRescheduleRequests);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState("");

  const canManage = hasPermission(PERMISSIONS.MANAGE_DYNAMIC);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4000);
  };

  // Criar nova dinâmica
  const handleCreateDynamic = (newDynamicData) => {
    const newSession = {
      id: String(Date.now()).slice(-4),
      title: `${newDynamicData.title} • ${newDynamicData.mode}`,
      date: newDynamicData.date,
      time: `${newDynamicData.startTime} - ${newDynamicData.endTime}`,
      location: newDynamicData.location,
      totalCandidates: 0,
      evaluatedCandidates: 0,
      status: "agendada",
      evaluators: ["Equipe de Avaliação"],
    };

    setSessions((prev) => [newSession, ...prev]);
    showToast("✅ Nova dinâmica agendada com sucesso!");
  };

  // Aceitar solicitação de remarcação
  const handleApproveReschedule = (requestId) => {
    setRescheduleRequests((prev) =>
      prev.map((req) => (req.id === requestId ? { ...req, status: "aprovado" } : req))
    );
    showToast("✅ Solicitação de remarcação APROVADA com sucesso!");
  };

  // Recusar solicitação de remarcação
  const handleRejectReschedule = (requestId) => {
    setRescheduleRequests((prev) =>
      prev.map((req) => (req.id === requestId ? { ...req, status: "recusado" } : req))
    );
    showToast("❌ Solicitação de remarcação recusada.");
  };

  const pendingCount = rescheduleRequests.filter((r) => r.status === "pendente").length;

  return (
    <main className="min-h-screen bg-background pb-24">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-8">
        
        {/* Cabeçalho com Botão de Voltar */}
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para a página anterior"
            variant="secondary"
            onClick={() => navigate(-1)}
            className="h-10 w-10 shrink-0"
          >
            <BackArrowIcon />
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title="Gestão de Dinâmicas em Grupo" initials="RF" />
          </div>
        </div>

        {/* Banner Didático de Informações da Etapa */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <span className="text-xs font-bold text-primary uppercase tracking-wider">Etapa 3 • Dinâmicas de Grupo</span>
            <h2 className="text-xl font-bold text-text-primary mt-1">Gerenciamento de Bancas e Sessões Ao Vivo</h2>
            <p className="text-xs text-text-secondary mt-1 max-w-xl">
              Organize os agendamentos, execute chamadas e avaliações ao vivo com os grupos de candidatos.
            </p>
          </div>

          {canManage && (
            <Button
              variant="primary"
              onClick={() => setIsModalOpen(true)}
              className="shrink-0 flex items-center gap-2 shadow-sm"
            >
              <PlusIcon />
              <span>Nova Dinâmica</span>
            </Button>
          )}
        </Card>

        {/* Navegação por Abas com Scroll Horizontal Deslizável no Celular */}
        <Card className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-2.5 overflow-x-auto whitespace-nowrap pb-1 sm:pb-0 scrollbar-none w-full sm:w-auto">
            
            {/* Botão da Aba 1: Sessões Criadas */}
            <button
              type="button"
              onClick={() => setActiveTab("sessoes")}
              className={`
                flex items-center justify-center gap-2.5 rounded-full px-5 py-2.5 text-sm font-bold transition-all duration-200 cursor-pointer min-h-[44px] shrink-0
                ${activeTab === "sessoes"
                  ? "bg-primary text-white shadow-sm"
                  : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
              `}
            >
              <span className="text-lg shrink-0 leading-none">📅</span>
              <span>Sessões Criadas ({sessions.length})</span>
            </button>

            {/* Botão da Aba 2: Solicitações de Remarcação */}
            <Can permission={PERMISSIONS.MANAGE_DYNAMIC}>
              <button
                type="button"
                onClick={() => setActiveTab("remarcacoes")}
                className={`
                  relative flex items-center justify-center gap-2.5 rounded-full px-5 py-2.5 text-sm font-bold transition-all duration-200 cursor-pointer min-h-[44px] shrink-0
                  ${activeTab === "remarcacoes"
                    ? "bg-warning text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                `}
              >
                <span className="text-lg shrink-0 leading-none">🔔</span>
                <span>Solicitações de Remarcação</span>
                {pendingCount > 0 && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-danger text-[11px] font-bold text-white shrink-0 ml-1">
                    {pendingCount}
                  </span>
                )}
              </button>
            </Can>
          </div>

          <Can permission={PERMISSIONS.MANAGE_DYNAMIC}>
            <Button
              variant="primary"
              className="hidden md:flex items-center gap-1.5 shadow-sm shrink-0"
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
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant={
                        session.status === "em_andamento"
                          ? "primary"
                          : session.status === "concluida"
                          ? "success"
                          : "secondary"
                      }
                    >
                      {session.status === "em_andamento"
                        ? "Ao Vivo"
                        : session.status === "concluida"
                        ? "Concluída"
                        : "Agendada"}
                    </Badge>
                    <span className="text-xs font-bold text-text-secondary">#Sessão {session.id}</span>
                  </div>

                  <div>
                    <h3 className="font-bold text-text-primary text-base">{session.title}</h3>
                    <p className="text-xs text-text-secondary mt-1">{session.date} • {session.time}</p>
                    <p className="text-xs text-text-secondary mt-0.5">📍 {session.location}</p>
                  </div>

                  <div className="rounded-xl bg-background p-3 border border-border/60 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Candidatos:</span>
                      <span className="font-bold text-text-primary">{session.totalCandidates} inscritos</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Banca:</span>
                      <span className="font-bold text-text-primary">{session.evaluators.join(", ")}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
                  <Button
                    variant="primary"
                    className="w-full text-xs py-2"
                    onClick={() => navigate(`/admin/dinamicas/execucao/${session.id}`)}
                  >
                    {session.status === "em_andamento" ? "Acessar Sessão Ao Vivo ➔" : "Iniciar / Ver Sessão ➔"}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* CONTEÚDO DA ABA 2: SOLICITAÇÕES DE REMARCAÇÃO */}
        {activeTab === "remarcacoes" && (
          <Card className="flex flex-col gap-4 py-5">
            <div className="border-b border-border/60 pb-3">
              <h3 className="text-lg font-bold text-text-primary">Solicitações de Remarcação Pendentes</h3>
              <p className="text-xs text-text-secondary mt-0.5">
                Avalie e responda aos pedidos de alteração de horário dos candidatos.
              </p>
            </div>

            {rescheduleRequests.length > 0 ? (
              <div className="space-y-4">
                {rescheduleRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-4 rounded-2xl border border-border/70 bg-background/50"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-text-primary text-base">{req.candidateName}</span>
                        <Badge variant="primary">{req.candidateTeam}</Badge>
                        <Badge
                          variant={
                            req.status === "aprovado"
                              ? "success"
                              : req.status === "recusado"
                              ? "danger"
                              : "warning"
                          }
                        >
                          {req.status === "aprovado"
                            ? "Aprovado ✅"
                            : req.status === "recusado"
                            ? "Recusado ❌"
                            : "Pendente ⏳"}
                        </Badge>
                      </div>

                      <p className="text-xs text-text-secondary">
                        <span className="font-bold text-danger">Data Atual:</span> {req.currentSessionDate} ➔{" "}
                        <span className="font-bold text-success">Nova Data Solicitada:</span> {req.requestedSessionDate}
                      </p>

                      <p className="text-xs text-text-primary italic mt-1 bg-white p-2.5 rounded-xl border border-border/60">
                        "{req.reason}"
                      </p>
                    </div>

                    {req.status === "pendente" && canManage ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="secondary"
                          onClick={() => handleRejectReschedule(req.id)}
                          className="text-xs px-3"
                        >
                          Recusar ❌
                        </Button>
                        <Button
                          variant="success"
                          onClick={() => handleApproveReschedule(req.id)}
                          className="text-xs px-3"
                        >
                          Aceitar Remarcação ✅
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-text-secondary">
                <p className="text-base font-semibold">Nenhuma solicitação de remarcação pendente.</p>
              </div>
            )}
          </Card>
        )}

        {/* Feedback Toast Temporário */}
        {toastMessage ? (
          <div className="fixed bottom-20 right-6 z-50 rounded-2xl bg-slate-900 px-5 py-3 text-xs font-bold text-white shadow-2xl animate-bounce">
            {toastMessage}
          </div>
        ) : null}

        {/* Modal de Criação de Nova Dinâmica */}
        <CreateDynamicModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onCreate={handleCreateDynamic}
        />

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
