import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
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

export function ManagerDynamicPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const isManager = hasPermission(PERMISSIONS.MANAGE_DYNAMIC);

  const [activeTab, setActiveTab] = useState("sessoes"); // 'sessoes' | 'remarcacoes'
  const [sessions, setSessions] = useState(initialSessions);
  const [reschedules, setReschedules] = useState(initialPendingReschedules);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [feedback, setFeedback] = useState("");

  const pendingCount = reschedules.filter((r) => r.status === "pendente").length;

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

  const showToast = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(""), 4000);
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
                ? "Gerencie os dias de avaliação, avaliadores e remarcações."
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

        {/* Navegação por Abas (Sessões vs Remarcações) */}
        <Card className="flex items-center justify-between py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("sessoes")}
              className={`
                rounded-full px-4 py-2 text-sm font-bold transition-all duration-200
                ${activeTab === "sessoes"
                  ? "bg-primary text-white shadow-sm"
                  : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
              `}
            >
              📅 Sessões Criadas ({sessions.length})
            </button>

            <Can permission={PERMISSIONS.MANAGE_DYNAMIC}>
              <button
                type="button"
                onClick={() => setActiveTab("remarcacoes")}
                className={`
                  relative rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 flex items-center gap-2
                  ${activeTab === "remarcacoes"
                    ? "bg-warning text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                `}
              >
                <span>🔔 Solicitações de Remarcação</span>
                {pendingCount > 0 && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-danger text-[11px] font-bold text-white">
                    {pendingCount}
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

      </div>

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
