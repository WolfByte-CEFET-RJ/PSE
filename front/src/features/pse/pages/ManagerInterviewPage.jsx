import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Input } from "../../../components/ui/Input/Input";
import { Select } from "../../../components/ui/Select/Select";
import { navigationItems } from "../../platform/home/mocks/home.data";
import { useAuth } from "../../../app/auth/AuthContext";
import { Can } from "../../../app/auth/Can";
import { PERMISSIONS } from "../../../app/auth/permissions";
import { CreateInterviewModal } from "../components/CreateInterviewModal";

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

const initialSlots = [
  {
    id: "slot-1",
    candidateName: "João Silva",
    team: "WolfByte (Programação)",
    date: "Quinta-feira, 12/08",
    time: "14:00 - 14:30",
    location: "Sala 01 (Presencial)",
    interviewer: "Prof. Ricardo",
    status: "agendado",
  },
  {
    id: "slot-2",
    candidateName: "Maria Santos",
    team: "WolfBotz (Robótica)",
    date: "Sexta-feira, 19/08",
    time: "10:00 - 10:30",
    location: "Link Google Meet (Online)",
    interviewer: "Profa. Helena",
    status: "agendado",
  },
];

const initialQuestions = [
  {
    id: "q1",
    text: "Por que você quer fazer parte do Ramo Estudantil IEEE?",
    category: "Alinhamento",
    responseType: "Escala 1 a 5 + Comentário",
  },
  {
    id: "q2",
    text: "Como você organiza seu tempo entre a faculdade e projetos extracurriculares?",
    category: "Comportamental",
    responseType: "Texto Livre",
  },
  {
    id: "q3",
    text: "Descreva uma experiência em que você teve que resolver um problema em equipe.",
    category: "Trabalho em Equipe",
    responseType: "Escala 1 a 5 + Comentário",
  },
];

const responseTypeOptions = [
  { value: "Escala 1 a 5 + Comentário", label: "Escala 1 a 5 + Comentário" },
  { value: "Texto Livre", label: "Texto Livre" },
  { value: "Nota de 0 a 10", label: "Nota de 0 a 10" },
  { value: "Sim / Não", label: "Sim / Não" },
];

