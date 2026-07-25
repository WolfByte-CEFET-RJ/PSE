import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";
import { Select } from "../../../components/ui/Select/Select";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { navigationItems } from "../../platform/home/mocks/home.data";
import { CreateInterviewModal } from "../components/CreateInterviewModal";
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
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
    >
      <line x1="12" y1="5" x2="12" y2="19" strokeLinecap="round" />
      <line x1="5" y1="12" x2="19" y2="12" strokeLinecap="round" />
    </svg>
  );
}

const initialInterviewSlots = [
  {
    id: "int-1",
    candidateName: "João Silva",
    team: "WolfByte (IA & Web)",
    date: "Quinta-feira, 18/08",
    time: "15:00 - 15:30",
    location: "Sala 03 (Bloco A)",
    interviewer: "Prof. Ricardo",
    status: "agendada",
  },
  {
    id: "int-2",
    candidateName: "Maria Santos",
    team: "WolfBotz (Robótica)",
    date: "Sexta-feira, 19/08",
    time: "10:00 - 10:30",
    location: "Link Google Meet (Online)",
    interviewer: "Profa. Helena",
    status: "agendada",
  },
];

const initialQuestions = [
  {
    id: "q1",
    text: "Fale sobre sua motivação e expectativas para entrar na equipe escolhida.",
    category: "Alinhamento",
    responseType: "Texto Livre",
  },
  {
    id: "q2",
    text: "Como você avalia sua disponibilidade de tempo semanal para o projeto (horas/semana)?",
    category: "Disponibilidade",
    responseType: "Texto Livre",
  },
  {
    id: "q3",
    text: "Qual seu nível de conhecimento prévio nas tecnologias da equipe?",
    category: "Técnico",
    responseType: "Nota (0-10)",
  },
  {
    id: "q4",
    text: "O candidato demonstrou boa comunicação e valores de trabalho em equipe?",
    category: "Comportamental",
    responseType: "Sim/Não",
  },
];

const responseTypeOptions = [
  { label: "Texto Livre (Parágrafo)", value: "Texto Livre" },
  { label: "Nota Numérica (0 a 10)", value: "Nota (0-10)" },
  { label: "Escolha Binária (Sim/Não)", value: "Sim/Não" },
];

export function ManagerInterviewPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const isManager = hasPermission(PERMISSIONS.MANAGE_INTERVIEW);

  // 'sessoes' | 'perguntas' | 'remarcacoes'
  const [activeTab, setActiveTab] = useState("sessoes");
  const [slots, setSlots] = useState(initialInterviewSlots);
  const [questions, setQuestions] = useState(initialQuestions);
  const [isInterviewModalOpen, setIsInterviewModalOpen] = useState(false);

  // Estados do CRUD de Perguntas
  const [isAddingQuestion, setIsAddingQuestion] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [questionText, setQuestionText] = useState("");
  const [category, setCategory] = useState("Alinhamento");
  const [responseType, setResponseType] = useState("Texto Livre");

  const [toast, setToast] = useState("");

  const handleCreateInterview = (newSlot) => {
    setSlots((prev) => [newSlot, ...prev]);
    showToast(`✨ Entrevista para "${newSlot.candidateName}" cadastrada com sucesso!`);
  };

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  // ADICIONAR NOVA PERGUNTA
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
      showToast("✏️ Pergunta atualizada com sucesso!");
    } else {
      const newQ = {
        id: `q-${Date.now()}`,
        text: questionText,
        category,
        responseType,
      };
      setQuestions((prev) => [...prev, newQ]);
      showToast("✨ Nova pergunta adicionada ao formulário de entrevista!");
    }

    // Reset formulário
    setQuestionText("");
    setEditingQuestionId(null);
    setIsAddingQuestion(false);
  };

  // INICIAR EDIÇÃO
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
    showToast("🗑️ Pergunta removida do formulário.");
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
            <h2 className="text-2xl font-bold text-text-primary mt-1">Entrevistas Individuais</h2>
            <p className="text-xs text-text-secondary mt-0.5">Conduza entrevistas e gerencie o banco de perguntas oficiais do formulário.</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-primary/20 text-center min-w-[100px]">
              <span className="text-xs font-bold uppercase text-text-secondary">Entrevistas</span>
              <p className="text-2xl font-headline font-bold text-primary">{slots.length}</p>
            </div>
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-primary/20 text-center min-w-[100px]">
              <span className="text-xs font-bold uppercase text-primary">Perguntas</span>
              <p className="text-2xl font-headline font-bold text-primary">{questions.length}</p>
            </div>
          </div>
        </Card>

        {/* Feedback Temporário (Toast) */}
        {toast ? (
          <div className="rounded-xl border border-primary bg-primary-light p-4 text-sm font-bold text-primary animate-fade-in">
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
              🎙️ Sessões de Entrevista ({slots.length})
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
                <span>⚙️ CRUD de Perguntas ({questions.length})</span>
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
                  <p className="text-xs text-text-secondary">📅 {slot.date} às {slot.time} • 📍 {slot.location}</p>
                  <p className="text-xs text-text-secondary">Entrevistador Responsável: <strong className="text-text-primary">{slot.interviewer}</strong></p>
                </div>

                <Button
                  variant="primary"
                  className="shadow-sm"
                  onClick={() => navigate(`/admin/entrevistas/${slot.id}/conduzir`)}
                >
                  🎙️ Conduzir Entrevista ao Vivo ➔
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
                    {editingQuestionId ? "✏️ Editar Pergunta" : "✨ Nova Pergunta para o Formulário"}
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
                      ✏️ Editar
                    </Button>
                    <Button variant="ghost" className="text-xs py-1 px-2.5 min-h-0 text-danger hover:bg-danger-light" onClick={() => handleDeleteQuestion(q.id)}>
                      🗑️ Excluir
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
