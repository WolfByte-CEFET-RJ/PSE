import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { collection, query, where, getDocs, doc, getDoc, updateDoc } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { getInterviewSlotsByEdition, getTemplates } from "../../../app/services/interviewService";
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

import { navigationItems } from "../../../app/config/navigation";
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

export function ManagerInterviewPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasPermission, activePse } = useAuth();
  const isManager = hasPermission(PERMISSIONS.MANAGE_INTERVIEW);

  const [activeTab, setActiveTab] = useState(location.state?.tab || "sessoes");
  const [slots, setSlots] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);

  // Estado de aprovação dos candidatos na Etapa de Entrevista
  const [interviewApplicants, setInterviewApplicants] = useState([]);
  const [applicantSearch, setApplicantSearch] = useState("");
  const [applicantStatusFilter, setApplicantStatusFilter] = useState("Todos");
  const [applicantTeamFilter, setApplicantTeamFilter] = useState("Todos");

  const [selectedApplicantForDetails, setSelectedApplicantForDetails] = useState(null);

  // Buscar dados reais do Firestore com isolamento de falhas por bloco (didático)
  useEffect(() => {
    const fetchData = async () => {
      if (!activePse) {
        setLoading(false);
        return;
      }

      // 1. Buscar slots de entrevista (isolado)
      try {
        const slotsData = await getInterviewSlotsByEdition(activePse.edition);
        setSlots(slotsData);
      } catch (err) {
        // console.warn('[ManagerInterview] Erro ao carregar slots de entrevista:', err);
      }

      // 2. Buscar templates de perguntas (isolado)
      try {
        const templatesData = await getTemplates();
        setQuestions(templatesData);
      } catch (err) {
        // console.warn('[ManagerInterview] Erro ao carregar templates de perguntas:', err);
      }

      // 3. Buscar candidatos na etapa de entrevista (isolado - prioridade da aprovação)
      try {
        const appsQ = query(
          collection(db, 'applications'),
          where('edition', '==', activePse.edition),
          where('etapaAtual', '==', 'entrevista')
        );
        const appsSnap = await getDocs(appsQ);
        const enriched = await Promise.all(
          appsSnap.docs.map(async (appDoc) => {
            const app = appDoc.data();
            let perfil = {};
            try {
              const userSnap = await getDoc(doc(db, 'users', app.userId));
              if (userSnap.exists()) perfil = userSnap.data();
            } catch (e) { /* ignore */ }

            const nome = perfil.nome ?? 'Sem nome';
            const initials = nome.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

            return {
              id: appDoc.id,
              userId: app.userId,
              name: nome,
              email: perfil.email ?? '---',
              matricula: perfil.matricula ?? '---',
              team: app.equipeDesejada ?? '---',
              initials,
              status: app.status ?? 'pendente',
              managerNote: app.observacaoGestor ?? '',
              evaluations: [],
            };
          })
        );
        setInterviewApplicants(enriched);
      } catch (err) {
        // console.error('[ManagerInterview] Erro ao carregar candidatos da entrevista:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [activePse]);

  // Extrair equipes únicas dos dados reais
  const teamFilterOptions = ["Todos", ...new Set(interviewApplicants.map(a => a.team).filter(Boolean))];

  // DIDÁTICO: Regra do Gate — calcula quantos trainees ainda estão sem decisão nesta etapa
  // Só desbloqueia se houver pelo menos 1 candidato e todos tiverem sido decididos (0 pendentes)
  const pendingApprovalCount = interviewApplicants.filter((a) => a.status === "pendente").length;
  const isGateUnlocked = pendingApprovalCount === 0 && interviewApplicants.length > 0;

  // Estados do CRUD de Perguntas

  const [isAddingQuestion, setIsAddingQuestion] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [questionText, setQuestionText] = useState("");
  const [category, setCategory] = useState("Alinhamento");
  const [responseType, setResponseType] = useState("Escala 1 a 5 + Comentário");

  // DIDÁTICO: Opções de formato de resposta para o formulário de perguntas da entrevista
  const responseTypeOptions = [
    { value: "Escala 1 a 5 + Comentário", label: "Escala 1 a 5 + Comentário" },
    { value: "Texto Livre", label: "Texto Livre" },
    { value: "Sim / Não", label: "Sim / Não" },
  ];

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
  // e grava diretamente no Firestore
  const handleApplicantStatusChange = async (id, newStatus) => {
    try {
      await updateDoc(doc(db, 'applications', id), { status: newStatus });
      if (newStatus === 'reprovado') {
        const applicantUserId = interviewApplicants.find(a => a.id === id)?.userId;
        if (applicantUserId) {
          await updateDoc(doc(db, 'users', applicantUserId), { pseStatus: 'reprovado' });
        }
      }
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
    } catch (err) {
      // console.error('[ManagerInterview] Erro ao salvar status:', err);
      showToast("❌ Erro ao salvar decisão no banco de dados.");
    }
  };

  // DIDÁTICO: Atualiza a observação interna exclusiva do Gestor/Admin no Firestore
  const handleManagerNoteChange = async (id, noteText) => {
    setInterviewApplicants((prev) =>
      prev.map((a) => (a.id === id ? { ...a, managerNote: noteText } : a))
    );
    try {
      await updateDoc(doc(db, 'applications', id), { observacaoGestor: noteText });
    } catch (err) {
      // console.warn('[ManagerInterview] Erro ao salvar observação:', err);
    }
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

  // DIDÁTICO: Guarda de carregamento — evita renderizar o JSX antes dos dados do Firebase estarem prontos
  if (loading) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-text-secondary animate-pulse">Carregando entrevistas...</p>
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
            <DashboardHeader title={isManager ? "Gestão de Entrevistas" : "Agenda de Entrevistas"} initials="RF" />
          </div>
        </div>

        {/* Banner de Métrica com Botão de Adicionar Integrado */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">PSE 20{activePse?.edition} • Etapa 3</span>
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
                    {interviewApplicants.length === 0
                      ? "Nenhum trainee está na etapa de Entrevistas no momento."
                      : isGateUnlocked
                        ? "✨ Todos os candidatos entrevistados possuem uma decisão registrada!"
                        : `Aguardando decisão para ${pendingApprovalCount} trainee(s) nesta etapa`}
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {interviewApplicants.length === 0
                      ? "Conclua e avance os candidatos da Etapa de Dinâmica através do Painel Admin para que apareçam aqui."
                      : isGateUnlocked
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
                      navigate('/admin');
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
