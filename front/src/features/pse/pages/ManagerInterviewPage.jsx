import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { collection, query, where, getDocs, doc, getDoc, updateDoc } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import {
  getInterviewSlotsByEdition,
  createInterviewSlot,
  deleteInterviewSlot,
  sanitizeLegacySlot,
  getTemplates,
  createTemplateQuestion,
  updateTemplateQuestion,
  deleteTemplateQuestion,
} from "../../../app/services/interviewService";
import { getManagerNotes, saveManagerNote } from "../../../app/services/applicationService";
import { notifyUser } from "../../../app/services/notificationService";
import { formatPseEdition } from "../../../app/services/pseService";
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
import { getPseTeamOptionLabel } from "../../../app/config/pseTeams";
import { useAuth } from "../../../app/auth/AuthContext";
import { Can } from "../../../app/auth/Can";
import { PERMISSIONS } from "../../../app/auth/permissions";
import { ROLES } from "../../../app/auth/roles";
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
  const { user, hasPermission, activePse } = useAuth();
  const isManager = hasPermission(PERMISSIONS.MANAGE_INTERVIEW);
  // canApprove: Gestor, Líder e Admin podem aprovar/reprovar trainees na etapa de Entrevista
  const canApprove = hasPermission(PERMISSIONS.APPROVE_PSE_STAGE);

  const [activeTab, setActiveTab] = useState(location.state?.tab || "sessoes");
  const [slots, setSlots] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [reschedules, setReschedules] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [loading, setLoading] = useState(true);

  // Estado de aprovação dos candidatos na Etapa de Entrevista
  const [interviewApplicants, setInterviewApplicants] = useState([]);
  const [applicantSearch, setApplicantSearch] = useState("");
  const [applicantStatusFilter, setApplicantStatusFilter] = useState("Todos");
  const [applicantTeamFilter, setApplicantTeamFilter] = useState("Todos");

  const [selectedApplicantForDetails, setSelectedApplicantForDetails] = useState(null);
  const [sessionOwnerFilter, setSessionOwnerFilter] = useState("todas"); // 'todas' | 'minhas'

  // Buscar dados reais do Firestore com isolamento de falhas por bloco (didático)
  useEffect(() => {
    const fetchData = async () => {
      if (!activePse) {
        setLoading(false);
        return;
      }

      // 1. Buscar slots de entrevista (isolado)
      let slotsData = [];
      try {
        slotsData = await getInterviewSlotsByEdition(activePse.edition);
        // DIDÁTICO: Se for Gestor, limpa slots antigos que ainda expõem nome/e-mail/link do candidato
        if (isManager) {
          slotsData = await Promise.all(
            slotsData.map(async (slot) => {
              try {
                return await sanitizeLegacySlot(slot);
              } catch (_e) {
                return slot;
              }
            })
          );
        }
        setSlots(slotsData);
      } catch (err) {
        console.warn('[ManagerInterview] Erro ao carregar slots de entrevista:', err);
      }

      // 2. Buscar templates de perguntas (isolado)
      try {
        const templatesData = await getTemplates();
        setQuestions(templatesData);
      } catch (err) {
        // console.warn('[ManagerInterview] Erro ao carregar templates de perguntas:', err);
      }

      // 3. Buscar solicitações de remarcação (isolado)
      try {
        const reschedQ = query(
          collection(db, 'reschedule_requests'),
          where('edition', '==', String(activePse.edition))
        );
        const reschedSnap = await getDocs(reschedQ);
        const allResched = reschedSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        setReschedules(allResched.filter(r => r.stageType === 'interview'));
      } catch (err) {
        console.warn('[ManagerInterview] Erro ao carregar remarcações:', err);
      }

      // 4. Buscar candidatos na etapa de entrevista (isolado - prioridade da aprovação)
      try {
        const appsQ = query(
          collection(db, 'applications'),
          where('edition', '==', activePse.edition)
        );
        const appsSnap = await getDocs(appsQ);

        // Buscar avaliações de entrevista apenas para Gestão/Liderança (evita erro de permissão para membros da banca)
        let allEvals = [];
        if (canApprove) {
          try {
            const evalsSnap = await getDocs(collection(db, 'interview_evaluations'));
            allEvals = evalsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
            setEvaluations(allEvals);
          } catch (e) {
            // ignore
          }
        } else {
          setEvaluations([]);
        }

        const ETAPAS_ORDER = ['inscricao', 'dinamica', 'entrevista', 'case'];
        const stageIdx = ETAPAS_ORDER.indexOf('entrevista'); // 2

        // Mantém quem está na etapa de entrevista OU quem já avançou além dela (histórico preservado)
        const relevantDocs = appsSnap.docs.filter((d) => {
          const data = d.data();
          const appStageIdx = ETAPAS_ORDER.indexOf(data.etapaAtual ?? 'entrevista');
          return appStageIdx >= stageIdx || !!data.historicoEtapas?.entrevista;
        });

        // DIDÁTICO: Mapeamos qual slot de entrevista cada candidato agendou e se ele foi concluído
        const candidateSlotMap = {};
        slotsData.forEach((slot) => {
          if (slot.candidateId) {
            candidateSlotMap[slot.candidateId] = {
              slotId: slot.id,
              date: slot.data || slot.date,
              time: slot.time || `${slot.horaInicio || ''} - ${slot.horaFim || ''}`,
              isConcluded: slot.status === "concluida",
              status: slot.status,
            };
          }
        });

        const enriched = await Promise.all(
          relevantDocs.map(async (appDoc) => {
            const app = appDoc.data();
            let perfil = {};
            try {
              const userSnap = await getDoc(doc(db, 'users', app.userId));
              if (userSnap.exists()) perfil = userSnap.data();
            } catch (e) { /* ignore */ }

            const nome = perfil.nome ?? 'Sem nome';
            const initials = nome.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
            // DIDÁTICO: Anotação interna vem da subcoleção privada apenas para Gestão/Liderança
            const privateNotes = canApprove ? await getManagerNotes(appDoc.id) : {};

            const appStageIdx = ETAPAS_ORDER.indexOf(app.etapaAtual ?? 'entrevista');
            const hasAdvanced = appStageIdx > stageIdx;
            const stageStatus = app.historicoEtapas?.entrevista?.status
              ?? (hasAdvanced ? 'aprovado' : (app.status ?? 'pendente'));

            const candidateEvals = allEvals.filter(
              (ev) => ev.candidateId === appDoc.id || ev.candidateId === app.userId
            );

            // DIDÁTICO: Trava de Segurança da Entrevista
            // Só pode ser avaliado se o slot foi concluído OU se já foram gravadas notas/parecer pela banca
            const slotInfo = candidateSlotMap[app.userId] || candidateSlotMap[appDoc.id] || null;
            const hasEvaluations = candidateEvals.length > 0;
            const canBeEvaluated = Boolean(slotInfo?.isConcluded || hasEvaluations);

            return {
              id: appDoc.id,
              userId: app.userId,
              name: nome,
              email: perfil.email ?? '---',
              matricula: perfil.matricula ?? '---',
              team: app.equipeDesejada ?? '---',
              initials,
              status: stageStatus,
              hasAdvanced,
              etapaAtual: app.etapaAtual ?? 'entrevista',
              managerNote: privateNotes.entrevista ?? app.observacaoGestor ?? '',
              evaluations: candidateEvals,
              // Campos didáticos da trava:
              slotInfo,
              canBeEvaluated,
              // [ETAPA 06 - 6B] Horários livres (PCH) para o Mapa de Calor na criação de entrevistas
              pchSlots: Array.isArray(app.pchSlots) ? app.pchSlots : [],
            };
          })
        );
        setInterviewApplicants(enriched);
      } catch (err) {
        console.error('[ManagerInterview] Erro ao carregar candidatos da entrevista:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [activePse]);

  // Extrair equipes únicas dos dados reais
  const teamFilterOptions = ["Todos", ...new Set(interviewApplicants.map(a => a.team).filter(Boolean))];

  // Verifica se o usuário logado está associado ao slot de entrevista (por ID, nome legado ou avaliação já feita)
  const isSlotAssociatedWithUser = (slot) => {
    if (!user) return false;
    const myId = user.id || user.uid;
    const assignedId = slot.interviewerId || slot.entrevistadorId || slot.evaluatorId;
    if (assignedId && myId) {
      return assignedId === myId;
    }
    const rawInterviewerName = (slot.entrevistador || slot.interviewer || "").trim().toLowerCase();
    const myName = (user.name || user.nome || "").trim().toLowerCase();
    if (rawInterviewerName && myName && rawInterviewerName === myName) {
      return true;
    }
    return Boolean(
      myId &&
      evaluations.some((ev) => ev.slotId === slot.id && (ev.evaluatorId === myId || ev.avaliadoPor === myId))
    );
  };
  const myAssociatedSlotsCount = slots.filter(isSlotAssociatedWithUser).length;
  const visibleSlots = sessionOwnerFilter === "minhas"
    ? slots.filter(isSlotAssociatedWithUser)
    : slots;

  // DIDÁTICO: Regra do Gate — calcula quantos trainees ainda estão sem decisão nesta etapa
  // Só desbloqueia se houver pelo menos 1 candidato e todos tiverem sido decididos (0 pendentes)
  const pendingApprovalCount = interviewApplicants.filter((a) => a.status === "pendente").length;
  const isGateUnlocked = pendingApprovalCount === 0 && interviewApplicants.length > 0;
  const pendingRescheduleCount = reschedules.filter((r) => r.status === "pendente").length;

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

  // CRIAR NOVO HORÁRIO DE ENTREVISTA (PERSISTE NO FIRESTORE)
  const handleCreateInterview = async (newSlot) => {
    try {
      const slotPayload = {
        ...newSlot,
        edition: String(activePse.edition),
        status: newSlot.candidateId ? "agendada" : "disponivel",
      };
      const docRef = await createInterviewSlot(slotPayload, user?.id);
      const createdSlot = {
        id: docRef.id,
        ...slotPayload,
      };

      setSlots((prev) => [createdSlot, ...prev]);
      const dateLabel = newSlot.data || newSlot.date || "novo dia";
      const timeLabel = newSlot.time || `${newSlot.horaInicio} - ${newSlot.horaFim}`;
      showToast(`Horário de entrevista em ${dateLabel} (${timeLabel}) cadastrado com sucesso!`);
    } catch (err) {
      console.error("[ManagerInterview] Erro ao cadastrar entrevista no Firestore:", err);
      showToast("❌ Erro ao salvar entrevista no banco de dados.");
    }
  };

  // ACEITAR REMARCAÇÃO (LIBERA HORÁRIO ANTIGO E OCUPA O NOVO)
  const handleAcceptReschedule = async (req) => {
    try {
      // DIDÁTICO: Verifica em tempo real no Firestore se o horário solicitado já foi ocupado por outro candidato
      if (req.requestedSlotId) {
        const targetSlotSnap = await getDoc(doc(db, 'interview_slots', req.requestedSlotId));
        if (targetSlotSnap.exists()) {
          const targetData = targetSlotSnap.data();
          if (targetData.status === "concluida") {
            alert(
              "Não é possível aprovar: o horário de entrevista solicitado já foi encerrado. Recuse a solicitação para que o candidato escolha outro horário futuro."
            );
            return;
          }
          if (targetData.candidateId && targetData.candidateId !== req.candidateId) {
            alert(
              `Conflito de horário: esta vaga já foi ocupada por "${interviewApplicants.find((a) => a.userId === targetData.candidateId)?.name || targetData.candidateName || 'outro candidato'}", que tem prioridade por ter agendado primeiro. Recuse a solicitação para que ${req.candidateName} escolha outro horário livre.`
            );
            return;
          }
        }
      }

      // 1. Atualizar a solicitação no Firestore
      await updateDoc(doc(db, 'reschedule_requests', req.id), {
        status: "aprovado",
        atualizadoEm: new Date()
      });

      // 2. Liberar o slot anterior no Firestore
      if (req.currentSlotId) {
        try {
          await updateDoc(doc(db, 'interview_slots', req.currentSlotId), {
            candidateId: null,
            candidateName: null,
            candidateEmail: null,
            status: "disponivel"
          });
        } catch (e) {
          console.warn("Erro ao liberar slot antigo:", e);
        }
      }

      // 3. Ocupar o novo slot no Firestore
      if (req.requestedSlotId) {
        await updateDoc(doc(db, 'interview_slots', req.requestedSlotId), {
          candidateId: req.candidateId,
          candidateName: null, // DIDÁTICO: dados pessoais não ficam no slot público
          candidateEmail: null,
          status: "agendada"
        });
      }

      // 4. Atualizar estados locais para resposta instantânea
      setReschedules((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: "aprovado" } : r))
      );
      setSlots((prev) =>
        prev.map((s) => {
          if (s.id === req.currentSlotId) {
            return { ...s, candidateId: null, candidateName: null, candidateEmail: null, status: "disponivel" };
          }
          if (s.id === req.requestedSlotId) {
            return {
              ...s,
              candidateId: req.candidateId,
              candidateName: null, // DIDÁTICO: dados pessoais não ficam no slot público
              candidateEmail: null,
              status: "agendada"
            };
          }
          return s;
        })
      );

      // Notifica o trainee sobre a aprovação da remarcação (não bloqueia se falhar)
      if (req.candidateId) {
        try {
          await notifyUser(req.candidateId, {
            title: "Remarcação de entrevista aprovada",
            description: `Sua solicitação de mudança para ${req.requestedSlot || "o novo horário"} foi aprovada pela gestão.`,
            statusBadgeText: "Aprovada",
            statusBadgeVariant: "success",
            avatarInitials: "EN",
          });
        } catch (_notifErr) {
          // Não bloqueia o fluxo principal se a notificação falhar
        }
      }

      showToast("✅ Solicitação de remarcação APROVADA com sucesso! Novo horário confirmado.");
    } catch (error) {
      console.error("Erro ao aprovar remarcação:", error);
      showToast("❌ Erro ao atualizar o banco de dados.");
    }
  };

  // RECUSAR REMARCAÇÃO
  const handleRejectReschedule = async (req) => {
    try {
      await updateDoc(doc(db, 'reschedule_requests', req.id), {
        status: "recusado",
        atualizadoEm: new Date()
      });

      setReschedules((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: "recusado" } : r))
      );

      // Notifica o trainee sobre a recusa da remarcação (não bloqueia se falhar)
      if (req.candidateId) {
        try {
          await notifyUser(req.candidateId, {
            title: "Remarcação de entrevista recusada",
            description: `Sua solicitação de mudança para ${req.requestedSlot || "o horário solicitado"} não foi aprovada. Seu horário original foi mantido.`,
            statusBadgeText: "Recusada",
            statusBadgeVariant: "error",
            avatarInitials: "EN",
          });
        } catch (_notifErr) {
          // Não bloqueia o fluxo principal se a notificação falhar
        }
      }

      showToast("❌ Solicitação de remarcação recusada.");
    } catch (error) {
      console.error("Erro ao recusar remarcação:", error);
      showToast("❌ Erro ao atualizar o banco de dados.");
    }
  };

  // EXCLUIR HORÁRIO VAGO
  const handleDeleteSlot = async (slotId) => {
    if (!window.confirm("Deseja realmente excluir este horário de entrevista?")) return;
    try {
      await deleteInterviewSlot(slotId);
      setSlots((prev) => prev.filter((s) => s.id !== slotId));
      showToast("Horário de entrevista excluído com sucesso.");
    } catch (err) {
      console.error("Erro ao excluir slot:", err);
      showToast("❌ Erro ao excluir horário.");
    }
  };

  // SALVAR PERGUNTA (CRIAR OU EDITAR NO FIRESTORE)
  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    if (!questionText.trim()) return;

    try {
      if (editingQuestionId) {
        await updateTemplateQuestion(editingQuestionId, {
          text: questionText,
          category,
          responseType,
          edition: activePse?.edition || null,
        });

        setQuestions((prev) =>
          prev.map((q) =>
            q.id === editingQuestionId
              ? { ...q, text: questionText, category, responseType }
              : q
          )
        );
        showToast("Pergunta atualizada no Firestore com sucesso!");
      } else {
        const newQData = {
          text: questionText,
          category,
          responseType,
          edition: activePse?.edition || null,
        };
        const docRef = await createTemplateQuestion(newQData);
        setQuestions((prev) => [...prev, { id: docRef.id, ...newQData }]);
        showToast("Nova pergunta cadastrada no formulário de entrevista!");
      }

      setQuestionText("");
      setEditingQuestionId(null);
      setIsAddingQuestion(false);
    } catch (err) {
      console.error("[ManagerInterview] Erro ao salvar pergunta:", err);
      showToast("❌ Erro ao salvar pergunta no banco de dados.");
    }
  };

  // INICIAR EDIÇÃO DE PERGUNTA
  const handleStartEdit = (q) => {
    setEditingQuestionId(q.id);
    setQuestionText(q.text ?? q.texto ?? "");
    setCategory(q.category ?? q.categoria ?? "Alinhamento");
    setResponseType(q.responseType ?? q.tipoResposta ?? "Escala 1 a 5 + Comentário");
    setIsAddingQuestion(true);
  };

  // EXCLUIR PERGUNTA (NO FIRESTORE)
  const handleDeleteQuestion = async (id) => {
    try {
      await deleteTemplateQuestion(id);
      setQuestions((prev) => prev.filter((q) => q.id !== id));
      showToast("Pergunta removida do banco de dados com sucesso.");
    } catch (err) {
      console.error("[ManagerInterview] Erro ao excluir pergunta:", err);
      showToast("❌ Erro ao excluir pergunta do banco de dados.");
    }
  };

  // DIDÁTICO: Altera o status da decisão do candidato na Etapa de Entrevista (aprovado, reprovado, desistiu, pendente)
  // e grava diretamente no Firestore mantendo o histórico de etapas
  const handleApplicantStatusChange = async (id, newStatus) => {
    try {
      const applicant = interviewApplicants.find(a => a.id === id);
      const updates = {
        status: newStatus,
        'historicoEtapas.entrevista': {
          status: newStatus,
          atualizadoEm: new Date(),
        }
      };
      await updateDoc(doc(db, 'applications', id), updates);

      // DIDÁTICO: A decisão fica salva apenas em applications e só é oficializada em users.pseStatus
      // na virada de fase (PseScheduleCard), evitando "spoiler" antes do fim das entrevistas.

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
      console.error('[ManagerInterview] Erro ao salvar status:', err);
      showToast("❌ Erro ao salvar decisão no banco de dados.");
    }
  };

  // DIDÁTICO: Atualiza a observação interna exclusiva do Gestor/Admin no Firestore
  const handleManagerNoteChange = async (id, noteText) => {
    setInterviewApplicants((prev) =>
      prev.map((a) => (a.id === id ? { ...a, managerNote: noteText } : a))
    );
    try {
      await saveManagerNote(id, 'entrevista', noteText);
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
            <DashboardHeader
              title={
                isManager
                  ? "Gestão de Entrevistas"
                  : canApprove
                    ? "Entrevistas & Aprovações"
                    : "Agenda de Entrevistas"
              }
              initials="RF"
            />
          </div>
        </div>

        {/* Banner de Métrica com Botão de Adicionar Integrado */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">PSE {formatPseEdition(activePse?.edition)} • Etapa 3</span>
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
        <Card className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap scrollbar-none min-w-0 max-w-full">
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

            {/* ABA DE REMARCAÇÕES */}
            <Can permission={PERMISSIONS.MANAGE_INTERVIEW}>
              <button
                type="button"
                onClick={() => setActiveTab("remarcacoes")}
                className={`
                  relative rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 shrink-0 flex items-center gap-2
                  ${activeTab === "remarcacoes"
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                `}
              >
                <span>Remarcações ({reschedules.length})</span>
                {pendingRescheduleCount > 0 && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-warning text-[11px] font-bold text-white">
                    {pendingRescheduleCount}
                  </span>
                )}
              </button>
            </Can>

            {/* DIDÁTICO [ETAPA 04]: Aba de Aprovação de Trainees liberada para Gestor, Líder e Admin (todas as equipes) */}
            <Can permission={PERMISSIONS.APPROVE_PSE_STAGE}>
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
              className="flex items-center gap-1.5 shadow-sm shrink-0"
              onClick={() => setIsInterviewModalOpen(true)}
            >
              <PlusIcon />
              <span>Novo Horário</span>
            </Button>
          </Can>
        </Card>

        {/* ABA 1: SESSÕES DE ENTREVISTA */}
        {activeTab === "sessoes" && (
          <div className="flex flex-col gap-4">
            {slots.length === 0 ? (
              <Card className="p-8 text-center text-text-secondary">
                <span className="text-4xl">📅</span>
                <p className="text-base font-bold text-text-primary mt-2">Nenhum horário de entrevista cadastrado.</p>
                <p className="text-xs text-text-secondary mt-1">
                  Clique no botão "Novo Horário" para disponibilizar datas e horários de entrevista para os trainees.
                </p>
              </Card>
            ) : (
              <>
                {/* Filtro rápido de sessões: Todas vs associadas ao usuário logado */}
                <Card className="flex flex-wrap items-center justify-between gap-2 py-3 px-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-text-secondary">Visualizar:</span>
                    <button
                      type="button"
                      onClick={() => setSessionOwnerFilter("todas")}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                        sessionOwnerFilter === "todas"
                          ? "bg-primary text-white shadow-xs"
                          : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"
                      }`}
                    >
                      Todas ({slots.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSessionOwnerFilter("minhas")}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                        sessionOwnerFilter === "minhas"
                          ? "bg-primary text-white shadow-xs"
                          : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"
                      }`}
                    >
                      Minhas Entrevistas ({myAssociatedSlotsCount})
                    </button>
                  </div>
                </Card>

                {visibleSlots.length === 0 ? (
                  <Card className="p-8 text-center text-text-secondary flex flex-col items-center gap-3">
                    <p className="text-sm font-bold text-text-primary">
                      Você não está associado como entrevistador em nenhuma sessão desta edição.
                    </p>
                    <Button
                      variant="secondary"
                      className="text-xs !py-2 !px-4 !min-h-0"
                      onClick={() => setSessionOwnerFilter("todas")}
                    >
                      Ver todas as sessões ({slots.length})
                    </Button>
                  </Card>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {visibleSlots.map((slot) => {
                      const isCompleted = slot.status === "concluida" || evaluations.some(
                        (e) => e.slotId === slot.id || (slot.candidateId && (e.candidateId === slot.candidateId || e.candidateId === slot.userId))
                      );
                      const isOccupied = Boolean(slot.candidateId);
                      const isMine = isSlotAssociatedWithUser(slot);
                      const slotDate = slot.data || slot.date || "Data a definir";
                      const slotTime = slot.time || (slot.horaInicio ? `${slot.horaInicio} - ${slot.horaFim}` : "Horário a definir");
                      const slotLoc = slot.meetingLink || slot.local || slot.location || "Local a definir";
                      const isSlotLocUrl = /^https?:\/\//i.test(String(slotLoc).trim());
                      // DIDÁTICO: Nome e e-mail vêm do perfil do candidato (via candidateId), e não mais do slot público
                      const bookedApplicant = isOccupied
                        ? interviewApplicants.find((a) => a.userId === slot.candidateId || a.id === slot.candidateId)
                        : null;
                      const bookedName = bookedApplicant?.name || slot.legacyCandidateName || slot.candidateName || "Trainee Agendado";
                      const bookedEmail = (bookedApplicant?.email && bookedApplicant.email !== "---")
                        ? bookedApplicant.email
                        : (slot.legacyCandidateEmail || slot.candidateEmail || null);
                      const slotInterviewer = slot.entrevistador || slot.interviewer || "A definir";

                      return (
                        <Card
                          key={slot.id}
                          className={`flex flex-col justify-between gap-4 p-5 transition-all ${isCompleted
                            ? "border-success/40 bg-success-light/10"
                            : isOccupied
                              ? "border-primary/40 bg-primary-light/10"
                              : "border-border/70"
                            }`}
                        >
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <h3 className="font-bold text-text-primary text-base">
                                {isOccupied ? bookedName : "Horário Disponível (Vago)"}
                              </h3>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isMine && <Badge variant="info">Sua entrevista</Badge>}
                                <Badge variant={isCompleted ? "success" : isOccupied ? "primary" : "info"}>
                                  {isCompleted ? "Concluída ✅" : isOccupied ? "Agendada ⏳" : "Disponível"}
                                </Badge>
                              </div>
                            </div>
                        <p className="text-xs text-text-secondary">
                          <strong className="text-text-primary">{slotDate}</strong> às <strong className="text-text-primary">{slotTime}</strong> • {isSlotLocUrl ? (
                            <a href={slotLoc} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline break-all">
                              Link da videochamada ↗
                            </a>
                          ) : slotLoc}
                        </p>
                        <p className="text-xs text-text-secondary">
                          Entrevistador Responsável: <strong className="text-text-primary">{slotInterviewer}</strong>
                        </p>
                        {isOccupied && bookedEmail && (
                          <p className="text-[11px] text-text-secondary">
                            Contato: <span className="font-medium text-text-primary">{bookedEmail}</span>
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-border/40">
                        {isCompleted ? (
                          <div className="flex items-center gap-2 w-full">
                            <Button
                              variant="secondary"
                              className="flex-1 text-xs font-bold text-success-dark bg-success-light/40 border border-success/30 cursor-default"
                              disabled
                            >
                              Entrevista Concluída ✅
                            </Button>
                            <Button
                              variant="ghost"
                              className="text-xs text-primary font-bold hover:underline shrink-0"
                              onClick={() => {
                                const app = interviewApplicants.find(
                                  (a) => a.userId === slot.candidateId || a.id === slot.candidateId
                                );
                                if (app) setSelectedApplicantForDetails(app);
                                else setActiveTab("aprovacao");
                              }}
                            >
                              Ver Parecer 🔍
                            </Button>
                          </div>
                        ) : isOccupied ? (
                          <Button
                            variant="primary"
                            className="w-full shadow-sm text-xs py-2"
                            onClick={() => navigate(`/admin/entrevistas/${slot.id}/conduzir`)}
                          >
                            Conduzir Entrevista ao Vivo ➔
                          </Button>
                        ) : (
                          <>
                            <div className="flex-1 text-xs text-text-secondary italic">
                              Aguardando seleção por um trainee
                            </div>
                            {isManager && (
                              <Button
                                variant="secondary"
                                className="text-xs text-danger hover:bg-danger-light"
                                onClick={() => handleDeleteSlot(slot.id)}
                              >
                                Excluir Horário
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ABA: SOLICITAÇÕES DE REMARCAÇÃO */}
        {activeTab === "remarcacoes" && (
          <Card className="flex flex-col gap-4 py-5">
            <div>
              <h3 className="text-lg font-bold text-text-primary">Solicitações de Remarcação de Entrevistas</h3>
              <p className="text-xs text-text-secondary">
                Avalie os pedidos de alteração de horário individual enviados pelos trainees nesta etapa.
              </p>
            </div>

            {reschedules.length > 0 ? (
              <div className="flex flex-col gap-3">
                {reschedules.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-2xl border border-border bg-background"
                  >
                    <div className="flex flex-col gap-1.5 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-text-primary">
                          {req.candidateName || req.candidateEmail || "Trainee"}
                        </span>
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
                            ? "Aprovado"
                            : req.status === "recusado"
                              ? "Recusado"
                              : "Pendente"}
                        </Badge>
                      </div>

                      <p className="text-xs text-text-secondary">
                        <span className="font-bold text-danger">Data Atual:</span> {req.currentSlot || "Horário Anterior"} ➔{" "}
                        <span className="font-bold text-success">Nova Data Solicitada:</span> {req.requestedSlot || "Novo Horário"}
                      </p>

                      <p className="text-xs text-text-primary font-medium mt-1 bg-white p-2.5 rounded-xl border border-border/60">
                        <span className="font-bold">Justificativa:</span> {req.justificativa}
                      </p>
                    </div>

                    {req.status === "pendente" && isManager ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="secondary"
                          onClick={() => handleRejectReschedule(req)}
                          className="text-xs px-3"
                        >
                          Recusar
                        </Button>
                        <Button
                          variant="success"
                          onClick={() => handleAcceptReschedule(req)}
                          className="text-xs px-3"
                        >
                          Aceitar Remarcação
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-text-secondary">
                <p className="text-base font-semibold">Nenhuma solicitação de remarcação de entrevista registrada.</p>
              </div>
            )}
          </Card>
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
                  disabled={!isGateUnlocked || user?.role !== ROLES.ADMIN}
                  className={(!isGateUnlocked || user?.role !== ROLES.ADMIN) ? "opacity-60 cursor-not-allowed" : "shadow-md"}
                  onClick={() => {
                    if (isGateUnlocked && user?.role === ROLES.ADMIN) {
                      navigate('/admin');
                    }
                  }}
                >
                  {isGateUnlocked
                    ? (user?.role === ROLES.ADMIN ? "Avançar para Etapa 4 (Case) ➔" : "✅ Gate Liberado (Aguardando Admin)")
                    : "🔒 Transição Bloqueada"}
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
                    {team === "Todos" ? "Todos" : getPseTeamOptionLabel(team)}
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
                      min-w-0 overflow-hidden flex flex-col justify-between gap-4 p-4 sm:p-5 transition-all duration-200
                      ${applicant.status === "aprovado" ? "hover:border-success/50" : ""}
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

                        <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                          <span className="inline-block rounded-lg bg-primary-light/50 px-2.5 py-1 text-xs font-bold text-primary">
                            {getPseTeamOptionLabel(applicant.team)}
                          </span>
                          {applicant.evaluations?.length > 0 && applicant.evaluations[0]?.notaFinal !== null && applicant.evaluations[0]?.notaFinal !== undefined && (
                            <span className="inline-block rounded-lg bg-primary-light text-primary px-2.5 py-0.5 text-xs font-bold border border-primary/20 whitespace-nowrap">
                              ⭐ Nota: {Number(applicant.evaluations[0].notaFinal).toFixed(1)} / 5.0
                            </span>
                          )}
                          {applicant.hasAdvanced && (
                            <span className="inline-block rounded-lg bg-success-light/60 text-success-dark px-2 py-0.5 text-[11px] font-bold">
                              Case ➔
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* DIDÁTICO: Observação Exclusiva da Gestão/Admin */}
                    <div className="rounded-xl border border-border/70 bg-background/80 p-3">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-text-secondary mb-1.5">
                        Observação Interna da Gestão (Visível apenas para Gestores/Admins):
                      </label>
                      <Input
                        placeholder="Ex: Excelente entrevista. Encaminhar observação ao líder do Case."
                        value={applicant.managerNote || ""}
                        onChange={(e) => handleManagerNoteChange(applicant.id, e.target.value)}
                        className="bg-white text-xs !min-h-[42px] !py-2"
                      />
                    </div>

                    {/* Botões de Ação + Ver Respostas da Entrevista */}
                    <div className="flex flex-col gap-2.5 border-t border-border/60 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Button
                          variant="ghost"
                          className="text-xs !py-1.5 !px-2.5 !min-h-0 whitespace-nowrap text-primary font-bold hover:underline"
                          onClick={() => setSelectedApplicantForDetails(applicant)}
                        >
                          🔍 Ver Respostas ({applicant.evaluations?.length || 0})
                        </Button>

                        {/* DIDÁTICO: Aviso discreto se a entrevista ainda não foi realizada */}
                        {!applicant.canBeEvaluated && !applicant.hasAdvanced && (
                          <span className="text-[11px] font-semibold text-text-muted bg-surface-muted px-2.5 py-1 rounded-lg border border-border/60 whitespace-nowrap">
                            {applicant.slotInfo ? "Aguardando realização da entrevista" : "Sem entrevista agendada"}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-border/40">
                          {/* Botão Aprovar: liberado apenas após a entrevista ter sido realizada/concluída */}
                          {applicant.status !== "aprovado" && (
                            <Button
                              variant="ghost"
                              disabled={!applicant.canBeEvaluated}
                              className={`text-xs !py-1.5 !px-3 !min-h-0 whitespace-nowrap font-bold ${applicant.canBeEvaluated
                                ? "text-success hover:bg-success-light"
                                : "opacity-40 cursor-not-allowed text-text-muted"
                                }`}
                              onClick={() => handleApplicantStatusChange(applicant.id, "aprovado")}
                              title={!applicant.canBeEvaluated ? "Aguarde a realização da entrevista para aprovar." : ""}
                            >
                              Aprovar
                            </Button>
                          )}

                          {/* Botão Reprovar: liberado após a entrevista ter sido realizada */}
                          {applicant.status !== "reprovado" && (
                            <Button
                              variant="ghost"
                              disabled={!applicant.canBeEvaluated}
                              className={`text-xs !py-1.5 !px-3 !min-h-0 whitespace-nowrap font-bold ${applicant.canBeEvaluated
                                ? "text-error hover:bg-danger-light"
                                : "opacity-40 cursor-not-allowed text-text-muted"
                                }`}
                              onClick={() => handleApplicantStatusChange(applicant.id, "reprovado")}
                              title={!applicant.canBeEvaluated ? "Aguarde a realização da entrevista para reprovar." : ""}
                            >
                              Reprovar
                            </Button>
                          )}

                          {/* Botão Desistiu: sempre liberado */}
                          {applicant.status !== "desistiu" && (
                            <Button
                              variant="ghost"
                              className="text-xs !py-1.5 !px-3 !min-h-0 whitespace-nowrap text-text-secondary font-bold hover:bg-surface-muted"
                              onClick={() => handleApplicantStatusChange(applicant.id, "desistiu")}
                            >
                              Desistiu
                            </Button>
                          )}

                          {/* Botão Desfazer */}
                          {applicant.status !== "pendente" && (
                            <Button
                              variant="ghost"
                              className="text-xs !py-1.5 !px-3 !min-h-0 whitespace-nowrap text-text-muted font-bold hover:bg-surface-muted"
                              onClick={() => handleApplicantStatusChange(applicant.id, "pendente")}
                            >
                              Desfazer
                            </Button>
                          )}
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
                      <div className="flex items-center gap-2">
                        {ev.notaFinal !== null && ev.notaFinal !== undefined && (
                          <span className="text-[11px] font-bold text-primary bg-primary-light px-2.5 py-0.5 rounded-full border border-primary/20">
                            ⭐ Média: {Number(ev.notaFinal).toFixed(1)} / 5.0
                          </span>
                        )}
                        <span className="text-[11px] font-bold text-text-secondary">
                          📅 {ev.date}
                        </span>
                      </div>
                    </div>

                    {/* Respostas detalhadas por pergunta */}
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
                        <div className="space-y-3">
                          {qList.map((qa, qIdx) => {
                            const qId = qa.questionId;
                            const savedResp = qId ? ev.respostas?.[qId] : null;

                            const directRating = qa.rating !== undefined && qa.rating !== null
                              ? qa.rating
                              : (savedResp && typeof savedResp === "object" ? savedResp.rating ?? null : null);

                            const directChoice = qa.choice !== undefined && qa.choice !== null
                              ? qa.choice
                              : (savedResp && typeof savedResp === "object" ? savedResp.choice ?? null : null);

                            const directText = (qa.answer !== undefined && qa.answer !== null && qa.answer !== "")
                              ? qa.answer
                              : (savedResp && typeof savedResp === "object" ? savedResp.text ?? "" : (typeof savedResp === "string" ? savedResp : ""));

                            const respType = qa.responseType || (directRating !== null ? "Escala 1 a 5 + Comentário" : (directChoice !== null ? "Sim / Não" : "Texto Livre"));

                            return (
                              <div key={qIdx} className="rounded-2xl border border-border/70 bg-white p-3.5 space-y-2 shadow-xs">
                                {/* Cabeçalho da Pergunta com Categoria e Tipo */}
                                <div className="flex items-start justify-between gap-2">
                                  <span className="font-bold text-text-primary text-xs flex-1 leading-snug">
                                    {qIdx + 1}. {qa.question}
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className="text-[10px] font-bold bg-primary-light text-primary px-2 py-0.5 rounded-full">
                                      {qa.category || "Geral"}
                                    </span>
                                    <span className="text-[10px] font-semibold bg-surface-muted text-text-secondary px-2 py-0.5 rounded-full border border-border/50">
                                      {respType}
                                    </span>
                                  </div>
                                </div>

                                {/* Bloco específico para Escala 1 a 5 */}
                                {(respType.includes("Escala") || directRating !== null) && (
                                  <div className="space-y-1.5 pt-1.5 border-t border-border/50">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[11px] font-bold text-text-secondary uppercase tracking-wider">
                                        Nota de Avaliação:
                                      </span>
                                      <span className="inline-flex items-center gap-1 font-extrabold text-xs px-2.5 py-0.5 rounded-lg bg-primary-light text-primary border border-primary/20">
                                        ⭐ {directRating !== null ? directRating : "-"} / 5
                                      </span>
                                      {directRating !== null && (
                                        <span className="text-[11px] font-medium text-text-secondary">
                                          {Number(directRating) === 5 ? "(Excelente)" : Number(directRating) === 4 ? "(Muito Bom)" : Number(directRating) === 3 ? "(Regular)" : Number(directRating) === 2 ? "(Abaixo do Esperado)" : "(Insuficiente)"}
                                        </span>
                                      )}
                                    </div>
                                    {directText ? (
                                      <div className="rounded-lg bg-background/80 p-2.5 text-xs text-text-secondary border border-border/40">
                                        💬 <strong className="text-text-primary">Comentário / Justificativa:</strong> "{directText}"
                                      </div>
                                    ) : (
                                      <p className="text-[11px] text-text-muted italic">
                                        Sem anotações complementares registradas.
                                      </p>
                                    )}
                                  </div>
                                )}

                                {/* Bloco específico para Sim / Não */}
                                {(respType.includes("Sim") || directChoice !== null) && (
                                  <div className="space-y-1.5 pt-1.5 border-t border-border/50">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[11px] font-bold text-text-secondary uppercase tracking-wider">
                                        Resposta Objetiva:
                                      </span>
                                      <span
                                        className={`inline-flex items-center gap-1 font-bold text-xs px-2.5 py-0.5 rounded-lg border ${directChoice === "Sim"
                                          ? "bg-success-light text-success-dark border-success/30"
                                          : directChoice === "Não"
                                            ? "bg-danger-light text-danger border-danger/30"
                                            : "bg-surface-muted text-text-secondary border-border"
                                          }`}
                                      >
                                        {directChoice === "Sim" ? "✅ Sim" : directChoice === "Não" ? "❌ Não" : (directChoice || "Não especificado")}
                                      </span>
                                    </div>
                                    {directText ? (
                                      <div className="rounded-lg bg-background/80 p-2.5 text-xs text-text-secondary border border-border/40">
                                        📝 <strong className="text-text-primary">Observações Adicionais:</strong> "{directText}"
                                      </div>
                                    ) : (
                                      <p className="text-[11px] text-text-muted italic">
                                        Sem anotações complementares registradas.
                                      </p>
                                    )}
                                  </div>
                                )}

                                {/* Bloco específico para Texto Livre */}
                                {!respType.includes("Escala") && !respType.includes("Sim") && directRating === null && directChoice === null && (
                                  <div className="pt-1.5 border-t border-border/50">
                                    <div className="rounded-lg bg-background/80 p-2.5 text-xs text-text-secondary border border-border/40">
                                      💬 <strong className="text-text-primary">Resposta / Anotações do Avaliador:</strong> "{directText || "Sem resposta registrada."}"
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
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

      {/* Modal de Criação de Entrevista */}
      <CreateInterviewModal
        isOpen={isInterviewModalOpen}
        onClose={() => setIsInterviewModalOpen(false)}
        onCreate={handleCreateInterview}
        candidates={interviewApplicants.filter(
          (a) =>
            a.etapaAtual === 'entrevista' &&
            !['reprovado', 'desistiu'].includes(a.status)
        )}
        pseEdition={activePse?.edition ? String(activePse.edition) : ''}
      />

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
