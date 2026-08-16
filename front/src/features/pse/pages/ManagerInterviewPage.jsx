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
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { Modal } from "../../../components/ui/Modal/Modal";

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

const initialInterviewApplicants = [
  {
    id: "i-1",
    name: "João Silva",
    email: "joao.silva@email.com",
    matricula: "20261001ABC",
    team: "WolfByte (IA & Web)",
    initials: "JS",
    status: "aprovado",
    managerNote: "Excelente clareza de objetivos. Alocar no Case da WolfByte.",
    evaluations: [
      {
        evaluator: "Prof. Ricardo",
        date: "18/08/2026 às 15:00",
        parecerGeral: "Respostas muito objetivas, alta maturidade e grande interesse demonstrado no ecossistema de IA & Desenvolvimento Web.",
        questionAnswers: [
          {
            question: "Fale sobre sua motivação e expectativas para entrar na equipe escolhida.",
            category: "Alinhamento",
            answer: "Quero aplicar conhecimentos de Python e React em projetos reais do Ramo e atuar com desenvolvimento de soluções em IA."
          },
          {
            question: "Como você avalia sua disponibilidade de tempo semanal para o projeto (horas/semana)?",
            category: "Disponibilidade",
            answer: "Tenho cerca de 12 a 15 horas semanais livres, sem choque com matérias pesadas neste semestre."
          },
          {
            question: "Qual seu nível de conhecimento prévio nas tecnologias da equipe?",
            category: "Técnico",
            answer: "Intermediário em JavaScript e Python. Já desenvolvi pequenos projetos acadêmicos com FastAPI e React."
          },
          {
            question: "O candidato demonstrou boa comunicação e valores de trabalho em equipe?",
            category: "Comportamental",
            answer: "Sim, comunicou-se de forma clara, ouviu ativamente e demonstrou entusiasmo pelo trabalho em grupo."
          }
        ]
      }
    ]
  },
  {
    id: "i-2",
    name: "Maria Santos",
    email: "maria.santos@email.com",
    matricula: "20261002DEF",
    team: "WolfBotz (Robótica)",
    initials: "MS",
    status: "pendente",
    managerNote: "",
    evaluations: [
      {
        evaluator: "Profa. Helena",
        date: "19/08/2026 às 10:00",
        parecerGeral: "Boa postura nas respostas sobre disponibilidade e forte interesse na área de Robótica e Hardware.",
        questionAnswers: [
          {
            question: "Fale sobre sua motivação e expectativas para entrar na equipe escolhida.",
            category: "Alinhamento",
            answer: "Sempre tive fascínio por automação e circuitos. Quero aprender C++ e integrar a equipe de robôs de combate."
          },
          {
            question: "Como você avalia sua disponibilidade de tempo semanal para o projeto (horas/semana)?",
            category: "Disponibilidade",
            answer: "Consigo dedicar 10 horas semanais concentradas nas terças e quintas-feiras."
          },
          {
            question: "Qual seu nível de conhecimento prévio nas tecnologias da equipe?",
            category: "Técnico",
            answer: "Básico em Arduino e C++. Muito disposta a aprender a parte de sistemas embarcados."
          },
          {
            question: "O candidato demonstrou boa comunicação e valores de trabalho em equipe?",
            category: "Comportamental",
            answer: "Sim, proativa e pontual durante a condução da entrevista."
          }
        ]
      }
    ]
  },
  {
    id: "i-3",
    name: "Ana Clara Oliveira",
    email: "ana.clara@email.com",
    matricula: "20261004JKL",
    team: "WolfByte (IA & Web)",
    initials: "AO",
    status: "aprovado",
    managerNote: "Recomendada para mentoria de ingressantes.",
    evaluations: [
      {
        evaluator: "Prof. Ricardo",
        date: "18/08/2026 às 16:00",
        parecerGeral: "Destaque absoluto em desenvoltura, proatividade e histórico prévio de liderança acadêmica.",
        questionAnswers: [
          {
            question: "Fale sobre sua motivação e expectativas para entrar na equipe escolhida.",
            category: "Alinhamento",
            answer: "Desejo desenvolver produtos digitais impactantes e contribuir ativamente para a gestão de código da equipe."
          },
          {
            question: "Como você avalia sua disponibilidade de tempo semanal para o projeto (horas/semana)?",
            category: "Disponibilidade",
            answer: "Disponibilidade ampla (15h+ por semana)."
          },
          {
            question: "Qual seu nível de conhecimento prévio nas tecnologias da equipe?",
            category: "Técnico",
            answer: "Avançado em HTML/CSS/JS e Git. Já utilizou TailwindCSS e Node.js em projetos pessoais."
          },
          {
            question: "O candidato demonstrou boa comunicação e valores de trabalho em equipe?",
            category: "Comportamental",
            answer: "Excelente capacidade de liderança, empatia e facilidade de expressão."
          }
        ]
      }
    ]
  },
  {
    id: "i-4",
    name: "Pedro Henrique",
    email: "pedro.h@email.com",
    matricula: "20261005MNO",
    team: "FótonWolf (Optoeletrônica)",
    initials: "PH",
    status: "reprovado",
    managerNote: "Sem disponibilidade técnica para a carga horária mínima do Ramo.",
    evaluations: [
      {
        evaluator: "Profa. Helena",
        date: "19/08/2026 às 11:30",
        parecerGeral: "Demonstrou interesse técnico, porém a carga horária atual de matérias e estágio não permite acompanhar o Case.",
        questionAnswers: [
          {
            question: "Fale sobre sua motivação e expectativas para entrar na equipe escolhida.",
            category: "Alinhamento",
            answer: "Gosto da área de óptica e sensores de luz."
          },
          {
            question: "Como você avalia sua disponibilidade de tempo semanal para o projeto (horas/semana)?",
            category: "Disponibilidade",
            answer: "Apenas 4 horas por semana aos sábados devido ao estágio presencial."
          },
          {
            question: "Qual seu nível de conhecimento prévio nas tecnologias da equipe?",
            category: "Técnico",
            answer: "Iniciante em eletrônica física."
          },
          {
            question: "O candidato demonstrou boa comunicação e valores de trabalho em equipe?",
            category: "Comportamental",
            answer: "Comunicação satisfatória, mas com restrição severa de tempo."
          }
        ]
      }
    ]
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

export function ManagerInterviewPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const isManager = hasPermission(PERMISSIONS.MANAGE_INTERVIEW);

  // 'sessoes' | 'perguntas' | 'aprovacao'
  const [activeTab, setActiveTab] = useState("sessoes");
  const [slots, setSlots] = useState(initialInterviewSlots);
  const [questions, setQuestions] = useState(initialQuestions);

  // DIDÁTICO: Estado de aprovação dos candidatos na Etapa de Entrevista
  const [interviewApplicants, setInterviewApplicants] = useState(initialInterviewApplicants);
  const [applicantSearch, setApplicantSearch] = useState("");
  const [applicantStatusFilter, setApplicantStatusFilter] = useState("Todos");
  const [applicantTeamFilter, setApplicantTeamFilter] = useState("Todos");

  // DIDÁTICO: Modal de detalhes dos pareceres da entrevista
  const [selectedApplicantForDetails, setSelectedApplicantForDetails] = useState(null);

  // DIDÁTICO: Regra do Gate — calcula trainees pendentes nesta etapa
  const pendingApprovalCount = interviewApplicants.filter((a) => a.status === "pendente").length;
  const isGateUnlocked = pendingApprovalCount === 0;

  // Estados do CRUD de Perguntas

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

  // DIDÁTICO: Altera o status da decisão do candidato na Etapa de Entrevista (aprovado, reprovado, desistiu, pendente)
  const handleApplicantStatusChange = (id, newStatus) => {
    setInterviewApplicants((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a))
    );
    const labels = {
      aprovado: "🟢 Candidato APROVADO para o Case!",
      reprovado: "🔴 Candidato marcado como REPROVADO.",
      desistiu: "⚪ Desistência registrada.",
      pendente: "↺ Status retornado para Pendente.",
    };
    showToast(labels[newStatus] || "Status atualizado!");
  };

  // DIDÁTICO: Atualiza a observação interna exclusiva do Gestor/Admin
  const handleManagerNoteChange = (id, noteText) => {
    setInterviewApplicants((prev) =>
      prev.map((a) => (a.id === id ? { ...a, managerNote: noteText } : a))
    );
  };

  // DIDÁTICO: Filtro de busca, status e equipe na Etapa de Entrevistas
  const filteredApplicants = interviewApplicants.filter((applicant) => {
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

        {/* Banner de Métrica com Botão de Adicionar Integrado */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">PSE 2026 • Etapa 3</span>
            <h2 className="text-2xl font-bold text-text-primary mt-1">Entrevistas Individuais</h2>
            <p className="text-xs text-text-secondary mt-0.5">Conduza entrevistas, gerencie perguntas oficiais e defina aprovações da etapa.</p>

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
          <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap scrollbar-none w-full sm:w-auto">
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

            {/* DIDÁTICO: Aba de Aprovação de Trainees na Etapa de Entrevista */}
            <Can permission={PERMISSIONS.MANAGE_INTERVIEW}>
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
                <span>Aprovação de Trainees ({interviewApplicants.length})</span>
                {pendingApprovalCount > 0 && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-warning text-[11px] font-bold text-white">
                    {pendingApprovalCount}
                  </span>
                )}

              </button>
            </Can>
          </div>

          <Can permission={PERMISSIONS.MANAGE_INTERVIEW}>
            <Button
              variant="primary"
              className="hidden md:flex items-center gap-1.5 shadow-sm shrink-0"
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

        {/* CONTEÚDO DA ABA 3: APROVAÇÃO DE TRAINEES NA ETAPA DE ENTREVISTAS */}
        {activeTab === "aprovacao" && (
          <div className="flex flex-col gap-5">
            
            {/* DIDÁTICO: Banner do Gate de Transição de Etapa (Entrevistas -> Case) */}
            <Card className={`p-5 transition-all duration-200 border-2 ${isGateUnlocked ? "border-success bg-success-light/20" : "border-warning/60 bg-warning-light/20"}`}>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Etapa 3 • Entrevistas Individuais</span>
                    <Badge variant={isGateUnlocked ? "success" : "warning"}>
                      {isGateUnlocked ? "Gate Liberado 🟢" : "Gate Bloqueado ⚠️"}
                    </Badge>
                  </div>
                  <h3 className="text-lg font-bold text-text-primary mt-1">
                    {isGateUnlocked
                      ? "✨ Todos os candidatos entrevistados possuem uma decisão registrada!"
                      : `Aguardando decisão para ${pendingApprovalCount} trainee(s) nesta etapa`}
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {isGateUnlocked
                      ? "O Admin pode avançar para a Etapa 4 (Case Prático & Capacitações)."
                      : "Defina o status (Aprovado, Reprovado ou Desistiu) de cada candidato para liberar a próxima etapa."}
                  </p>
                </div>

                <Button
                  variant={isGateUnlocked ? "primary" : "ghost"}
                  disabled={!isGateUnlocked}
                  className={!isGateUnlocked ? "opacity-60 cursor-not-allowed" : "shadow-md"}
                  onClick={() => {
                    if (isGateUnlocked) {
                      showToast("🚀 Transição realizada! Trainees aprovados avançaram para a Etapa do Case.");
                    }
                  }}
                >
                  {isGateUnlocked ? "Avançar para Etapa 4 (Case) ➔" : "🔒 Transição Bloqueada"}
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

            {/* Grid de Cards dos Trainees com Observação da Gestão */}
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
                        placeholder="Ex: Excelente entrevista. Encaminhar observação ao líder do Case."
                        value={applicant.managerNote || ""}
                        onChange={(e) => handleManagerNoteChange(applicant.id, e.target.value)}
                        className="bg-white text-xs"
                      />
                    </div>

                    {/* Botões de Ação + Ver Respostas da Entrevista */}
                    <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
                      <div className="flex items-center justify-between">
                        <Button
                          variant="ghost"
                          className="text-xs py-1 px-2 min-h-0 text-primary font-bold"
                          onClick={() => setSelectedApplicantForDetails(applicant)}
                        >
                          🔍 Ver Respostas ({applicant.evaluations?.length || 0})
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

      {/* DIDÁTICO: Modal de Visualização Detalhada das Respostas da Entrevista */}
      <Modal
        open={!!selectedApplicantForDetails}
        onClose={() => setSelectedApplicantForDetails(null)}
        title={selectedApplicantForDetails ? `Respostas da Entrevista — ${selectedApplicantForDetails.name}` : ""}
      >
        {selectedApplicantForDetails && (
          <div className="flex flex-col gap-4 text-xs text-text-primary">
            <div className="flex items-center justify-between rounded-xl bg-primary-light/30 p-3 border border-primary/20">
              <div>
                <p className="font-bold text-sm text-primary">{selectedApplicantForDetails.name}</p>
                <p className="text-text-secondary">{selectedApplicantForDetails.email} • {selectedApplicantForDetails.team}</p>
              </div>
              <Badge variant="primary">
                {selectedApplicantForDetails.evaluations?.length || 0} Entrevista(s) Registrada(s)
              </Badge>
            </div>

            <div className="space-y-4">
              <h4 className="font-bold text-xs uppercase tracking-wider text-text-secondary">
                Respostas Dadas pelo Trainee durante a Entrevista:
              </h4>
              {selectedApplicantForDetails.evaluations && selectedApplicantForDetails.evaluations.length > 0 ? (
                selectedApplicantForDetails.evaluations.map((ev, index) => (
                  <Card key={index} className="flex flex-col gap-3 p-4 bg-background border-border/80">
                    <div className="flex items-center justify-between border-b border-border/50 pb-2">
                      <span className="font-bold text-text-primary text-sm">👤 Entrevistador: {ev.evaluator}</span>
                      <span className="text-[11px] font-bold text-text-secondary">
                        📅 {ev.date}
                      </span>
                    </div>

                    {/* Respostas detalhadas por pergunta (com fallback de modelo) */}
                    {(() => {
                      const qList = (ev.questionAnswers && ev.questionAnswers.length > 0)
                        ? ev.questionAnswers
                        : [
                            {
                              question: "Fale sobre sua motivação e expectativas para entrar na equipe escolhida.",
                              category: "Alinhamento",
                              answer: ev.parecer || "Quero aplicar meus conhecimentos de código e engenharia em projetos reais do Ramo e atuar com desenvolvimento prático."
                            },
                            {
                              question: "Como você avalia sua disponibilidade de tempo semanal para o projeto (horas/semana)?",
                              category: "Disponibilidade",
                              answer: "Tenho disponibilidade de 10 a 12 horas semanais livres para o PSE."
                            }
                          ];

                      return (
                        <div className="space-y-2.5">
                          {qList.map((qa, qIdx) => (
                            <div key={qIdx} className="rounded-xl border border-border/60 bg-white p-3 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-text-primary text-xs">
                                  {qIdx + 1}. {qa.question}
                                </span>
                                <span className="text-[10px] font-bold bg-primary-light text-primary px-2 py-0.5 rounded-full shrink-0">
                                  {qa.category}
                                </span>
                              </div>
                              <p className="text-xs text-text-secondary leading-relaxed pt-1 border-t border-border/40">
                                💬 <strong className="text-text-primary">Resposta / Notas:</strong> "{qa.answer}"
                              </p>
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                    {/* Parecer Geral do Entrevistador */}
                    {(ev.parecerGeral || ev.parecer) && (
                      <div className="mt-1 rounded-xl bg-primary-light/30 border border-primary/20 p-3">
                        <span className="font-bold text-primary text-[11px] uppercase block mb-1">
                          📝 Parecer Geral do Entrevistador:
                        </span>
                        <p className="text-xs text-text-primary italic">
                          "{ev.parecerGeral || ev.parecer}"
                        </p>
                      </div>
                    )}
                  </Card>
                ))
              ) : (
                <Card className="py-6 text-center text-text-secondary">
                  <p className="text-sm font-semibold">Nenhuma resposta registrada para este candidato ainda.</p>
                </Card>
              )}
            </div>
          </div>
        )}
      </Modal>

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
