import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { collection, query, where, getDocs, doc, getDoc, updateDoc, serverTimestamp, onSnapshot } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import {
  DEFAULT_INTERVIEW_ROOM,
  MAX_INTERVIEWS_PER_ROOM_SLOT,
  INTERVIEW_HOURS,
  getInterviewSlotsByEdition,
  getSlotPrivateAccess,
  isOnlineInterviewSlot,
  createInterviewSlot,
  updateInterviewSlot,
  deleteInterviewSlot,
  sanitizeLegacySlot,
  getSlotAssignedEvaluatorIds,
  getRoomSlotOverlapCount,
  hasEvaluatorTimeConflict,
  isSaturdayDate,
  getInterviewWeekdaysWindow,
  buildWeekdaysFromStartIso,
  getMondayOfWeekIso,
  getIntentionsByEdition,
  getTimeBlockRoomCapacity,
  saveEvaluatorIntention,
  removeEvaluatorIntention,
  publishIntentionsToSlots,
  getInterviewRooms,
  getTemplates,
  createTemplateQuestion,
  updateTemplateQuestion,
  deleteTemplateQuestion,
} from "../../../app/services/interviewService";
import { createAgendaEvent, deleteAgendaEvent } from "../../../app/services/agendaService";
import { normalizeTeamRoot, formatEquipeDisplayName as formatRootTeamName } from "../../../app/services/cargosService";
import { getManagerNotes, saveManagerNote } from "../../../app/services/applicationService";
import { notifyUser, notifyEligibleEvaluatorsInterviewOpen } from "../../../app/services/notificationService";
import { getUserPch } from "../../../app/services/pchService";
import { isEligibleForEvaluator } from "../../../app/services/systemService";
import { formatPseEdition, updatePseConfig } from "../../../app/services/pseService";
import { filterEvaluatorsBySearch, normalizeSearchText } from "../../../app/utils/evaluatorSearch";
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
  const { user, hasPermission, activePse, reloadPse, activeSemester } = useAuth();
  const isManager = hasPermission(PERMISSIONS.MANAGE_INTERVIEW);
  // canApprove: Gestor, Líder e Admin podem aprovar/reprovar trainees na etapa de Entrevista
  const canApprove = hasPermission(PERMISSIONS.APPROVE_PSE_STAGE);

  const [activeTab, setActiveTab] = useState(
    location.state?.tab ||
      (activePse?.interviewPhase === "configuracao" || activePse?.interviewPhase === "coleta"
        ? "intencoes"
        : "sessoes")
  );
  const [slots, setSlots] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [intentions, setIntentions] = useState([]);
  const [eligibleEvaluators, setEligibleEvaluators] = useState([]);
  const [myPchSlots, setMyPchSlots] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [reschedules, setReschedules] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [loading, setLoading] = useState(true);

  // Estados da Coleta de Intenções dos Avaliadores
  const [intentionWeekIndex, setIntentionWeekIndex] = useState(0);
  const [intentionTeamRoot, setIntentionTeamRoot] = useState("");
  const [intentionActionKey, setIntentionActionKey] = useState(null);
  const [openingForTrainees, setOpeningForTrainees] = useState(false);

  // Estados da Etapa 1: Gestor define os dias úteis (1 ou mais semanas) antes de abrir para avaliadores
  const [isEditingAllowedDays, setIsEditingAllowedDays] = useState(false);
  const [weekStartDraft, setWeekStartDraft] = useState(
    () => activePse?.interviewWeekStart || getMondayOfWeekIso(new Date(), false)
  );
  const [weeksCountDraft, setWeeksCountDraft] = useState(() => {
    const saved = Array.isArray(activePse?.interviewAllowedDays)
      ? activePse.interviewAllowedDays.filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()
      : [];
    if (saved.length === 0) return 1;
    const baseStart = activePse?.interviewWeekStart || saved[0];
    let w = 1;
    while (w < 16) {
      const built = buildWeekdaysFromStartIso(baseStart, w * 5);
      const last = built[built.length - 1]?.dateIso;
      if (!last || last >= saved[saved.length - 1]) break;
      w += 1;
    }
    return w;
  });
  const [selectedDaysDraft, setSelectedDaysDraft] = useState(() =>
    Array.isArray(activePse?.interviewAllowedDays) && activePse.interviewAllowedDays.length > 0
      ? activePse.interviewAllowedDays
      : []
  );
  const [savingAllowedDays, setSavingAllowedDays] = useState(false);

  // Modal de Encaixe Manual de Avaliador (para slots gerados via dia específico)
  const [assignEvaluatorSlot, setAssignEvaluatorSlot] = useState(null);
  const [assignEvaluatorSearch, setAssignEvaluatorSearch] = useState("");
  const [assigningEvaluator, setAssigningEvaluator] = useState(false);

  // Modal de Confirmação de Dia Específico (cria slot agendado automaticamente)
  const [confirmSpecificReq, setConfirmSpecificReq] = useState(null);
  const [specDate, setSpecDate] = useState("");
  const [specStart, setSpecStart] = useState("14:00");
  const [specEnd, setSpecEnd] = useState("15:00");
  const [specMode, setSpecMode] = useState("Presencial");
  const [specLocation, setSpecLocation] = useState(DEFAULT_INTERVIEW_ROOM);
  const [specError, setSpecError] = useState("");
  const [confirmingSpec, setConfirmingSpec] = useState(false);

  // Estado de aprovação dos candidatos na Etapa de Entrevista
  const [interviewApplicants, setInterviewApplicants] = useState([]);
  const [applicantSearch, setApplicantSearch] = useState("");
  const [applicantStatusFilter, setApplicantStatusFilter] = useState("Todos");
  const [applicantTeamFilter, setApplicantTeamFilter] = useState("Todos");

  const [selectedApplicantForDetails, setSelectedApplicantForDetails] = useState(null);
  const [sessionOwnerFilter, setSessionOwnerFilter] = useState("todas"); // 'todas' | 'minhas'

  // Estados da Grade de Entrevistas em Tempo Real (alternador dentro de Sessões)
  const [sessionsViewMode, setSessionsViewMode] = useState("lista"); // 'lista' | 'grade'
  const [gridWeekIndex, setGridWeekIndex] = useState(0);
  const [gridTeamFilter, setGridTeamFilter] = useState("todas"); // 'todas' | 'CS' | 'RAS'
  const [selectedGridBlock, setSelectedGridBlock] = useState(null); // { dateIso, shortLabel, dateBr, hour, horaInicio, horaFim }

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

      // 2. Buscar templates de perguntas, salas cadastradas, intenções e avaliadores aptos (isolado)
      try {
        const evalUsersQ = query(
          collection(db, 'users'),
          where('cargo', 'in', ['gestor', 'avaliador', 'admin', 'lider', 'membro'])
        );
        const targetSemester = activeSemester || String(activePse.edition);
        const [templatesData, roomsData, intentionsData, evalUsersSnap, myPchData] = await Promise.all([
          getTemplates(),
          getInterviewRooms(),
          getIntentionsByEdition(activePse.edition).catch(() => []),
          getDocs(evalUsersQ).catch(() => null),
          user?.id ? getUserPch(user.id, targetSemester).catch(() => null) : Promise.resolve(null),
        ]);
        setQuestions(templatesData);
        setRooms(roomsData);
        setIntentions(intentionsData);
        setMyPchSlots(Array.isArray(myPchData?.slots) ? myPchData.slots : []);

        if (evalUsersSnap) {
          const loadedEvals = evalUsersSnap.docs
            .filter((d) => {
              const data = d.data();
              if (data.status === 'inativo') return false;
              return isEligibleForEvaluator(data.semestreIngresso, activeSemester, data.cargo);
            })
            .map((d) => {
              const data = d.data();
              const nome = data.nome || data.name || 'Avaliador';
              const teamRoots = Array.from(
                new Set(
                  [
                    ...(Array.isArray(data.equipes) ? data.equipes.map((t) => normalizeTeamRoot(t)) : []),
                    ...(Array.isArray(data.cargosAtivos) ? data.cargosAtivos.map((c) => normalizeTeamRoot(c?.equipe)) : []),
                  ].filter(Boolean)
                )
              );
              const rawTeam = (data.equipes ?? [])[0];
              return {
                id: d.id,
                name: nome,
                initials: nome.split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'AV',
                cargo: data.cargo,
                teamRoots,
                team: rawTeam ? formatRootTeamName(rawTeam) : 'Ramo IEEE',
              };
            })
            .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
          setEligibleEvaluators(loadedEvals);
        }
      } catch (err) {
        // console.warn('[ManagerInterview] Erro ao carregar templates/salas/intenções:', err);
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
  }, [activePse, activeSemester, user?.id]);

  // DIDÁTICO: Listener em tempo real (onSnapshot) nos slots de entrevista da edição.
  // Assim, sempre que um trainee confirmar um horário em /entrevista, a Grade e a Lista
  // do Gestor atualizam na hora sem precisar dar F5 (preservando links online já carregados).
  useEffect(() => {
    if (!activePse?.edition) return undefined;

    const rawEdition = activePse.edition;
    const editionNum = Number(rawEdition);
    const searchValues = Array.from(
      new Set([rawEdition, String(rawEdition), !Number.isNaN(editionNum) ? editionNum : null].filter(Boolean))
    );
    const requestedLinkIds = new Set();
    const sanitizedLegacyIds = new Set();

    const slotsQuery = query(
      collection(db, "interview_slots"),
      where("edition", "in", searchValues)
    );

    const unsubscribe = onSnapshot(
      slotsQuery,
      (snap) => {
        const incoming = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

        setSlots((prev) => {
          const prevMap = new Map(prev.map((s) => [s.id, s]));
          return incoming.map((slot) => {
            const old = prevMap.get(slot.id);
            return {
              ...slot,
              meetingLink: old?.meetingLink || slot.meetingLink || null,
              legacyCandidateName: old?.legacyCandidateName || null,
              legacyCandidateEmail: old?.legacyCandidateEmail || null,
            };
          });
        });

        // Busca link privado em /private/access apenas 1x por slot online novo
        incoming.forEach((slot) => {
          const isOnline =
            slot.hasPrivateLink || isOnlineInterviewSlot(slot.location || slot.local, slot.mode);
          if (isOnline && !requestedLinkIds.has(slot.id)) {
            requestedLinkIds.add(slot.id);
            getSlotPrivateAccess(slot.id)
              .then((meetingLink) => {
                if (!meetingLink) return;
                setSlots((prev) =>
                  prev.map((s) => (s.id === slot.id ? { ...s, meetingLink } : s))
                );
              })
              .catch(() => null);
          }

          if (
            isManager &&
            !sanitizedLegacyIds.has(slot.id) &&
            (slot.candidateName || slot.candidateEmail || slot.candidateMatricula)
          ) {
            sanitizedLegacyIds.add(slot.id);
            sanitizeLegacySlot(slot)
              .then((cleanSlot) => {
                setSlots((prev) =>
                  prev.map((s) => (s.id === slot.id ? { ...s, ...cleanSlot } : s))
                );
              })
              .catch(() => null);
          }
        });
      },
      (err) => {
        console.warn("[ManagerInterview] Erro no listener em tempo real de slots:", err);
      }
    );

    return () => unsubscribe();
  }, [activePse?.edition, isManager]);

  // DIDÁTICO: Listener leve nas intenções da edição para refletir em tempo real
  // quando avaliadores marcam ou desmarcam horários na aba Intenções.
  useEffect(() => {
    if (!activePse?.edition) return undefined;

    const intentionsQuery = query(
      collection(db, "interview_intentions"),
      where("edition", "==", String(activePse.edition))
    );

    const unsubscribe = onSnapshot(
      intentionsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => {
            if (a.dateIso !== b.dateIso) {
              return String(a.dateIso || "").localeCompare(String(b.dateIso || ""));
            }
            return String(a.horaInicio || "").localeCompare(String(b.horaInicio || ""));
          });
        setIntentions(list);
      },
      () => {
        // Ignora erro silenciosamente caso o perfil ainda não tenha permissão de leitura
      }
    );

    return () => unsubscribe();
  }, [activePse?.edition]);

  // DIDÁTICO: Mantém slotInfo e canBeEvaluated de cada candidato em sincronia em tempo real
  // quando o listener de slots recebe um novo agendamento ou conclusão (0 leituras extras).
  useEffect(() => {
    if (interviewApplicants.length === 0) return;

    const candidateSlotMap = {};
    slots.forEach((slot) => {
      if (slot.candidateId) {
        candidateSlotMap[slot.candidateId] = {
          slotId: slot.id,
          date: slot.data || slot.date,
          time: slot.time || `${slot.horaInicio || ""} - ${slot.horaFim || ""}`,
          isConcluded: slot.status === "concluida",
          status: slot.status,
        };
      }
    });

    setInterviewApplicants((prev) => {
      let changed = false;
      const next = prev.map((app) => {
        const nextSlotInfo = candidateSlotMap[app.userId] || candidateSlotMap[app.id] || null;
        const hasEvaluations = (app.evaluations?.length || 0) > 0;
        const nextCanBeEvaluated = Boolean(nextSlotInfo?.isConcluded || hasEvaluations);

        const prevInfo = app.slotInfo;
        const isSameInfo =
          prevInfo?.slotId === nextSlotInfo?.slotId &&
          prevInfo?.date === nextSlotInfo?.date &&
          prevInfo?.time === nextSlotInfo?.time &&
          prevInfo?.status === nextSlotInfo?.status &&
          prevInfo?.isConcluded === nextSlotInfo?.isConcluded;

        if (isSameInfo && app.canBeEvaluated === nextCanBeEvaluated) {
          return app;
        }
        changed = true;
        return {
          ...app,
          slotInfo: nextSlotInfo,
          canBeEvaluated: nextCanBeEvaluated,
        };
      });
      return changed ? next : prev;
    });
  }, [slots, evaluations]); // eslint-disable-line react-hooks/exhaustive-deps

  // Extrair equipes únicas dos dados reais
  const teamFilterOptions = ["Todos", ...new Set(interviewApplicants.map(a => a.team).filter(Boolean))];

  // Equipes raiz que o usuário logado integra (para garantir Byte avalia Byte, Botz avalia Botz)
  const myTeamRoots = Array.from(
    new Set(
      [
        ...(Array.isArray(user?.teams) ? user.teams.map((t) => normalizeTeamRoot(t)) : []),
        ...(Array.isArray(user?.cargosAtivos) ? user.cargosAtivos.map((c) => normalizeTeamRoot(c?.equipe)) : []),
      ].filter(Boolean)
    )
  );
  const isAdminRole = user?.role === ROLES.ADMIN;

  const getSlotTeamRoot = (slot) => {
    const raw = slot?.equipe || slot?.team || "";
    if (!raw || String(raw).toLowerCase() === "geral") return "";
    return normalizeTeamRoot(raw);
  };

  const canEvaluateSlotByTeam = (slot) => {
    if (isAdminRole) return true;
    const slotRoot = getSlotTeamRoot(slot);
    if (!slotRoot) return true; // slots legados "Geral"
    return myTeamRoots.includes(slotRoot);
  };

  // Verifica se o usuário logado está associado ao slot de entrevista (principal, 2º avaliador, backup ou avaliação feita)
  const isSlotAssociatedWithUser = (slot) => {
    if (!user) return false;
    const myId = user.id || user.uid;
    if (myId && getSlotAssignedEvaluatorIds(slot).includes(myId)) {
      return true;
    }
    if (myId && Array.isArray(slot.backupEvaluatorIds) && slot.backupEvaluatorIds.includes(myId)) {
      return true;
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

  // Fase atual da entrevista:
  // 'configuracao' (gestor escolhe dias) -> 'coleta' (avaliadores declaram intenção) -> 'aberta' (trainees agendam)
  const interviewPhase =
    activePse?.interviewPhase ||
    (slots.length > 0
      ? "aberta"
      : intentions.length > 0
        ? "coleta"
        : "configuracao");
  const roomOptions = rooms.length > 0
    ? Array.from(new Set(rooms.map((r) => r.name).filter(Boolean)))
    : [DEFAULT_INTERVIEW_ROOM];

  // Dias candidatos das semanas em edição pelo gestor (5 dias úteis Seg–Sex por semana adicionada)
  const safeWeeksCountDraft = Math.max(1, weeksCountDraft);
  const candidateWeekDays = buildWeekdaysFromStartIso(weekStartDraft, safeWeeksCountDraft * 5);
  const candidateWeekRows = Array.from({ length: safeWeeksCountDraft }, (_, idx) =>
    candidateWeekDays.slice(idx * 5, idx * 5 + 5)
  );

  // Pré-seleciona os dias úteis da 1ª semana inicial enquanto o gestor ainda não configurou
  useEffect(() => {
    if (interviewPhase !== "configuracao") return;
    if (selectedDaysDraft.length > 0) return;
    const defaults = buildWeekdaysFromStartIso(weekStartDraft, safeWeeksCountDraft * 5).map(
      (d) => d.dateIso
    );
    if (defaults.length > 0) {
      setSelectedDaysDraft(defaults);
    }
  }, [interviewPhase, weekStartDraft, safeWeeksCountDraft, selectedDaysDraft.length]);

  // Janela de dias úteis (Seg–Sex) para declaração de intenções dos avaliadores
  // DIDÁTICO: Respeita todos os dias liberados pelo gestor (paginando 5 por página nas grades).
  const weekdaysWindow = getInterviewWeekdaysWindow(activePse, 5);
  const totalWeeks = Math.max(1, Math.ceil(weekdaysWindow.length / 5));
  const safeWeekIndex = Math.min(intentionWeekIndex, totalWeeks - 1);
  const visibleWeekDays = weekdaysWindow.slice(safeWeekIndex * 5, safeWeekIndex * 5 + 5);

  // Equipe usada pelo avaliador ao declarar intenção
  const effectiveIntentionTeamRoot =
    intentionTeamRoot ||
    (myTeamRoots.length > 0 ? myTeamRoots[0] : "CS");

  // Quantas intenções ainda não foram convertidas em interview_slot
  const existingSlotIdsSet = new Set(slots.map((s) => s.id));
  const unpublishedIntentions = intentions.filter(
    (int) => !(int.slotId && existingSlotIdsSet.has(int.slotId))
  );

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

  // Helper reutilizável para publicar um slot na agenda oficial da equipe (/agenda_events)
  const publishSlotAgendaEvent = async (slotId, slotPayload) => {
    const dateLabel = slotPayload.data || slotPayload.date || "";
    const dateKey =
      slotPayload.dateIso ||
      (dateLabel.includes("/") ? dateLabel.split("/").reverse().join("-") : null);
    if (!dateKey) return null;

    const teamRoot = getSlotTeamRoot(slotPayload);
    const teamDisplay = teamRoot ? formatRootTeamName(teamRoot) : "Geral";
    const isOnline = slotPayload.mode === "Online (Remoto)";

    const agendaEvt = await createAgendaEvent({
      title: `Entrevista Individual — ${teamDisplay}`,
      type: "Entrevista PSE",
      category: "pse",
      dateKey,
      date: `Dia ${dateLabel} às ${slotPayload.horaInicio || "—"}`,
      startTime: slotPayload.horaInicio || null,
      endTime: slotPayload.horaFim || null,
      modality: slotPayload.mode || "Presencial",
      room: isOnline ? "Online (Link privado)" : (slotPayload.location || null),
      team: teamRoot || null,
      teamLabel: teamDisplay,
      edition: String(activePse.edition),
      sourceSlotId: slotId,
      interviewerId: slotPayload.interviewerId || null,
      interviewerName: slotPayload.interviewer || null,
      createdBy: user?.id || null,
    });
    return agendaEvt?.id || null;
  };

  // CRIAR NOVO HORÁRIO DE ENTREVISTA (PERSISTE NO FIRESTORE + PUBLICA NA AGENDA OFICIAL DA EQUIPE)
  const handleCreateInterview = async (newSlot) => {
    try {
      const slotPayload = {
        ...newSlot,
        edition: String(activePse.edition),
        status: newSlot.candidateId ? "agendada" : "disponivel",
      };
      const docRef = await createInterviewSlot(slotPayload, user?.id);

      // Publica automaticamente na agenda oficial da equipe (/agenda_events)
      let agendaEventId = null;
      const dateLabel = newSlot.data || newSlot.date || "";
      const dateKey =
        newSlot.dateIso ||
        (dateLabel.includes("/") ? dateLabel.split("/").reverse().join("-") : null);
      const teamRoot = getSlotTeamRoot(newSlot);
      const teamDisplay = teamRoot ? formatRootTeamName(teamRoot) : "Geral";
      const isOnline = newSlot.mode === "Online (Remoto)";

      if (dateKey) {
        try {
          const agendaEvt = await createAgendaEvent({
            title: `Entrevista Individual — ${teamDisplay}`,
            type: "Entrevista PSE",
            category: "pse",
            dateKey,
            date: `Dia ${dateLabel} às ${newSlot.horaInicio || "—"}`,
            startTime: newSlot.horaInicio || null,
            endTime: newSlot.horaFim || null,
            modality: newSlot.mode || "Presencial",
            room: isOnline ? "Online (Link privado)" : (newSlot.location || null),
            team: teamRoot || null,
            teamLabel: teamDisplay,
            edition: String(activePse.edition),
            sourceSlotId: docRef.id,
            interviewerId: newSlot.interviewerId || null,
            interviewerName: newSlot.interviewer || null,
            createdBy: user?.id || null,
          });
          agendaEventId = agendaEvt?.id || null;
          if (agendaEventId) {
            await updateInterviewSlot(docRef.id, { agendaEventId }).catch(() => null);
          }
        } catch (_agendaErr) {
          console.warn("[ManagerInterview] Não foi possível publicar na agenda oficial:", _agendaErr);
        }
      }

      const createdSlot = {
        id: docRef.id,
        ...slotPayload,
        agendaEventId,
      };

      setSlots((prev) => [createdSlot, ...prev]);
      const timeLabel = newSlot.time || `${newSlot.horaInicio} - ${newSlot.horaFim}`;
      showToast(
        agendaEventId
          ? `Horário de ${teamDisplay} em ${dateLabel || "novo dia"} (${timeLabel}) criado e adicionado à agenda oficial!`
          : `Horário de ${teamDisplay} em ${dateLabel || "novo dia"} (${timeLabel}) cadastrado com sucesso!`
      );
    } catch (err) {
      console.error("[ManagerInterview] Erro ao cadastrar entrevista no Firestore:", err);
      showToast("❌ Erro ao salvar entrevista no banco de dados.");
    }
  };

  // DECLARAR / REMOVER INTENÇÃO DO AVALIADOR (SEM LIMITE POR AVALIADOR; TRAVA EM 3 POR SALA/HORÁRIO)
  const handleToggleIntention = async (dayItem, hour) => {
    if (!user?.id || !activePse) return;
    const horaInicio = `${hour}:00`;
    const horaFim = `${String(Number(hour) + 1).padStart(2, "0")}:00`;
    const key = `${dayItem.dateIso}_${horaInicio}`;
    if (intentionActionKey) return;

    const existing = intentions.find(
      (int) =>
        int.evaluatorId === user.id &&
        int.dateIso === dayItem.dateIso &&
        int.horaInicio === horaInicio
    );

    setIntentionActionKey(key);
    try {
      if (existing) {
        const res = await removeEvaluatorIntention({
          intention: existing,
          existingSlots: slots,
          canDeleteSlot: isManager,
          onDeleteAgenda: deleteAgendaEvent,
        });
        setIntentions((prev) => prev.filter((i) => i.id !== existing.id));
        if (res.removedSlotId) {
          setSlots((prev) => prev.filter((s) => s.id !== res.removedSlotId));
        }
        showToast(`Intenção removida de ${dayItem.shortLabel} às ${horaInicio}.`);
      } else {
        const created = await saveEvaluatorIntention({
          edition: String(activePse.edition),
          dateIso: dayItem.dateIso,
          horaInicio,
          horaFim,
          evaluatorId: user.id,
          evaluatorName: user.name || user.nome || "Avaliador",
          teamRoot: effectiveIntentionTeamRoot,
          teamLabel: formatRootTeamName(effectiveIntentionTeamRoot),
          rooms,
          existingIntentions: intentions,
          existingSlots: slots,
          allowedDays: activePse?.interviewAllowedDays || [],
        });
        setIntentions((prev) => [...prev, created]);
        showToast(`✅ Intenção registrada para ${dayItem.shortLabel} às ${horaInicio}!`);
      }
    } catch (err) {
      showToast(`⚠️ ${err?.message || "Não foi possível atualizar sua intenção."}`);
    } finally {
      setIntentionActionKey(null);
    }
  };

  // SALVAR DIAS DA SEMANA DA ENTREVISTA (1º MOMENTO -> LIBERA COLETA E NOTIFICA AVALIADORES)
  const handleSelectWeekStart = (nextIso) => {
    if (!nextIso || !/^\d{4}-\d{2}-\d{2}$/.test(nextIso)) {
      setWeekStartDraft(nextIso);
      return;
    }
    setWeekStartDraft(nextIso);
    const nextDays = buildWeekdaysFromStartIso(nextIso, safeWeeksCountDraft * 5).map(
      (d) => d.dateIso
    );
    // DIDÁTICO: Ao trocar a data inicial de referência, marcamos os dias úteis das semanas visíveis
    // para o gestor apenas desmarcar os dias que não quiser liberar.
    setSelectedDaysDraft(nextDays);
  };

  // DIDÁTICO: Adiciona mais uma semana útil (+5 dias Seg–Sex) abaixo da última semana atual,
  // já marcando os novos dias por padrão para agilizar a seleção do gestor.
  const handleAddWeekDraft = () => {
    const nextCount = safeWeeksCountDraft + 1;
    const allBuilt = buildWeekdaysFromStartIso(weekStartDraft, nextCount * 5);
    const addedWeekIsos = allBuilt.slice(safeWeeksCountDraft * 5).map((d) => d.dateIso);
    setWeeksCountDraft(nextCount);
    setSelectedDaysDraft((prev) =>
      Array.from(new Set([...prev, ...addedWeekIsos])).sort((a, b) => a.localeCompare(b))
    );
  };

  // DIDÁTICO: Remove a última semana adicionada (desde que não possua intenções/horários já gravados).
  const handleRemoveLastWeekDraft = () => {
    if (safeWeeksCountDraft <= 1) return;
    const lastWeekRow = candidateWeekRows[candidateWeekRows.length - 1] || [];
    const lastWeekIsos = new Set(lastWeekRow.map((d) => d.dateIso));

    const hasLockedInLastWeek = lastWeekRow.some((d) => {
      const hasInt = intentions.some((i) => i.dateIso === d.dateIso);
      const hasSl = slots.some((s) => {
        const raw = String(s.dateIso || s.data || s.date || "").trim();
        return raw === d.dateIso || raw === d.dateBr;
      });
      return hasInt || hasSl;
    });

    if (hasLockedInLastWeek) {
      showToast(
        "⚠️ Não é possível remover esta última semana, pois já existem intenções ou entrevistas registradas nela."
      );
      return;
    }

    setWeeksCountDraft(safeWeeksCountDraft - 1);
    setSelectedDaysDraft((prev) => prev.filter((iso) => !lastWeekIsos.has(iso)));
  };

  const handleToggleDraftDay = (dateIso) => {
    setSelectedDaysDraft((prev) =>
      prev.includes(dateIso)
        ? prev.filter((d) => d !== dateIso)
        : [...prev, dateIso].sort((a, b) => a.localeCompare(b))
    );
  };

  const handleOpenEditAllowedDays = () => {
    const saved = Array.isArray(activePse?.interviewAllowedDays)
      ? activePse.interviewAllowedDays
          .filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d))
          .sort((a, b) => a.localeCompare(b))
      : [];
    let startIso =
      activePse?.interviewWeekStart ||
      weekdaysWindow[0]?.dateIso ||
      getMondayOfWeekIso(new Date(), false);
    if (saved.length > 0 && saved[0] < startIso) {
      startIso = saved[0];
    }

    let neededWeeks = 1;
    if (saved.length > 0) {
      const maxSavedIso = saved[saved.length - 1];
      while (neededWeeks < 16) {
        const built = buildWeekdaysFromStartIso(startIso, neededWeeks * 5);
        const lastIso = built[built.length - 1]?.dateIso;
        if (!lastIso || lastIso >= maxSavedIso) break;
        neededWeeks += 1;
      }
    }

    setWeekStartDraft(startIso);
    setWeeksCountDraft(neededWeeks);
    setSelectedDaysDraft(
      saved.length > 0
        ? [...saved]
        : buildWeekdaysFromStartIso(startIso, neededWeeks * 5).map((d) => d.dateIso)
    );
    setIsEditingAllowedDays(true);
  };

  const handleSaveAllowedDays = async () => {
    if (!isManager || !activePse || savingAllowedDays) return;

    const validSelected = candidateWeekDays
      .map((d) => d.dateIso)
      .filter((iso) => selectedDaysDraft.includes(iso));

    if (validSelected.length === 0) {
      showToast("⚠️ Selecione pelo menos 1 dia útil da semana para liberar as entrevistas.");
      return;
    }

    // Protege dias que já têm intenções ou horários publicados contra remoção acidental
    const slotDateToIso = (slot) => {
      if (slot?.dateIso && /^\d{4}-\d{2}-\d{2}$/.test(slot.dateIso)) return slot.dateIso;
      const raw = String(slot?.data || slot?.date || "").trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
      const br = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      return br ? `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}` : "";
    };

    const lockedDateSet = new Set([
      ...intentions.map((i) => i.dateIso).filter(Boolean),
      ...slots.map((s) => slotDateToIso(s)).filter(Boolean),
    ]);
    const removedLocked = Array.from(lockedDateSet).filter((iso) => !validSelected.includes(iso));
    if (removedLocked.length > 0) {
      const formattedLocked = removedLocked
        .map((iso) => {
          const [y, m, d] = iso.split("-");
          return `${d}/${m}/${y}`;
        })
        .join(", ");
      showToast(
        `⚠️ Não é possível remover ${formattedLocked}, pois já existe intenção ou horário registrado nessa data.`
      );
      return;
    }

    const wasConfiguring = interviewPhase === "configuracao";
    setSavingAllowedDays(true);
    try {
      const updates = {
        interviewWeekStart: candidateWeekDays[0]?.dateIso || weekStartDraft,
        interviewAllowedDays: validSelected,
        interviewDaysConfiguredAt: serverTimestamp(),
        interviewDaysConfiguredBy: user?.id || null,
      };
      if (wasConfiguring) {
        updates.interviewPhase = "coleta";
      }

      await updatePseConfig(activePse.id, updates);
      await reloadPse();
      setIsEditingAllowedDays(false);
      setIntentionWeekIndex(0);

      if (wasConfiguring) {
        const notified = await notifyEligibleEvaluatorsInterviewOpen(
          activePse.edition,
          activeSemester
        ).catch(() => 0);
        showToast(
          notified > 0
            ? `✅ ${validSelected.length} dia(s) liberado(s)! ${notified} avaliador(es) notificado(s) para declarar intenção.`
            : `✅ ${validSelected.length} dia(s) liberado(s)! Coleta de intenções aberta para os avaliadores.`
        );
      } else {
        showToast(`✅ Dias da semana atualizados (${validSelected.length} dia(s) liberado(s)).`);
      }
    } catch (err) {
      console.error("[ManagerInterview] Erro ao salvar dias da semana:", err);
      showToast("❌ Erro ao salvar os dias da semana. Verifique as permissões no Firestore.");
    } finally {
      setSavingAllowedDays(false);
    }
  };

  // ABRIR AGENDAMENTO PARA TRAINEES (CONVERTE INTENÇÕES EM SLOTS ALOCANDO ATÉ 3/SALA)
  const handleOpenForTrainees = async () => {
    if (!isManager || !activePse || openingForTrainees) return;
    setOpeningForTrainees(true);
    try {
      const { createdSlots, updatedIntentionMap, skipped } = await publishIntentionsToSlots({
        edition: String(activePse.edition),
        intentions,
        existingSlots: slots,
        rooms,
        createdByUid: user?.id || null,
        onPublishAgenda: publishSlotAgendaEvent,
      });

      if (interviewPhase !== "aberta") {
        await updatePseConfig(activePse.id, {
          interviewPhase: "aberta",
          interviewOpenedAt: serverTimestamp(),
          interviewOpenedBy: user?.id || null,
        });
        await reloadPse();
      }

      if (createdSlots.length > 0) {
        setSlots((prev) => [...createdSlots, ...prev]);
        setIntentions((prev) =>
          prev.map((int) =>
            updatedIntentionMap[int.id]
              ? { ...int, slotId: updatedIntentionMap[int.id] }
              : int
          )
        );
      }

      if (skipped.length > 0) {
        showToast(
          `✅ ${createdSlots.length} horário(s) publicado(s) (${skipped.length} ignorado(s) por conflito ou lotação de sala).`
        );
      } else {
        showToast(
          createdSlots.length > 0
            ? `🔓 Agendamento aberto! ${createdSlots.length} horário(s) criado(s) e distribuído(s) nas salas.`
            : "🔓 Agendamento aberto para os trainees!"
        );
      }

      if (interviewPhase !== "aberta" && createdSlots.length > 0) {
        setActiveTab("sessoes");
        setSessionsViewMode("grade");
      }
    } catch (err) {
      console.error("[ManagerInterview] Erro ao abrir agendamento:", err);
      showToast("❌ Erro ao publicar horários para os trainees.");
    } finally {
      setOpeningForTrainees(false);
    }
  };

  // ENCAIXAR AVALIADOR MANUALMENTE EM SLOT SEM AVALIADOR (EX.: GERADO POR DIA ESPECÍFICO)
  const handleAssignEvaluatorToSlot = async (ev) => {
    if (!assignEvaluatorSlot || !ev?.id || assigningEvaluator) return;

    const conflict = hasEvaluatorTimeConflict(
      slots,
      assignEvaluatorSlot.dateIso || assignEvaluatorSlot.data || assignEvaluatorSlot.date,
      assignEvaluatorSlot.horaInicio,
      assignEvaluatorSlot.horaFim,
      ev.id,
      assignEvaluatorSlot.id
    );
    if (conflict) {
      showToast(`⚠️ ${ev.name} já possui outra entrevista neste mesmo dia e horário.`);
      return;
    }

    setAssigningEvaluator(true);
    try {
      await updateInterviewSlot(assignEvaluatorSlot.id, {
        interviewerId: ev.id,
        interviewer: ev.name,
        interviewerIds: [ev.id],
      });
      setSlots((prev) =>
        prev.map((s) =>
          s.id === assignEvaluatorSlot.id
            ? { ...s, interviewerId: ev.id, interviewer: ev.name, interviewerIds: [ev.id] }
            : s
        )
      );
      await notifyUser(ev.id, {
        title: "Você foi escalado para uma entrevista",
        description: `Você foi atribuído à entrevista de ${assignEvaluatorSlot.data || assignEvaluatorSlot.date} às ${assignEvaluatorSlot.time || `${assignEvaluatorSlot.horaInicio} - ${assignEvaluatorSlot.horaFim}`}.`,
        statusBadgeText: "Escalada",
        statusBadgeVariant: "info",
        avatarInitials: "EN",
        targetRoute: `/admin/entrevistas/${assignEvaluatorSlot.id}/conduzir`,
      }).catch(() => null);

      showToast(`✅ ${ev.name} encaixado(a) com sucesso neste horário!`);
      setAssignEvaluatorSlot(null);
      setAssignEvaluatorSearch("");
    } catch (err) {
      console.error("[ManagerInterview] Erro ao encaixar avaliador:", err);
      showToast("❌ Erro ao atribuir avaliador ao horário.");
    } finally {
      setAssigningEvaluator(false);
    }
  };

  // ABRIR MODAL PARA CONFIRMAR DIA ESPECÍFICO (GERA AGENDAMENTO AUTOMÁTICO)
  const handleOpenConfirmSpecific = (req) => {
    setConfirmSpecificReq(req);
    setSpecDate(req.requestedDateIso || "");
    setSpecStart(req.requestedStartTime || "14:00");
    setSpecEnd(req.requestedEndTime || "15:00");
    const preferred = req.preferredMode === "Online (Remoto)" ? "Online (Remoto)" : "Presencial";
    setSpecMode(preferred);
    setSpecLocation(preferred === "Presencial" ? roomOptions[0] || DEFAULT_INTERVIEW_ROOM : "");
    setSpecError("");
  };

  // CONFIRMAR PEDIDO DE DIA ESPECÍFICO -> CRIA SLOT JÁ AGENDADO COM "A DEFINIR"
  const handleConfirmSpecificDay = async (e) => {
    e.preventDefault();
    if (!confirmSpecificReq || confirmingSpec || !activePse) return;

    if (!specDate || !specStart || !specEnd || !specLocation.trim()) {
      setSpecError("Preencha data, horários e sala ou link da videochamada.");
      return;
    }
    if (isSaturdayDate(specDate)) {
      setSpecError("Entrevistas não podem ser marcadas aos sábados (escolha de segunda a sexta).");
      return;
    }
    if (specEnd <= specStart) {
      setSpecError("A hora de término deve ser posterior à hora de início.");
      return;
    }

    if (specMode === "Presencial") {
      const overlap = getRoomSlotOverlapCount(slots, specDate, specStart, specEnd, specLocation);
      if (overlap >= MAX_INTERVIEWS_PER_ROOM_SLOT) {
        setSpecError(
          `A sala "${specLocation}" já atingiu ${MAX_INTERVIEWS_PER_ROOM_SLOT}/${MAX_INTERVIEWS_PER_ROOM_SLOT} entrevistas neste horário. Escolha outra sala, ajuste o horário ou altere para Online.`
        );
        return;
      }
    }

    setConfirmingSpec(true);
    setSpecError("");
    try {
      const [y, m, d] = specDate.split("-");
      const formattedDate = `${d}/${m}/${y}`;
      const applicant = interviewApplicants.find((a) => a.userId === confirmSpecificReq.candidateId);
      const teamRoot = normalizeTeamRoot(confirmSpecificReq.team || applicant?.team) || "CS";
      const teamDisplay = formatRootTeamName(teamRoot);

      const slotPayload = {
        edition: String(activePse.edition),
        candidateId: confirmSpecificReq.candidateId,
        team: teamDisplay,
        equipe: teamRoot,
        data: formattedDate,
        date: formattedDate,
        dateIso: specDate,
        horaInicio: specStart,
        horaFim: specEnd,
        time: `${specStart} - ${specEnd}`,
        location: specLocation.trim(),
        local: specLocation.trim(),
        roomName: specMode === "Presencial" ? specLocation.trim() : null,
        mode: specMode,
        interviewer: "A definir",
        interviewerId: null,
        interviewer2Id: null,
        interviewerIds: [],
        backupEvaluators: [],
        backupEvaluatorIds: [],
        status: "agendada",
        createdFromSpecificRequest: confirmSpecificReq.id,
      };

      const docRef = await createInterviewSlot(slotPayload, user?.id);

      let agendaEventId = null;
      try {
        agendaEventId = await publishSlotAgendaEvent(docRef.id, slotPayload);
        if (agendaEventId) {
          await updateInterviewSlot(docRef.id, { agendaEventId }).catch(() => null);
        }
      } catch (_agendaErr) {
        // ignora erro secundário de agenda
      }

      await updateDoc(doc(db, "reschedule_requests", confirmSpecificReq.id), {
        status: "aprovado",
        generatedSlotId: docRef.id,
        atualizadoEm: new Date(),
      });

      const createdSlot = {
        id: docRef.id,
        ...slotPayload,
        location: specMode === "Online (Remoto)" ? "Sala Virtual (Link liberado ao agendar)" : specLocation.trim(),
        local: specMode === "Online (Remoto)" ? "Sala Virtual (Link liberado ao agendar)" : specLocation.trim(),
        hasPrivateLink: specMode === "Online (Remoto)",
        meetingLink: specMode === "Online (Remoto)" ? specLocation.trim() : null,
        agendaEventId,
      };

      setSlots((prev) => [createdSlot, ...prev]);
      setReschedules((prev) =>
        prev.map((r) =>
          r.id === confirmSpecificReq.id ? { ...r, status: "aprovado", generatedSlotId: docRef.id } : r
        )
      );

      if (confirmSpecificReq.candidateId) {
        await notifyUser(confirmSpecificReq.candidateId, {
          title: "Entrevista agendada para sua data solicitada!",
          description: `A gestão confirmou sua entrevista para ${formattedDate} às ${specStart} - ${specEnd} (${specMode}). Confira os detalhes na aba Entrevista.`,
          statusBadgeText: "Confirmada",
          statusBadgeVariant: "success",
          avatarInitials: "EN",
          targetRoute: "/entrevista",
        }).catch(() => null);
      }

      showToast("✅ Agendamento gerado! Encaixe um avaliador no card da sessão.");
      setConfirmSpecificReq(null);
      setActiveTab("sessoes");
    } catch (err) {
      console.error("[ManagerInterview] Erro ao confirmar dia específico:", err);
      setSpecError("Não foi possível gerar o agendamento. Tente novamente.");
    } finally {
      setConfirmingSpec(false);
    }
  };

  const handleResolveUnavailableRequest = async (req) => {
    try {
      await updateDoc(doc(db, "reschedule_requests", req.id), {
        status: "resolvido",
        atualizadoEm: new Date(),
      });
      setReschedules((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: "resolvido" } : r))
      );
      if (req.candidateId) {
        await notifyUser(req.candidateId, {
          title: "Solicitação de novo horário analisada",
          description:
            "A gestão registrou seu aviso de indisponibilidade e já verificou/abriu horários de entrevista. Confira a aba Entrevista.",
          statusBadgeText: "Atualizado",
          statusBadgeVariant: "info",
          avatarInitials: "EN",
        }).catch(() => null);
      }
      showToast("✅ Solicitação marcada como resolvida e trainee notificado.");
    } catch (_err) {
      showToast("❌ Erro ao atualizar solicitação.");
    }
  };

  // INSCREVER / REMOVER AVALIADOR BACKUP VOLUNTÁRIO NO SLOT
  const handleToggleBackupEvaluator = async (slot) => {
    if (!user?.id) return;
    if (!canEvaluateSlotByTeam(slot)) {
      const teamLabel = formatRootTeamName(getSlotTeamRoot(slot));
      showToast(`⚠️ Apenas membros da equipe ${teamLabel} podem se voluntariar para esta entrevista.`);
      return;
    }

    const currentBackups = Array.isArray(slot.backupEvaluators) ? slot.backupEvaluators : [];
    const currentIds = Array.isArray(slot.backupEvaluatorIds)
      ? slot.backupEvaluatorIds
      : currentBackups.map((b) => b.id).filter(Boolean);
    const isAlreadyBackup = currentIds.includes(user.id);

    const nextBackups = isAlreadyBackup
      ? currentBackups.filter((b) => b.id !== user.id)
      : [
          ...currentBackups,
          {
            id: user.id,
            name: user.name || "Avaliador",
            team: myTeamRoots[0] ? formatRootTeamName(myTeamRoots[0]) : "Ramo IEEE",
          },
        ];
    const nextIds = isAlreadyBackup
      ? currentIds.filter((uid) => uid !== user.id)
      : Array.from(new Set([...currentIds, user.id]));

    try {
      await updateInterviewSlot(slot.id, {
        backupEvaluators: nextBackups,
        backupEvaluatorIds: nextIds,
      });
      setSlots((prev) =>
        prev.map((s) =>
          s.id === slot.id
            ? { ...s, backupEvaluators: nextBackups, backupEvaluatorIds: nextIds }
            : s
        )
      );
      showToast(
        isAlreadyBackup
          ? "Você saiu da lista de avaliadores backup desta entrevista."
          : "🙋 Você se inscreveu como avaliador backup voluntário!"
      );
    } catch (err) {
      console.error("[ManagerInterview] Erro ao atualizar backup:", err);
      showToast("❌ Não foi possível atualizar sua inscrição como backup.");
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

  // EXCLUIR HORÁRIO VAGO (E REMOVE DA AGENDA OFICIAL SE TIVER EVENTO VINCULADO)
  const handleDeleteSlot = async (slotId) => {
    if (!window.confirm("Deseja realmente excluir este horário de entrevista?")) return;
    const slotToDelete = slots.find((s) => s.id === slotId);
    try {
      await deleteInterviewSlot(slotId);
      if (slotToDelete?.agendaEventId) {
        await deleteAgendaEvent(slotToDelete.agendaEventId).catch(() => null);
      }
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

        {/* Card de Cobertura de Horários por Equipe (garante que nenhum trainee fique sem entrevista) */}
        {(() => {
          const activeCandidates = interviewApplicants.filter(
            (a) =>
              a.etapaAtual === "entrevista" &&
              !["reprovado", "desistiu"].includes(a.status)
          );
          const countByTeam = (root) => {
            const needed = activeCandidates.filter((a) => normalizeTeamRoot(a.team) === root).length;
            const teamSlots = slots.filter((s) => getSlotTeamRoot(s) === root).length;
            return { needed, slots: teamSlots, deficit: Math.max(0, needed - teamSlots) };
          };
          const cs = countByTeam("CS");
          const ras = countByTeam("RAS");
          const legacySlots = slots.filter((s) => !getSlotTeamRoot(s)).length;
          const totalNeeded = activeCandidates.length;
          const totalSlots = slots.length;
          const totalDeficit = Math.max(0, totalNeeded - totalSlots);
          const hasAnyTeamDeficit = cs.deficit > 0 || ras.deficit > 0 || totalDeficit > 0;

          return (
            <Card
              className={`py-4 px-5 border ${
                hasAnyTeamDeficit
                  ? "border-warning/60 bg-warning-light/25"
                  : "border-success/40 bg-success-light/15"
              }`}
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
                      Cobertura de Horários por Equipe
                    </span>
                    <Badge variant={hasAnyTeamDeficit ? "warning" : "success"}>
                      {hasAnyTeamDeficit
                        ? `⚠️ Faltam horários (${totalSlots}/${totalNeeded})`
                        : `✅ Todos cobertos (${totalSlots}/${totalNeeded})`}
                    </Badge>
                  </div>
                  {legacySlots > 0 && (
                    <span className="text-[11px] font-semibold text-text-secondary">
                      + {legacySlots} horário(s) geral legados
                    </span>
                  )}
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  {[
                    { label: "💻 WolfByte (CS)", data: cs },
                    { label: "🤖 WolfBotz (RAS)", data: ras },
                    { label: "📊 Total Geral", data: { needed: totalNeeded, slots: totalSlots, deficit: totalDeficit } },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-white px-3.5 py-2.5"
                    >
                      <div>
                        <p className="text-xs font-bold text-text-primary">{item.label}</p>
                        <p className="text-[11px] text-text-secondary">
                          {item.data.slots}/{item.data.needed} horários
                        </p>
                      </div>
                      <Badge variant={item.data.deficit > 0 ? "warning" : "success"}>
                        {item.data.deficit > 0 ? `Faltam ${item.data.deficit}` : "OK ✓"}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          );
        })()}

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
              onClick={() => setActiveTab("intencoes")}
              className={`
                rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 shrink-0 flex items-center gap-1.5
                ${activeTab === "intencoes"
                  ? "bg-primary text-white shadow-sm"
                  : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
              `}
            >
              <span>🗓️ Intenções ({intentions.length})</span>
            </button>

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
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                className="flex items-center gap-1.5 shrink-0 text-xs !min-h-[38px] !py-1.5 !px-3"
                onClick={() => navigate("/admin/salas")}
              >
                🏢 Gerenciar Salas
              </Button>
              <Button
                variant="primary"
                className="flex items-center gap-1.5 shadow-sm shrink-0"
                onClick={() => setIsInterviewModalOpen(true)}
              >
                <PlusIcon />
                <span>Novo Horário</span>
              </Button>
            </div>
          </Can>
        </Card>

        {/* ABA: COLETA DE INTENÇÕES DOS AVALIADORES + MONITORAMENTO DO GESTOR */}
        {activeTab === "intencoes" && (() => {
          const myDeclaredCount = intentions.filter((int) => int.evaluatorId === user?.id).length;
          const activeCandidates = interviewApplicants.filter(
            (a) => a.etapaAtual === "entrevista" && !["reprovado", "desistiu"].includes(a.status)
          );
          const csNeeded = activeCandidates.filter((a) => normalizeTeamRoot(a.team) === "CS").length;
          const rasNeeded = activeCandidates.filter((a) => normalizeTeamRoot(a.team) === "RAS").length;
          const csIntCount = intentions.filter((int) => normalizeTeamRoot(int.teamRoot) === "CS").length;
          const rasIntCount = intentions.filter((int) => normalizeTeamRoot(int.teamRoot) === "RAS").length;

          // Agrupa intenções por dia/horário para o Mapa Filtrado do Gestor
          const groupedByBlock = Object.values(
            intentions.reduce((acc, int) => {
              const bKey = `${int.dateIso}_${int.horaInicio}`;
              if (!acc[bKey]) {
                acc[bKey] = {
                  key: bKey,
                  date: int.date,
                  dateIso: int.dateIso,
                  horaInicio: int.horaInicio,
                  horaFim: int.horaFim,
                  items: [],
                };
              }
              acc[bKey].items.push(int);
              return acc;
            }, {})
          ).sort((a, b) => {
            if (a.dateIso !== b.dateIso) return String(a.dateIso).localeCompare(String(b.dateIso));
            return String(a.horaInicio).localeCompare(String(b.horaInicio));
          });

          // Agrupa contagem por avaliador para o painel de monitoramento do Gestor
          const evaluatorSummary = eligibleEvaluators
            .map((ev) => {
              const evInts = intentions.filter((i) => i.evaluatorId === ev.id);
              return { ...ev, count: evInts.length, items: evInts };
            })
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "pt-BR"));

          const validDraftCount = candidateWeekDays.filter((d) =>
            selectedDaysDraft.includes(d.dateIso)
          ).length;
          const thisMondayIso = getMondayOfWeekIso(new Date(), false);
          const nextMondayIso = getMondayOfWeekIso(new Date(), true);
          const isShowingDaysConfig =
            isManager && (interviewPhase === "configuracao" || isEditingAllowedDays);

          return (
            <div className="flex flex-col gap-4">
              {/* 1º MOMENTO — AVALIADOR COMUM AGUARDANDO DEFINIÇÃO DOS DIAS PELA GESTÃO */}
              {interviewPhase === "configuracao" && !isManager && (
                <Card className="flex flex-col items-center justify-center gap-3 border-warning/40 bg-warning-light/20 py-12 text-center">
                  <span className="text-4xl">🗓️</span>
                  <h3 className="text-xl font-bold text-text-primary">
                    Aguardando definição dos dias pela gestão
                  </h3>
                  <p className="max-w-md text-sm text-text-secondary leading-relaxed">
                    A gestão ainda está selecionando quais dias da semana terão entrevistas. Assim que os dias forem confirmados, você receberá uma notificação para declarar seus horários de disponibilidade.
                  </p>
                  <Badge variant="warning">Em configuração pela gestão</Badge>
                </Card>
              )}

              {/* 1º MOMENTO — CARD DO GESTOR PARA DEFINIR AS SEMANAS E OS DIAS DE ENTREVISTA */}
              {isShowingDaysConfig && (
                <Card className="p-5 border border-primary/30 bg-primary-light/15 flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="primary">Passo 1 • Organização da Gestão</Badge>
                      <Badge variant="info">
                        {safeWeeksCountDraft}{" "}
                        {safeWeeksCountDraft === 1 ? "semana exibida" : "semanas exibidas"} (
                        {candidateWeekDays.length} dias úteis)
                      </Badge>
                    </div>
                    <h3 className="text-lg font-bold text-text-primary mt-1">
                      Definir Dias da Semana para Entrevistas
                    </h3>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      Escolha a data de início, adicione quantas semanas precisar e marque exatamente quais dias úteis (Seg–Sex) estarão abertos.{" "}
                      {interviewPhase === "configuracao"
                        ? "Ao confirmar, os avaliadores serão notificados automaticamente para declarar suas intenções apenas nesses dias."
                        : "Dias que já possuem intenções ou horários registrados não podem ser desmarcados."}
                    </p>
                  </div>

                  {/* Escolha da semana inicial + atalhos rápidos + botão + Adicionar Semana */}
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 rounded-2xl border border-border/70 bg-white p-4">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
                        Início da 1ª semana (Seg–Sex)
                      </label>
                      <Input
                        type="date"
                        value={weekStartDraft}
                        onChange={(e) => handleSelectWeekStart(e.target.value)}
                        className="!min-h-[38px] !w-auto text-xs"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        className="text-xs !min-h-[34px] !py-1 !px-3"
                        onClick={() => handleSelectWeekStart(thisMondayIso)}
                      >
                        Esta semana
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        className="text-xs !min-h-[34px] !py-1 !px-3"
                        onClick={() => handleSelectWeekStart(nextMondayIso)}
                      >
                        Próxima semana
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        className="text-xs !min-h-[34px] !py-1 !px-3"
                        onClick={handleAddWeekDraft}
                      >
                        + Adicionar Semana
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="text-xs !min-h-[34px] !py-1 !px-2.5 text-primary"
                        onClick={() =>
                          setSelectedDaysDraft(candidateWeekDays.map((d) => d.dateIso))
                        }
                      >
                        Marcar todos ({candidateWeekDays.length})
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="text-xs !min-h-[34px] !py-1 !px-2.5 text-text-secondary"
                        onClick={() => setSelectedDaysDraft([])}
                      >
                        Limpar
                      </Button>
                    </div>
                  </div>

                  {/* Grades semanais de 5 dias úteis clicáveis (1 fileira por semana) */}
                  <div className="flex flex-col gap-3">
                    {candidateWeekRows.map((weekDays, weekIdx) => {
                      const firstDay = weekDays[0];
                      const lastDay = weekDays[weekDays.length - 1];
                      const isLastAddedWeek =
                        safeWeeksCountDraft > 1 && weekIdx === candidateWeekRows.length - 1;

                      return (
                        <div key={firstDay?.dateIso || weekIdx} className="flex flex-col gap-1.5">
                          {safeWeeksCountDraft > 1 && (
                            <div className="flex items-center justify-between gap-2 px-1">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
                                Semana {weekIdx + 1}
                                {firstDay && lastDay
                                  ? ` • ${firstDay.dateBr.slice(0, 5)} a ${lastDay.dateBr.slice(0, 5)}`
                                  : ""}
                              </span>
                              {isLastAddedWeek && (
                                <button
                                  type="button"
                                  onClick={handleRemoveLastWeekDraft}
                                  className="text-[11px] font-bold text-error hover:underline cursor-pointer"
                                >
                                  Remover semana
                                </button>
                              )}
                            </div>
                          )}

                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                            {weekDays.map((d) => {
                              const isSelected = selectedDaysDraft.includes(d.dateIso);
                              const hasIntentionOnDay = intentions.some((i) => i.dateIso === d.dateIso);
                              const hasSlotOnDay = slots.some((s) => {
                                const raw = String(s.dateIso || s.data || s.date || "").trim();
                                if (raw === d.dateIso) return true;
                                return raw === d.dateBr;
                              });
                              const isLocked = hasIntentionOnDay || hasSlotOnDay;

                              return (
                                <button
                                  key={d.dateIso}
                                  type="button"
                                  onClick={() => handleToggleDraftDay(d.dateIso)}
                                  className={`flex flex-col items-center justify-center gap-1 rounded-2xl border p-3.5 text-center transition cursor-pointer ${
                                    isSelected
                                      ? "border-primary bg-primary text-white shadow-sm"
                                      : "border-border bg-white text-text-secondary hover:border-primary/50 hover:bg-primary-light/20"
                                  }`}
                                >
                                  <span
                                    className={`text-[10px] font-bold uppercase tracking-wider ${
                                      isSelected ? "text-white/85" : "text-text-secondary"
                                    }`}
                                  >
                                    {d.weekdayLabel}
                                  </span>
                                  <span className="text-base font-extrabold">
                                    {d.dateBr.slice(0, 5)}
                                  </span>
                                  <span
                                    className={`text-[10px] font-semibold ${
                                      isSelected ? "text-white/90" : "text-text-muted"
                                    }`}
                                  >
                                    {isSelected ? "✓ Selecionado" : "Desmarcado"}
                                  </span>
                                  {isLocked && (
                                    <span
                                      className={`text-[9px] font-bold mt-0.5 rounded-full px-2 py-0.5 ${
                                        isSelected
                                          ? "bg-white/20 text-white"
                                          : "bg-warning-light text-warning-dark"
                                      }`}
                                    >
                                      Possui registros
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Rodapé de confirmação */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
                    <span className="text-xs text-text-secondary">
                      <strong className="text-text-primary">{validDraftCount}</strong> de{" "}
                      {candidateWeekDays.length} dias úteis selecionados
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {interviewPhase !== "configuracao" && (
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={savingAllowedDays}
                          className="text-xs !min-h-[38px]"
                          onClick={() => setIsEditingAllowedDays(false)}
                        >
                          Cancelar
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="primary"
                        disabled={savingAllowedDays || validDraftCount === 0}
                        onClick={handleSaveAllowedDays}
                      >
                        {savingAllowedDays
                          ? "Salvando..."
                          : interviewPhase === "configuracao"
                            ? `Confirmar Dias e Liberar para Avaliadores (${validDraftCount})`
                            : `Salvar Dias da Semana (${validDraftCount})`}
                      </Button>
                    </div>
                  </div>
                </Card>
              )}

              {/* 2º e 3º MOMENTOS — BANNER, CALENDÁRIO DE INTENÇÕES E MONITORAMENTO */}
              {interviewPhase !== "configuracao" && (
              <>
              {/* Banner de Status da Fase + Botão Abrir para Trainees (Gestor/Admin) */}
              <Card
                className={`p-5 border ${
                  interviewPhase === "coleta"
                    ? "border-primary/30 bg-primary-light/20"
                    : "border-success/40 bg-success-light/15"
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={interviewPhase === "coleta" ? "warning" : "success"}>
                        {interviewPhase === "coleta"
                          ? "⏳ Coletando Intenções (Fechado para Trainees)"
                          : "🟢 Calendário Aberto para Trainees"}
                      </Badge>
                      <Badge variant="info">
                        {roomOptions.length} sala(s) • até {MAX_INTERVIEWS_PER_ROOM_SLOT} entrevistas/sala
                      </Badge>
                      <Badge variant="primary">
                        {weekdaysWindow.length} {weekdaysWindow.length === 1 ? "dia definido" : "dias definidos"}
                      </Badge>
                    </div>
                    <h3 className="text-lg font-bold text-text-primary mt-1">
                      Declaração de Disponibilidade dos Avaliadores
                    </h3>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      Marque quantos horários (nos dias liberados pela gestão) você deseja entrevistar. Cada sala aceita até{" "}
                      <strong>{MAX_INTERVIEWS_PER_ROOM_SLOT} entrevistas no mesmo dia e horário</strong> (distribuídas automaticamente entre as salas cadastradas).
                    </p>
                  </div>

                  {isManager && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="secondary"
                        className="text-xs"
                        onClick={() =>
                          isEditingAllowedDays
                            ? setIsEditingAllowedDays(false)
                            : handleOpenEditAllowedDays()
                        }
                      >
                        {isEditingAllowedDays
                          ? "Fechar edição dos dias"
                          : `🗓️ Editar Dias (${weekdaysWindow.length})`}
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        disabled={openingForTrainees || (interviewPhase === "aberta" && unpublishedIntentions.length === 0)}
                        onClick={handleOpenForTrainees}
                      >
                        {openingForTrainees
                          ? "Publicando horários..."
                          : interviewPhase === "coleta"
                            ? `🔓 Abrir Agendamento para Trainees (${unpublishedIntentions.length})`
                            : unpublishedIntentions.length > 0
                              ? `🔄 Publicar Novas Intenções (${unpublishedIntentions.length})`
                              : "✓ Todas intenções publicadas"}
                      </Button>
                    </div>
                  )}
                </div>

                {isManager && (
                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                    <div className="flex items-center justify-between rounded-xl border border-border/70 bg-white px-3.5 py-2.5 text-xs">
                      <span className="font-bold text-text-primary">💻 WolfByte (CS)</span>
                      <span className="font-semibold text-text-secondary">
                        <strong>{csIntCount}</strong> intenção(ões) / <strong>{csNeeded}</strong> trainee(s)
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-border/70 bg-white px-3.5 py-2.5 text-xs">
                      <span className="font-bold text-text-primary">🤖 WolfBotz (RAS)</span>
                      <span className="font-semibold text-text-secondary">
                        <strong>{rasIntCount}</strong> intenção(ões) / <strong>{rasNeeded}</strong> trainee(s)
                      </span>
                    </div>
                  </div>
                )}
              </Card>

              {/* Calendário Interativo para o Avaliador declarar intenções */}
              <Card className="p-5 flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3">
                  <div>
                    <h4 className="text-base font-bold text-text-primary">
                      Suas Intenções: <span className="text-primary">{myDeclaredCount} horário(s)</span>
                    </h4>
                    <p className="text-[11px] text-text-secondary mt-0.5">
                      Clique nos blocos para marcar/desmarcar. A estrela ⭐ destaca onde sua PCH está livre (apoio visual).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(myTeamRoots.length > 1 || isAdminRole) && (
                      <Select
                        placeholder=""
                        value={effectiveIntentionTeamRoot}
                        onChange={(e) => setIntentionTeamRoot(e.target.value)}
                        options={[
                          { value: "CS", label: "💻 WolfByte (CS)" },
                          { value: "RAS", label: "🤖 WolfBotz (RAS)" },
                        ]}
                        className="!min-h-[36px] !w-auto text-xs"
                      />
                    )}
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={safeWeekIndex === 0}
                        className="text-xs !min-h-[34px] !py-1 !px-2.5"
                        onClick={() => setIntentionWeekIndex((w) => Math.max(0, w - 1))}
                      >
                        ‹ Semana
                      </Button>
                      <span className="text-xs font-bold text-text-secondary px-1">
                        {safeWeekIndex + 1}/{totalWeeks}
                      </span>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={safeWeekIndex >= totalWeeks - 1}
                        className="text-xs !min-h-[34px] !py-1 !px-2.5"
                        onClick={() => setIntentionWeekIndex((w) => Math.min(totalWeeks - 1, w + 1))}
                      >
                        Semana ›
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] border-separate border-spacing-1.5 text-xs">
                    <thead>
                      <tr>
                        <th className="w-16 text-left text-[11px] font-bold uppercase text-text-secondary px-2 py-1">
                          Hora
                        </th>
                        {visibleWeekDays.map((d) => (
                          <th
                            key={d.dateIso}
                            className="rounded-lg bg-surface-muted/70 px-2 py-2 text-center font-bold text-text-primary"
                          >
                            {d.shortLabel}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {INTERVIEW_HOURS.map((hour) => {
                        const horaInicio = `${hour}:00`;
                        const horaFim = `${String(Number(hour) + 1).padStart(2, "0")}:00`;
                        return (
                          <tr key={hour}>
                            <td className="font-bold text-text-secondary px-2 whitespace-nowrap">
                              {horaInicio}
                            </td>
                            {visibleWeekDays.map((d) => {
                              const myIntention = intentions.find(
                                (i) =>
                                  i.evaluatorId === user?.id &&
                                  i.dateIso === d.dateIso &&
                                  i.horaInicio === horaInicio
                              );
                              const linkedSlot = myIntention?.slotId
                                ? slots.find((s) => s.id === myIntention.slotId)
                                : null;
                              const isBookedByTrainee = Boolean(linkedSlot?.candidateId);
                              const cap = getTimeBlockRoomCapacity({
                                dateIso: d.dateIso,
                                horaInicio,
                                horaFim,
                                rooms,
                                intentions,
                                slots,
                              });
                              const isPchFree = myPchSlots.includes(`${d.weekdayPch}_${hour}`);
                              const isBusy = intentionActionKey === `${d.dateIso}_${horaInicio}`;
                              const disabled =
                                isBusy ||
                                (!myIntention && cap.isFull) ||
                                (myIntention && (isBookedByTrainee || (linkedSlot && !isManager)));

                              return (
                                <td key={d.dateIso}>
                                  <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => handleToggleIntention(d, hour)}
                                    className={`w-full rounded-xl border px-2 py-2 text-[11px] font-bold transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                                      myIntention
                                        ? isBookedByTrainee
                                          ? "border-success bg-success-light/60 text-success-dark cursor-not-allowed"
                                          : "border-primary bg-primary text-white shadow-xs hover:bg-primary/90"
                                        : cap.isFull
                                          ? "border-border/50 bg-surface-muted/70 text-text-muted cursor-not-allowed"
                                          : isPchFree
                                            ? "border-amber-300 bg-amber-50 text-text-primary hover:border-primary hover:bg-primary-light/30"
                                            : "border-border/70 bg-background text-text-secondary hover:border-primary/60 hover:bg-primary-light/20"
                                    }`}
                                    title={
                                      isBookedByTrainee
                                        ? "Trainee já agendou neste horário"
                                        : cap.isFull
                                          ? `Lotado: ${cap.occupied}/${cap.maxCapacity} vagas de sala`
                                          : isPchFree
                                            ? "Sua PCH está livre neste horário"
                                            : "Clique para declarar intenção"
                                    }
                                  >
                                    <span>
                                      {myIntention
                                        ? isBookedByTrainee
                                          ? "✓ Agendada"
                                          : "✓ Marcado"
                                        : cap.isFull
                                          ? "🔒 Lotado"
                                          : isPchFree
                                            ? "⭐ Livre"
                                            : "+"}
                                    </span>
                                    <span
                                      className={`text-[10px] font-semibold ${
                                        myIntention && !isBookedByTrainee ? "text-white/85" : "text-text-muted"
                                      }`}
                                    >
                                      {cap.occupied}/{cap.maxCapacity}
                                    </span>
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Monitoramento do Gestor: Mapa Filtrado + Lista por Avaliador */}
              {isManager && (
                <div className="grid gap-4 lg:grid-cols-2">
                  <Card className="p-5 flex flex-col gap-3">
                    <div>
                      <h4 className="text-base font-bold text-text-primary">
                        Mapa Filtrado de Horários com Intenções
                      </h4>
                      <p className="text-xs text-text-secondary">
                        Apenas dias e horários onde há avaliadores realmente disponíveis.
                      </p>
                    </div>
                    {groupedByBlock.length === 0 ? (
                      <p className="text-xs text-text-secondary py-6 text-center italic">
                        Nenhuma intenção declarada ainda.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                        {groupedByBlock.map((block) => {
                          const csCount = block.items.filter((i) => normalizeTeamRoot(i.teamRoot) === "CS").length;
                          const rasCount = block.items.filter((i) => normalizeTeamRoot(i.teamRoot) === "RAS").length;
                          const cap = getTimeBlockRoomCapacity({
                            dateIso: block.dateIso,
                            horaInicio: block.horaInicio,
                            horaFim: block.horaFim,
                            rooms,
                            intentions,
                            slots,
                          });
                          return (
                            <div
                              key={block.key}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-background p-3 text-xs"
                            >
                              <div>
                                <p className="font-bold text-text-primary">
                                  {block.date} • {block.horaInicio} - {block.horaFim}
                                </p>
                                <p className="text-[11px] text-text-secondary">
                                  {block.items.map((i) => i.evaluatorName).join(", ")}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {csCount > 0 && <Badge variant="primary">CS: {csCount}</Badge>}
                                {rasCount > 0 && <Badge variant="info">RAS: {rasCount}</Badge>}
                                <Badge variant={cap.isFull ? "warning" : "success"}>
                                  Salas: {cap.occupied}/{cap.maxCapacity}
                                </Badge>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </Card>

                  <Card className="p-5 flex flex-col gap-3">
                    <div>
                      <h4 className="text-base font-bold text-text-primary">
                        Resumo por Avaliador
                      </h4>
                      <p className="text-xs text-text-secondary">
                        Quantidade de horários declarados por cada membro apto.
                      </p>
                    </div>
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {evaluatorSummary.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-start justify-between gap-2 rounded-xl border border-border/70 bg-background p-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-text-primary truncate">{ev.name}</p>
                            <p className="text-[11px] text-text-secondary truncate">
                              {ev.team}
                              {ev.items.length > 0
                                ? ` • ${ev.items.map((i) => `${i.date.slice(0, 5)} ${i.horaInicio}`).join(", ")}`
                                : " • Ainda não declarou"}
                            </p>
                          </div>
                          <Badge variant={ev.count > 0 ? "success" : "secondary"} className="shrink-0">
                            {ev.count} {ev.count === 1 ? "horário" : "horários"}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>
              )}
              </>
              )}
            </div>
          );
        })()}

        {/* ABA 1: SESSÕES DE ENTREVISTA (LISTA OU GRADE EM TEMPO REAL) */}
        {activeTab === "sessoes" && (() => {
          // DIDÁTICO: Helpers em memória para mapear qualquer slot (incluindo datas extras)
          // para a grade semanal (Dias × Horas 08:00..21:00) em tempo real.
          const normalizeSlotDateIso = (slot) => {
            if (slot?.dateIso && /^\d{4}-\d{2}-\d{2}$/.test(slot.dateIso)) {
              return slot.dateIso;
            }
            const raw = String(slot?.data || slot?.date || "").trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
            const br = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
            if (br) return `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
            return "";
          };

          const extractSlotHour = (slot) => {
            let start = String(slot?.horaInicio || "").trim();
            if (!start && typeof slot?.time === "string") {
              start = slot.time.split(/\s*-\s*/)[0]?.trim() || "";
            }
            const m = start.match(/^(\d{1,2})/);
            return m ? String(m[1]).padStart(2, "0") : "";
          };

          const formatShortName = (fullName = "") => {
            const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
            if (parts.length === 0) return "—";
            if (parts.length === 1) return parts[0];
            return `${parts[0]} ${parts[1][0]}.`;
          };

          const weekdayShortMap = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
          const daysByIso = new Map(weekdaysWindow.map((d) => [d.dateIso, d]));
          slots.forEach((s) => {
            const iso = normalizeSlotDateIso(s);
            if (!iso || daysByIso.has(iso)) return;
            const [y, m, d] = iso.split("-").map(Number);
            const dt = new Date(y, m - 1, d);
            if (Number.isNaN(dt.getTime())) return;
            const wdLabel = weekdayShortMap[dt.getDay()] || "";
            const dateBr = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
            daysByIso.set(iso, {
              dateIso: iso,
              dateBr,
              shortLabel: `${wdLabel} ${dateBr.slice(0, 5)}`,
              weekdayLabel: wdLabel,
            });
          });

          const gridAllDays = Array.from(daysByIso.values()).sort((a, b) =>
            String(a.dateIso).localeCompare(String(b.dateIso))
          );
          const gridTotalWeeks = Math.max(1, Math.ceil(gridAllDays.length / 5));
          const safeGridWeekIndex = Math.min(gridWeekIndex, gridTotalWeeks - 1);
          const visibleGridDays = gridAllDays.slice(safeGridWeekIndex * 5, safeGridWeekIndex * 5 + 5);

          const gridFilteredSlots = visibleSlots.filter((s) => {
            if (gridTeamFilter === "todas") return true;
            return getSlotTeamRoot(s) === gridTeamFilter;
          });

          const bookedTotalCount = gridFilteredSlots.filter((s) => Boolean(s.candidateId)).length;
          const freeTotalCount = gridFilteredSlots.length - bookedTotalCount;

          return (
          <div className="flex flex-col gap-4">
            {slots.length === 0 ? (
              <Card className="p-8 text-center text-text-secondary">
                <span className="text-4xl">📅</span>
                <p className="text-base font-bold text-text-primary mt-2">Nenhum horário de entrevista cadastrado.</p>
                <p className="text-xs text-text-secondary mt-1">
                  Clique no botão "Novo Horário" ou publique as intenções na aba Intenções para disponibilizar datas para os trainees.
                </p>
              </Card>
            ) : (
              <>
                {/* Barra de Filtros + Alternador (Lista vs Grade Entrevistas ao Vivo) */}
                <Card className="flex flex-wrap items-center justify-between gap-3 py-3 px-4">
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

                    {sessionsViewMode === "grade" && (
                      <div className="flex items-center gap-1.5 pl-1 border-l border-border/70">
                        {[
                          { value: "todas", label: "Equipes" },
                          { value: "CS", label: "💻 WolfByte" },
                          { value: "RAS", label: "🤖 WolfBotz" },
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setGridTeamFilter(opt.value)}
                            className={`rounded-full px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                              gridTeamFilter === opt.value
                                ? "bg-primary-light text-primary border border-primary/40"
                                : "bg-background text-text-secondary border border-border/60 hover:bg-surface-muted"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Alternador: Lista de Sessões vs Grade Entrevistas (Tempo Real) */}
                  <div className="flex items-center gap-1 rounded-full bg-surface-muted/80 p-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSessionsViewMode("lista")}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                        sessionsViewMode === "lista"
                          ? "bg-white text-primary shadow-xs"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      🗂️ Lista
                    </button>
                    <button
                      type="button"
                      onClick={() => setSessionsViewMode("grade")}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                        sessionsViewMode === "grade"
                          ? "bg-white text-primary shadow-xs"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                      <span>📅 Grade Entrevistas</span>
                    </button>
                  </div>
                </Card>

                {sessionsViewMode === "grade" ? (
                  <Card className="p-5 flex flex-col gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-base font-bold text-text-primary">
                            Grade de Entrevistas em Tempo Real
                          </h4>
                          <Badge variant="success">● Ao vivo</Badge>
                        </div>
                        <p className="text-[11px] text-text-secondary mt-0.5">
                          <strong className="text-success-dark">{bookedTotalCount} agendada(s)</strong> •{" "}
                          <strong className="text-primary">{freeTotalCount} vaga(s) livre(s)</strong> — clique em um horário para ver ou gerenciar os detalhes.
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={safeGridWeekIndex === 0}
                          className="text-xs !min-h-[34px] !py-1 !px-2.5"
                          onClick={() => setGridWeekIndex((w) => Math.max(0, w - 1))}
                        >
                          ‹ Semana
                        </Button>
                        <span className="text-xs font-bold text-text-secondary px-1">
                          {safeGridWeekIndex + 1}/{gridTotalWeeks}
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={safeGridWeekIndex >= gridTotalWeeks - 1}
                          className="text-xs !min-h-[34px] !py-1 !px-2.5"
                          onClick={() => setGridWeekIndex((w) => Math.min(gridTotalWeeks - 1, w + 1))}
                        >
                          Semana ›
                        </Button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[700px] border-separate border-spacing-1.5 text-xs">
                        <thead>
                          <tr>
                            <th className="w-16 text-left text-[11px] font-bold uppercase text-text-secondary px-2 py-1">
                              Hora
                            </th>
                            {visibleGridDays.map((d) => (
                              <th
                                key={d.dateIso}
                                className="rounded-lg bg-surface-muted/70 px-2 py-2 text-center font-bold text-text-primary"
                              >
                                {d.shortLabel}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {INTERVIEW_HOURS.map((hour) => {
                            const horaInicio = `${hour}:00`;
                            const horaFim = `${String(Number(hour) + 1).padStart(2, "0")}:00`;
                            return (
                              <tr key={hour}>
                                <td className="font-bold text-text-secondary px-2 whitespace-nowrap align-top pt-2.5">
                                  {horaInicio}
                                </td>
                                {visibleGridDays.map((d) => {
                                  const cellSlots = gridFilteredSlots.filter(
                                    (s) => normalizeSlotDateIso(s) === d.dateIso && extractSlotHour(s) === hour
                                  );

                                  if (cellSlots.length === 0) {
                                    return (
                                      <td key={d.dateIso}>
                                        <div className="flex min-h-[54px] items-center justify-center rounded-xl border border-border/50 bg-background/60 text-[11px] text-text-muted">
                                          —
                                        </div>
                                      </td>
                                    );
                                  }

                                  const bookedCount = cellSlots.filter((s) => Boolean(s.candidateId)).length;
                                  const completedCount = cellSlots.filter(
                                    (s) =>
                                      s.status === "concluida" ||
                                      evaluations.some(
                                        (e) =>
                                          e.slotId === s.id ||
                                          (s.candidateId &&
                                            (e.candidateId === s.candidateId || e.candidateId === s.userId))
                                      )
                                  ).length;
                                  const allDone = completedCount === cellSlots.length;
                                  const hasBooked = bookedCount > 0;

                                  return (
                                    <td key={d.dateIso} className="align-top">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSelectedGridBlock({
                                            dateIso: d.dateIso,
                                            shortLabel: d.shortLabel,
                                            dateBr: d.dateBr,
                                            hour,
                                            horaInicio,
                                            horaFim,
                                          })
                                        }
                                        className={`flex min-h-[58px] w-full flex-col items-start gap-1 rounded-xl border px-2.5 py-2 text-left transition cursor-pointer hover:shadow-sm ${
                                          allDone
                                            ? "border-emerald-400 bg-emerald-50/70 text-emerald-900 hover:border-emerald-500"
                                            : hasBooked
                                              ? "border-primary bg-primary-light/35 text-text-primary hover:bg-primary-light/55"
                                              : "border-primary/35 bg-background text-text-primary hover:border-primary hover:bg-primary-light/20"
                                        }`}
                                      >
                                        <div className="flex w-full items-center justify-between gap-1 text-[10px] font-extrabold">
                                          <span>
                                            {allDone
                                              ? `✅ ${completedCount}/${cellSlots.length} concl.`
                                              : hasBooked
                                                ? `🟢 ${bookedCount}/${cellSlots.length} agend.`
                                                : `⏳ 0/${cellSlots.length} agend.`}
                                          </span>
                                          {cellSlots.some((s) => !s.interviewerId && s.candidateId) && (
                                            <span title="Há entrevista aguardando avaliador">⚠️</span>
                                          )}
                                        </div>

                                        <div className="flex w-full flex-col gap-0.5">
                                          {cellSlots.slice(0, 2).map((slot) => {
                                            const bookedApplicant = slot.candidateId
                                              ? interviewApplicants.find(
                                                  (a) => a.userId === slot.candidateId || a.id === slot.candidateId
                                                )
                                              : null;
                                            const traineeName = slot.candidateId
                                              ? formatShortName(
                                                  bookedApplicant?.name ||
                                                    slot.legacyCandidateName ||
                                                    slot.candidateName ||
                                                    "Trainee"
                                                )
                                              : null;
                                            const evaluatorName =
                                              slot.interviewerId || (slot.interviewer && slot.interviewer !== "A definir")
                                                ? formatShortName(slot.entrevistador || slot.interviewer)
                                                : "A definir";
                                            const slotTeamRoot = getSlotTeamRoot(slot);
                                            const isFallback = Boolean(
                                              slot.candidateId &&
                                                slotTeamRoot &&
                                                bookedApplicant?.team &&
                                                normalizeTeamRoot(bookedApplicant.team) !== slotTeamRoot
                                            );
                                            const isOnline = isOnlineInterviewSlot(
                                              slot.local || slot.location,
                                              slot.mode
                                            );

                                            return (
                                              <p
                                                key={slot.id}
                                                className="truncate text-[10px] leading-tight text-text-secondary"
                                              >
                                                {traineeName ? (
                                                  <>
                                                    <strong className="text-text-primary">{traineeName}</strong> →{" "}
                                                    {evaluatorName}
                                                    {isFallback ? " 🔄" : ""}
                                                    {isOnline ? " 💻" : ""}
                                                  </>
                                                ) : (
                                                  <>Vago • {evaluatorName}</>
                                                )}
                                              </p>
                                            );
                                          })}
                                          {cellSlots.length > 2 && (
                                            <p className="text-[10px] font-bold text-primary">
                                              +{cellSlots.length - 2} mais
                                            </p>
                                          )}
                                        </div>
                                      </button>
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-3 text-[11px] text-text-secondary">
                      <span>🟢 Agendada (Trainee → Avaliador)</span>
                      <span>⏳ Horário vago</span>
                      <span>✅ Concluída</span>
                      <span>🔄 Fallback</span>
                      <span>💻 Online</span>
                      <span>⚠️ Sem avaliador</span>
                    </div>
                  </Card>
                ) : visibleSlots.length === 0 ? (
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
                      const slotTeamRoot = getSlotTeamRoot(slot);
                      const slotTeamLabel = slotTeamRoot ? formatRootTeamName(slotTeamRoot) : "Geral";
                      const allowedByTeam = canEvaluateSlotByTeam(slot);
                      const backupList = Array.isArray(slot.backupEvaluators) ? slot.backupEvaluators : [];
                      const backupIds = Array.isArray(slot.backupEvaluatorIds)
                        ? slot.backupEvaluatorIds
                        : backupList.map((b) => b.id).filter(Boolean);
                      const isUserBackup = Boolean(user?.id && backupIds.includes(user.id));
                      const isUserPrimary = Boolean(
                        user?.id &&
                          getSlotAssignedEvaluatorIds(slot).includes(user.id)
                      );
                      const isMissingEvaluator = isOccupied && !slot.interviewerId && (!slot.interviewer || slot.interviewer === "A definir");
                      const isFallbackMatch = Boolean(
                        isOccupied &&
                          slotTeamRoot &&
                          bookedApplicant?.team &&
                          normalizeTeamRoot(bookedApplicant.team) !== slotTeamRoot
                      );
                      const canConductSlot = allowedByTeam || isUserPrimary || isUserBackup;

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
                                {slotTeamRoot && (
                                  <Badge variant="primary">
                                    {slotTeamRoot === "CS" ? "💻" : "🤖"} {slotTeamLabel}
                                  </Badge>
                                )}
                                {isMissingEvaluator && (
                                  <Badge variant="warning">⚠️ Aguardando avaliador</Badge>
                                )}
                                {isFallbackMatch && (
                                  <Badge variant="warning">🔄 Fallback</Badge>
                                )}
                                {isMine && <Badge variant="info">{isUserBackup ? "Seu backup" : "Sua entrevista"}</Badge>}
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
                        {backupList.length > 0 && (
                          <p className="text-xs text-text-secondary">
                            🛡️ Backup voluntário:{" "}
                            <strong className="text-text-primary">
                              {backupList.map((b) => b.name).join(", ")}
                            </strong>
                          </p>
                        )}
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
                          <div className="flex flex-wrap items-center gap-2 w-full">
                            {canConductSlot ? (
                              <Button
                                variant="primary"
                                className="flex-1 shadow-sm text-xs py-2"
                                onClick={() => navigate(`/admin/entrevistas/${slot.id}/conduzir`)}
                              >
                                Conduzir Entrevista ao Vivo ➔
                              </Button>
                            ) : (
                              <div className="flex-1 rounded-xl border border-border/70 bg-surface-muted/60 px-3 py-2 text-center text-[11px] font-bold text-text-secondary">
                                🔒 Exclusivo para avaliadores da {slotTeamLabel}
                              </div>
                            )}
                            {isManager && isMissingEvaluator && (
                              <Button
                                variant="secondary"
                                className="text-xs border border-warning/50 shrink-0 py-2"
                                onClick={() => {
                                  setAssignEvaluatorSlot(slot);
                                  setAssignEvaluatorSearch("");
                                }}
                              >
                                👤 Encaixar Avaliador
                              </Button>
                            )}
                            {allowedByTeam && !isUserPrimary && !isMissingEvaluator && (
                              <Button
                                variant={isUserBackup ? "secondary" : "ghost"}
                                className="text-xs border border-primary/30 shrink-0 py-2"
                                onClick={() => handleToggleBackupEvaluator(slot)}
                              >
                                {isUserBackup ? "Cancelar Backup" : "🙋 Ser Backup"}
                              </Button>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="flex-1 text-xs text-text-secondary italic">
                              Aguardando seleção por um trainee
                            </div>
                            {allowedByTeam && !isUserPrimary && (
                              <Button
                                variant={isUserBackup ? "secondary" : "ghost"}
                                className="text-xs border border-primary/30 shrink-0 py-2"
                                onClick={() => handleToggleBackupEvaluator(slot)}
                              >
                                {isUserBackup ? "Cancelar Backup" : "🙋 Ser Backup"}
                              </Button>
                            )}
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
          );
        })()}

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
                            req.status === "aprovado" || req.status === "resolvido"
                              ? "success"
                              : req.status === "recusado"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {req.status === "aprovado"
                            ? "Aprovado"
                            : req.status === "resolvido"
                              ? "Resolvido"
                              : req.status === "recusado"
                                ? "Recusado"
                                : "Pendente"}
                        </Badge>
                        {(req.tipo === "sem_disponibilidade" || req.tipo === "dia_especifico") && (
                          <Badge variant="error">
                            {req.tipo === "dia_especifico" ? "Dia específico" : "Sem horário compatível"}
                          </Badge>
                        )}
                      </div>

                      {req.tipo === "dia_especifico" ? (
                        <p className="text-xs text-text-secondary">
                          <strong className="text-primary">Data solicitada:</strong>{" "}
                          {req.requestedSlot || `${req.requestedDate || ""} ${req.requestedStartTime || ""} - ${req.requestedEndTime || ""}`}
                          {req.preferredMode ? ` • Preferência: ${req.preferredMode}` : ""}
                        </p>
                      ) : req.tipo === "sem_disponibilidade" ? (
                        <p className="text-xs text-text-secondary">
                          <strong className="text-error">Aviso de indisponibilidade:</strong> o trainee informou não conseguir comparecer em nenhum dos horários disponíveis.
                        </p>
                      ) : (
                        <p className="text-xs text-text-secondary">
                          <span className="font-bold text-danger">Data Atual:</span> {req.currentSlot || "Horário Anterior"} ➔{" "}
                          <span className="font-bold text-success">Nova Data Solicitada:</span> {req.requestedSlot || "Novo Horário"}
                        </p>
                      )}

                      <p className="text-xs text-text-primary font-medium mt-1 bg-white p-2.5 rounded-xl border border-border/60">
                        <span className="font-bold">Motivo:</span> {req.justificativa}
                      </p>
                    </div>

                    {req.status === "pendente" && isManager ? (
                      req.tipo === "dia_especifico" ? (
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
                            onClick={() => handleOpenConfirmSpecific(req)}
                            className="text-xs px-3"
                          >
                            ✅ Confirmar e Gerar Horário
                          </Button>
                        </div>
                      ) : req.tipo === "sem_disponibilidade" ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            variant="secondary"
                            onClick={() => handleOpenConfirmSpecific(req)}
                            className="text-xs px-3"
                          >
                            + Gerar Horário
                          </Button>
                          <Button
                            variant="primary"
                            onClick={() => handleResolveUnavailableRequest(req)}
                            className="text-xs px-3"
                          >
                            Marcar Resolvido
                          </Button>
                        </div>
                      ) : (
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
                      )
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

      {/* Modal de Encaixe Manual de Avaliador */}
      <Modal
        open={Boolean(assignEvaluatorSlot)}
        onClose={() => {
          if (!assigningEvaluator) {
            setAssignEvaluatorSlot(null);
            setAssignEvaluatorSearch("");
          }
        }}
        title="Encaixar Avaliador na Entrevista"
      >
        {assignEvaluatorSlot && (() => {
          const normalized = normalizeSearchText(assignEvaluatorSearch);
          const filteredList = normalized
            ? filterEvaluatorsBySearch(eligibleEvaluators, normalized, 12)
            : eligibleEvaluators.slice(0, 12);

          return (
            <div className="flex flex-col gap-4">
              <p className="text-xs text-text-secondary">
                Horário:{" "}
                <strong className="text-text-primary">
                  {assignEvaluatorSlot.data || assignEvaluatorSlot.date} •{" "}
                  {assignEvaluatorSlot.time || `${assignEvaluatorSlot.horaInicio} - ${assignEvaluatorSlot.horaFim}`}
                </strong>
              </p>

              <Input
                type="text"
                value={assignEvaluatorSearch}
                onChange={(e) => setAssignEvaluatorSearch(e.target.value)}
                placeholder="Buscar avaliador por nome ou equipe..."
              />

              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {filteredList.length === 0 ? (
                  <p className="py-4 text-center text-xs text-text-secondary">
                    Nenhum avaliador encontrado.
                  </p>
                ) : (
                  filteredList.map((ev) => {
                    const conflict = hasEvaluatorTimeConflict(
                      slots,
                      assignEvaluatorSlot.dateIso || assignEvaluatorSlot.data || assignEvaluatorSlot.date,
                      assignEvaluatorSlot.horaInicio,
                      assignEvaluatorSlot.horaFim,
                      ev.id,
                      assignEvaluatorSlot.id
                    );
                    return (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-background p-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar initials={ev.initials} size="sm" className="shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-text-primary truncate">{ev.name}</p>
                            <p className="text-[11px] text-text-secondary truncate">
                              {ev.team}
                              {conflict ? " • ⚠️ Já ocupado neste horário" : ""}
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant={conflict ? "ghost" : "primary"}
                          disabled={conflict || assigningEvaluator}
                          className="shrink-0 text-xs !min-h-[32px] !py-1 !px-3"
                          onClick={() => handleAssignEvaluatorToSlot(ev)}
                        >
                          Selecionar
                        </Button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal de Confirmação de Dia Específico (Gera Slot Já Agendado com "A definir") */}
      <Modal
        open={Boolean(confirmSpecificReq)}
        onClose={() => {
          if (!confirmingSpec) setConfirmSpecificReq(null);
        }}
        title="Confirmar e Gerar Horário de Entrevista"
      >
        {confirmSpecificReq && (
          <form onSubmit={handleConfirmSpecificDay} className="flex flex-col gap-4">
            <p className="text-xs text-text-secondary leading-relaxed">
              Ao confirmar, o agendamento será criado automaticamente para{" "}
              <strong className="text-text-primary">
                {confirmSpecificReq.candidateName || "o trainee"}
              </strong>{" "}
              com <strong>Entrevistador: A definir</strong>, para você encaixar manualmente depois.
            </p>

            {specError ? (
              <div className="rounded-xl border border-error/40 bg-error-light p-3 text-xs font-bold text-error">
                ⚠️ {specError}
              </div>
            ) : null}

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-text-secondary">
                Data (Seg–Sex) *
              </label>
              <Input
                type="date"
                required
                value={specDate}
                onChange={(e) => setSpecDate(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-text-secondary">
                  Início *
                </label>
                <Input
                  type="time"
                  required
                  value={specStart}
                  onChange={(e) => setSpecStart(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-text-secondary">
                  Término *
                </label>
                <Input
                  type="time"
                  required
                  value={specEnd}
                  onChange={(e) => setSpecEnd(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-text-secondary">
                Modalidade *
              </label>
              <div className="grid grid-cols-2 gap-2">
                {["Presencial", "Online (Remoto)"].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setSpecMode(opt);
                      setSpecLocation(
                        opt === "Presencial" ? roomOptions[0] || DEFAULT_INTERVIEW_ROOM : ""
                      );
                    }}
                    className={`rounded-xl border py-2.5 text-xs font-bold transition cursor-pointer ${
                      specMode === opt
                        ? "border-primary bg-primary text-white shadow-xs"
                        : "border-border bg-background text-text-secondary hover:bg-surface-muted"
                    }`}
                  >
                    {opt === "Presencial" ? "🏢 Presencial" : "💻 Online (Remoto)"}
                  </button>
                ))}
              </div>
            </div>

            {specMode === "Presencial" ? (
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-text-secondary">
                  Sala Física *
                </label>
                <Select
                  placeholder=""
                  value={roomOptions.includes(specLocation) ? specLocation : roomOptions[0]}
                  onChange={(e) => setSpecLocation(e.target.value)}
                  options={roomOptions.map((r) => {
                    const count =
                      specDate && specStart && specEnd
                        ? getRoomSlotOverlapCount(slots, specDate, specStart, specEnd, r)
                        : 0;
                    return { value: r, label: `${r} (${count}/${MAX_INTERVIEWS_PER_ROOM_SLOT})` };
                  })}
                />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-text-secondary">
                  Link da Videochamada *
                </label>
                <Input
                  type="url"
                  required
                  placeholder="https://meet.google.com/..."
                  value={specLocation}
                  onChange={(e) => setSpecLocation(e.target.value)}
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-3">
              <Button
                type="button"
                variant="ghost"
                disabled={confirmingSpec}
                onClick={() => setConfirmSpecificReq(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={confirmingSpec}>
                {confirmingSpec ? "Gerando..." : "✅ Confirmar e Agendar"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal em Tempo Real: Raio-X de um Horário da Grade Entrevistas */}
      <Modal
        open={Boolean(selectedGridBlock)}
        onClose={() => setSelectedGridBlock(null)}
        title={
          selectedGridBlock
            ? `Entrevistas • ${selectedGridBlock.shortLabel} às ${selectedGridBlock.horaInicio}`
            : ""
        }
      >
        {selectedGridBlock && (() => {
          const toDateIso = (slot) => {
            if (slot?.dateIso && /^\d{4}-\d{2}-\d{2}$/.test(slot.dateIso)) return slot.dateIso;
            const raw = String(slot?.data || slot?.date || "").trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
            const br = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
            return br ? `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}` : "";
          };
          const toHour = (slot) => {
            let start = String(slot?.horaInicio || "").trim();
            if (!start && typeof slot?.time === "string") {
              start = slot.time.split(/\s*-\s*/)[0]?.trim() || "";
            }
            const m = start.match(/^(\d{1,2})/);
            return m ? String(m[1]).padStart(2, "0") : "";
          };

          const blockSlots = visibleSlots.filter((s) => {
            if (gridTeamFilter !== "todas" && getSlotTeamRoot(s) !== gridTeamFilter) return false;
            return toDateIso(s) === selectedGridBlock.dateIso && toHour(s) === selectedGridBlock.hour;
          });

          return (
            <div className="flex flex-col gap-3">
              <p className="text-xs text-text-secondary">
                Visão em tempo real de <strong>{selectedGridBlock.dateBr}</strong> ({selectedGridBlock.horaInicio} - {selectedGridBlock.horaFim}) •{" "}
                <strong>{blockSlots.length}</strong> horário(s).
              </p>

              {blockSlots.length === 0 ? (
                <Card className="p-6 text-center text-xs text-text-secondary">
                  Nenhuma entrevista encontrada neste horário com os filtros atuais.
                </Card>
              ) : (
                blockSlots.map((slot) => {
                  const isCompleted =
                    slot.status === "concluida" ||
                    evaluations.some(
                      (e) =>
                        e.slotId === slot.id ||
                        (slot.candidateId && (e.candidateId === slot.candidateId || e.candidateId === slot.userId))
                    );
                  const isOccupied = Boolean(slot.candidateId);
                  const bookedApplicant = isOccupied
                    ? interviewApplicants.find((a) => a.userId === slot.candidateId || a.id === slot.candidateId)
                    : null;
                  const bookedName =
                    bookedApplicant?.name || slot.legacyCandidateName || slot.candidateName || "Trainee Agendado";
                  const slotInterviewer = slot.entrevistador || slot.interviewer || "A definir";
                  const slotTeamRoot = getSlotTeamRoot(slot);
                  const slotTeamLabel = slotTeamRoot ? formatRootTeamName(slotTeamRoot) : "Geral";
                  const allowedByTeam = canEvaluateSlotByTeam(slot);
                  const backupList = Array.isArray(slot.backupEvaluators) ? slot.backupEvaluators : [];
                  const backupIds = Array.isArray(slot.backupEvaluatorIds)
                    ? slot.backupEvaluatorIds
                    : backupList.map((b) => b.id).filter(Boolean);
                  const isUserBackup = Boolean(user?.id && backupIds.includes(user.id));
                  const isUserPrimary = Boolean(user?.id && getSlotAssignedEvaluatorIds(slot).includes(user.id));
                  const isMissingEvaluator =
                    isOccupied && !slot.interviewerId && (!slot.interviewer || slot.interviewer === "A definir");
                  const isFallbackMatch = Boolean(
                    isOccupied &&
                      slotTeamRoot &&
                      bookedApplicant?.team &&
                      normalizeTeamRoot(bookedApplicant.team) !== slotTeamRoot
                  );
                  const canConductSlot = allowedByTeam || isUserPrimary || isUserBackup;
                  const slotLoc = slot.meetingLink || slot.local || slot.location || "Local a definir";
                  const isSlotLocUrl = /^https?:\/\//i.test(String(slotLoc).trim());

                  return (
                    <Card
                      key={slot.id}
                      className={`flex flex-col gap-3 p-4 ${
                        isCompleted
                          ? "border-success/40 bg-success-light/10"
                          : isOccupied
                            ? "border-primary/40 bg-primary-light/10"
                            : "border-border/70"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {slotTeamRoot && (
                            <Badge variant="primary">
                              {slotTeamRoot === "CS" ? "💻" : "🤖"} {slotTeamLabel}
                            </Badge>
                          )}
                          {isMissingEvaluator && <Badge variant="warning">⚠️ Aguardando avaliador</Badge>}
                          {isFallbackMatch && <Badge variant="warning">🔄 Fallback</Badge>}
                        </div>
                        <Badge variant={isCompleted ? "success" : isOccupied ? "primary" : "info"}>
                          {isCompleted ? "Concluída ✅" : isOccupied ? "Agendada ⏳" : "Disponível"}
                        </Badge>
                      </div>

                      <div className="space-y-1 text-xs">
                        <p className="text-text-secondary">
                          <strong className="text-text-primary">Trainee:</strong>{" "}
                          {isOccupied ? (
                            <>
                              {bookedName}
                              {bookedApplicant?.team ? ` (${getPseTeamOptionLabel(bookedApplicant.team)})` : ""}
                            </>
                          ) : (
                            <span className="italic">Aguardando escolha de um trainee</span>
                          )}
                        </p>
                        <p className="text-text-secondary">
                          <strong className="text-text-primary">Avaliador:</strong> {slotInterviewer}
                          {backupList.length > 0
                            ? ` • Backup: ${backupList.map((b) => b.name).join(", ")}`
                            : ""}
                        </p>
                        <p className="text-text-secondary">
                          <strong className="text-text-primary">Sala / Link:</strong>{" "}
                          {isSlotLocUrl ? (
                            <a
                              href={slotLoc}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-primary underline break-all"
                            >
                              Abrir videochamada ↗
                            </a>
                          ) : (
                            slotLoc
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-border/50 pt-2.5">
                        {isCompleted ? (
                          <Button
                            variant="secondary"
                            className="text-xs !min-h-[34px] !py-1.5 !px-3"
                            onClick={() => {
                              setSelectedGridBlock(null);
                              const app = interviewApplicants.find(
                                (a) => a.userId === slot.candidateId || a.id === slot.candidateId
                              );
                              if (app) setSelectedApplicantForDetails(app);
                              else setActiveTab("aprovacao");
                            }}
                          >
                            Ver Parecer 🔍
                          </Button>
                        ) : isOccupied ? (
                          <>
                            {canConductSlot && (
                              <Button
                                variant="primary"
                                className="text-xs !min-h-[34px] !py-1.5 !px-3"
                                onClick={() => {
                                  setSelectedGridBlock(null);
                                  navigate(`/admin/entrevistas/${slot.id}/conduzir`);
                                }}
                              >
                                Conduzir Entrevista ao Vivo ➔
                              </Button>
                            )}
                            {isManager && isMissingEvaluator && (
                              <Button
                                variant="secondary"
                                className="text-xs !min-h-[34px] !py-1.5 !px-3 border border-warning/50"
                                onClick={() => {
                                  setSelectedGridBlock(null);
                                  setAssignEvaluatorSlot(slot);
                                  setAssignEvaluatorSearch("");
                                }}
                              >
                                👤 Encaixar Avaliador
                              </Button>
                            )}
                          </>
                        ) : (
                          <>
                            {allowedByTeam && !isUserPrimary && (
                              <Button
                                variant={isUserBackup ? "secondary" : "ghost"}
                                className="text-xs !min-h-[34px] !py-1.5 !px-3 border border-primary/30"
                                onClick={() => handleToggleBackupEvaluator(slot)}
                              >
                                {isUserBackup ? "Cancelar Backup" : "🙋 Ser Backup"}
                              </Button>
                            )}
                            {isManager && (
                              <Button
                                variant="secondary"
                                className="text-xs !min-h-[34px] !py-1.5 !px-3 text-danger hover:bg-danger-light"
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
                })
              )}
            </div>
          );
        })()}
      </Modal>

      {/* Modal de Criação de Entrevista */}
      <CreateInterviewModal
        isOpen={isInterviewModalOpen}
        onClose={() => setIsInterviewModalOpen(false)}
        onCreate={handleCreateInterview}
        existingSlots={slots}
        rooms={rooms}
        candidates={interviewApplicants.filter(
          (a) =>
            a.etapaAtual === 'entrevista' &&
            !['reprovado', 'desistiu'].includes(a.status)
        )}
        coverageByTeam={(() => {
          const activeCandidates = interviewApplicants.filter(
            (a) =>
              a.etapaAtual === 'entrevista' &&
              !['reprovado', 'desistiu'].includes(a.status)
          );
          const build = (root) => {
            const needed = activeCandidates.filter((a) => normalizeTeamRoot(a.team) === root).length;
            const teamSlots = slots.filter((s) => getSlotTeamRoot(s) === root).length;
            return { needed, slots: teamSlots, deficit: Math.max(0, needed - teamSlots) };
          };
          return { CS: build('CS'), RAS: build('RAS') };
        })()}
        pseEdition={activePse?.edition ? String(activePse.edition) : ''}
      />

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