export function ManagerInterviewPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const isManager = hasPermission(PERMISSIONS.MANAGE_INTERVIEW);

  // Aba ativa: 'sessoes' | 'perguntas'
  const [activeTab, setActiveTab] = useState("sessoes");

  // Estado das Sessões de Entrevistas
  const [slots, setSlots] = useState(initialSlots);

  // Estado do Banco de Perguntas (CRUD)
  const [questions, setQuestions] = useState(initialQuestions);

  // Estado para Criar/Editar Pergunta
  const [isAddingQuestion, setIsAddingQuestion] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [questionText, setQuestionText] = useState("");
  const [category, setCategory] = useState("Alinhamento");
  const [responseType, setResponseType] = useState("Escala 1 a 5 + Comentário");

  // Modal de Criação de Nova Entrevista
  const [isInterviewModalOpen, setIsInterviewModalOpen] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  // CRIAR NOVA ENTREVISTA
  const handleCreateInterview = (newSlot) => {
    const createdSlot = {
      id: `slot-${Date.now()}`,
      candidateName: newSlot.candidateName,
      team: newSlot.team,
      date: newSlot.date,
      time: `${newSlot.startTime} - ${newSlot.endTime}`,
      location: `${newSlot.location} (${newSlot.mode})`,
      interviewer: newSlot.interviewer,
      status: "agendado",
    };

    setSlots((prev) => [createdSlot, ...prev]);
    showToast(`Entrevista para "${newSlot.candidateName}" cadastrada com sucesso!`);
  };

  // SALVAR PERGUNTA (CRIAR OU EDITAR)
  const handleSaveQuestion = (e) => {
    e.preventDefault();
    if (!questionText.trim()) return;

    if (editingQuestionId) {
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === editingQuestionId
            ? { ...q, text: questionText, category, responseType }
            : q
        )
      );
      showToast("Pergunta atualizada com sucesso!");
    } else {
      const newQ = {
        id: `q-${Date.now()}`,
        text: questionText,
        category,
        responseType,
      };
      setQuestions((prev) => [...prev, newQ]);
      showToast("Nova pergunta adicionada ao formulário de entrevista!");
    }

    setQuestionText("");
    setEditingQuestionId(null);
    setIsAddingQuestion(false);
  };

  // INICIAR EDIÇÃO DE PERGUNTA
  const handleStartEdit = (q) => {
    setEditingQuestionId(q.id);
    setQuestionText(q.text);
    setCategory(q.category);
    setResponseType(q.responseType);
    setIsAddingQuestion(true);
  };

  // EXCLUIR PERGUNTA
  const handleDeleteQuestion = (id) => {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
    showToast("Pergunta removida do formulário.");
  };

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
            <DashboardHeader title={isManager ? "Gestão de Entrevistas" : "Agenda de Entrevistas"} initials="RF" />
          </div>
        </div>

        {/* Banner de Métrica Limpo */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">PSE 2026 • Etapa 3</span>
            <h2 className="text-xl font-bold text-text-primary mt-1">
              {isManager ? "Painel de Controle do Gestor" : "Espaço dos Avaliadores"}
            </h2>
            <p className="text-xs text-text-secondary mt-1 max-w-xl">
              Gerencie agendamentos de entrevistas individuais, personalize o formulário de perguntas e conduza avaliações ao vivo.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white p-3 border border-border/60 text-center shadow-xs">
              <span className="block text-2xl font-extrabold text-primary">{slots.length}</span>
              <span className="text-[10px] font-bold uppercase text-text-secondary">Sessões Agendadas</span>
            </div>
            <div className="rounded-2xl bg-white p-3 border border-border/60 text-center shadow-xs">
              <span className="block text-2xl font-extrabold text-primary">{questions.length}</span>
              <span className="text-[10px] font-bold uppercase text-text-secondary">Perguntas Ativas</span>
            </div>
          </div>
        </Card>

        {/* Feedback Temporário (Toast) */}
        {toast ? (
          <div className="rounded-xl border border-primary/30 bg-primary-light/40 p-3 text-xs font-bold text-primary animate-fade-in">
            {toast}
          </div>
        ) : null}

        {/* Abas do Gestor/Avaliador */}
        <Card className="flex items-center justify-between py-3">
          <div className="flex items-center gap-2 overflow-x-auto">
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
              Sessões de Entrevista ({slots.length})
            </button>

            <Can permission={PERMISSIONS.MANAGE_INTERVIEW}>
              <button
                type="button"
                onClick={() => setActiveTab("perguntas")}
                className={`
                  rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 shrink-0 flex items-center gap-1.5
                  ${activeTab === "perguntas"
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                `}
              >
                <span>CRUD de Perguntas ({questions.length})</span>
              </button>
            </Can>
          </div>

          <Can permission={PERMISSIONS.MANAGE_INTERVIEW}>
            <Button
              variant="primary"
              className="hidden sm:flex items-center gap-1.5 shadow-sm"
              onClick={() => setIsInterviewModalOpen(true)}
            >
              <PlusIcon />
              <span>Nova Entrevista</span>
            </Button>
          </Can>
        </Card>

        {/* ABA 1: SESSÕES DE ENTREVISTA */}
        {activeTab === "sessoes" && (
          <div className="grid gap-4 md:grid-cols-2">
            {slots.map((slot) => (
              <Card key={slot.id} className="flex flex-col justify-between gap-4 p-5">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-text-primary text-base">{slot.candidateName}</h3>
                    <Badge variant="primary">{slot.team}</Badge>
                  </div>
                  <p className="text-xs text-text-secondary">{slot.date} às {slot.time} • {slot.location}</p>
                  <p className="text-xs text-text-secondary">Entrevistador Responsável: <strong className="text-text-primary">{slot.interviewer}</strong></p>
                </div>

                <Button
                  variant="primary"
                  className="shadow-sm"
                  onClick={() => navigate(`/admin/entrevistas/${slot.id}/conduzir`)}
                >
                  Conduzir Entrevista ao Vivo ➔
                </Button>
              </Card>
            ))}
          </div>
        )}

        {/* ABA 2: CRUD DE PERGUNTAS DO FORMULÁRIO */}
        {activeTab === "perguntas" && (
          <div className="flex flex-col gap-5">
            
            {/* Header da Seção CRUD + Botão de Nova Pergunta */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-text-primary">Banco de Perguntas da Entrevista</h3>
                <p className="text-xs text-text-secondary">Estas perguntas serão preenchidas pelos avaliadores durante a entrevista ao vivo.</p>
              </div>

              {!isAddingQuestion ? (
                <Button
                  variant="primary"
                  className="flex items-center gap-1.5"
                  onClick={() => {
                    setEditingQuestionId(null);
                    setQuestionText("");
                    setIsAddingQuestion(true);
                  }}
                >
                  <PlusIcon />
                  <span>Adicionar Pergunta</span>
                </Button>
              ) : null}
            </div>

            {/* Formulário de Adicionar / Editar Pergunta */}
            {isAddingQuestion && (
              <Card className="border-primary/40 bg-primary-light/10 p-5 animate-fade-in">
                <form onSubmit={handleSaveQuestion} className="flex flex-col gap-4">
                  <h4 className="font-bold text-primary text-base">
                    {editingQuestionId ? "Editar Pergunta" : "Nova Pergunta para o Formulário"}
                  </h4>

                  <div>
                    <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
                      Texto da Pergunta *
                    </label>
                    <textarea
                      rows={2}
                      value={questionText}
                      onChange={(e) => setQuestionText(e.target.value)}
                      placeholder="Ex: Como você lida com prazos apertados e trabalho sob pressão?"
                      className="w-full rounded-xl border border-border bg-white p-3 text-sm text-text-primary focus:outline-none"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
                        Categoria da Pergunta
                      </label>
                      <Input
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        placeholder="Ex: Alinhamento, Técnico, Comportamental"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
                        Tipo da Resposta Esperada
                      </label>
                      <Select
                        options={responseTypeOptions}
                        value={responseType}
                        onChange={(e) => setResponseType(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 border-t border-border/60 pt-3 mt-1">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setIsAddingQuestion(false)}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" variant="primary">
                      {editingQuestionId ? "Salvar Alterações" : "Cadastrar Pergunta"}
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            {/* Lista das Perguntas Cadastradas */}
            <div className="space-y-3">
              {questions.map((q, index) => (
                <Card key={q.id} className="flex items-center justify-between p-4 hover:border-primary/40 transition-all duration-200">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-light font-bold text-xs text-primary">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="primary">{q.category}</Badge>
                        <Badge variant="info">{q.responseType}</Badge>
                      </div>
                      <p className="text-sm font-bold text-text-primary mt-1.5">{q.text}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    <Button variant="ghost" className="text-xs py-1 px-2.5 min-h-0" onClick={() => handleStartEdit(q)}>
                      Editar
                    </Button>
                    <Button variant="ghost" className="text-xs py-1 px-2.5 min-h-0 text-danger hover:bg-danger-light" onClick={() => handleDeleteQuestion(q.id)}>
                      Excluir
                    </Button>
                  </div>
                </Card>
              ))}
            </div>

          </div>
        )}

      </div>

      {/* Botão Flutuante (FAB) para Criar Entrevista */}
      <Can permission={PERMISSIONS.MANAGE_INTERVIEW}>
        <button
          type="button"
          onClick={() => setIsInterviewModalOpen(true)}
          className="fixed bottom-20 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white shadow-xl hover:scale-105 active:scale-95 transition-all duration-200 sm:hidden"
          aria-label="Criar nova entrevista"
        >
          <PlusIcon />
        </button>
      </Can>

      {/* Modal de Criação de Entrevista */}
      <CreateInterviewModal
        isOpen={isInterviewModalOpen}
        onClose={() => setIsInterviewModalOpen(false)}
        onCreate={handleCreateInterview}
      />

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
