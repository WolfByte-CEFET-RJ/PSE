import { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { collection, query, where, getDocs, doc, getDoc, updateDoc, deleteDoc, setDoc, serverTimestamp, arrayUnion, deleteField, onSnapshot } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import {
  getSessionsByEdition,
  createSession,
  updateSession,
  deleteDynamicSessionCascade,
  DEFAULT_DYNAMIC_CRITERIA,
  getDynamicCriteria,
  createDynamicCriterion,
  updateDynamicCriterion,
  deleteDynamicCriterion,
  reorderDynamicCriteria,
  restoreDefaultDynamicCriteria,
  extractDynamicEvaluationBreakdown,
} from "../../../app/services/dynamicService";
import { getInterviewRooms } from "../../../app/services/interviewService";
import { formatPseEdition } from "../../../app/services/pseService";
import { getManagerNotes, saveManagerNote } from "../../../app/services/applicationService";
import { listPchBySemester, getSessionPchSlotIds, sanitizeSlots } from "../../../app/services/pchService";
import { notifyUser } from "../../../app/services/notificationService";
import { isEligibleForEvaluator } from "../../../app/services/systemService";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Input } from "../../../components/ui/Input/Input";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { Modal } from "../../../components/ui/Modal/Modal";
import { navigationItems } from "../../../app/config/navigation";
import { formatEquipeDisplayName, getPseTeamOptionLabel } from "../../../app/config/pseTeams";
import { useAuth } from "../../../app/auth/AuthContext";
import { Can } from "../../../app/auth/Can";
import { PERMISSIONS } from "../../../app/auth/permissions";
import { ROLES } from "../../../app/auth/roles";
import { CreateDynamicModal } from "../components/CreateDynamicModal";
import {
  DynamicCalendarGrid,
  DynamicViewModeToggle,
} from "../components/DynamicCalendarGrid";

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

export function ManagerDynamicPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasPermission, activePse, activeSemester, user } = useAuth();
  // isManager: Admin/Gestor cria sessões e gerencia remarcações
  const isManager = hasPermission(PERMISSIONS.MANAGE_DYNAMIC);
  // canApprove: Gestor, Líder e Admin podem aprovar/reprovar trainees na etapa de Dinâmica
  const canApprove = hasPermission(PERMISSIONS.APPROVE_PSE_STAGE);
  // canManage: alias para uso no JSX (botão Nova Dinâmica)
  const canManage = isManager;

  const [activeTab, setActiveTab] = useState(location.state?.tab || "sessoes");
  // DIDÁTICO: Visão padrão da aba Sessões é o calendário semanal em tempo real, com alternador para lista.
  const [sessionsViewMode, setSessionsViewMode] = useState("calendario");
  const [sessions, setSessions] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [reschedules, setReschedules] = useState([]);
  const [loading, setLoading] = useState(true);
  // DIDÁTICO: Mapa geral da PCH do semestre, avaliadores aptos e controle do Modal de Detalhes
  const [myPchSlots, setMyPchSlots] = useState([]);
  const [pchByUserMap, setPchByUserMap] = useState({});
  const [eligibleEvaluators, setEligibleEvaluators] = useState([]);
  const [evaluatorActionLoadingId, setEvaluatorActionLoadingId] = useState(null);
  const [selectedSessionIdForDetails, setSelectedSessionIdForDetails] = useState(null);
  const [detailsModalTab, setDetailsModalTab] = useState("evaluators");
  const [extraTraineeProfiles, setExtraTraineeProfiles] = useState({});

  // Estado do gerenciamento de aprovação dos candidatos na Etapa de Dinâmica
  const [dynamicApplicants, setDynamicApplicants] = useState([]);
  const [applicantSearch, setApplicantSearch] = useState("");
  const [applicantStatusFilter, setApplicantStatusFilter] = useState("Todos");
  const [applicantTeamFilter, setApplicantTeamFilter] = useState("Todos");

  const [selectedApplicantForDetails, setSelectedApplicantForDetails] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState(null);
  const [toastMessage, setToastMessage] = useState("");

  // Modal de confirmação para abrir +1 vaga ao aceitar remarcação em sessão lotada
  const [fullSessionPrompt, setFullSessionPrompt] = useState(null);
  const [approvingFullReschedule, setApprovingFullReschedule] = useState(false);

  // Estados do CRUD de Critérios da Ficha de Avaliação da Dinâmica (escala numérica 0 a 5)
  const [criteria, setCriteria] = useState(DEFAULT_DYNAMIC_CRITERIA);
  const [isCriterionFormOpen, setIsCriterionFormOpen] = useState(false);
  const [editingCriterionId, setEditingCriterionId] = useState(null);
  const [criterionTitle, setCriterionTitle] = useState("");
  const [criterionDescription, setCriterionDescription] = useState("");
  const [criterionDefaultScore, setCriterionDefaultScore] = useState("4");
  const [savingCriterion, setSavingCriterion] = useState(false);

  // Refs para sincronização em tempo real (onSnapshot) das sessões e listas de presença
  const liveRawSessionsRef = useRef([]);
  const liveAttDocsBySessionRef = useRef({});

  // Buscar dados reais do Firestore com isolamento de falhas por bloco (didático)
  useEffect(() => {
    const fetchData = async () => {
      if (!activePse) {
        setLoading(false);
        return;
      }

      // 1. Buscar sessões de dinâmica (isolado) e enriquecer com inscritos reais da subcoleção attendance
      // DIDÁTICO: Mapeamos também qual sessão cada candidato pertence e se ela foi oficialmente concluída
      const candidateSessionMap = {};
      const candidateMissedHistoryMap = {};
      try {
        const targetSemester = activeSemester || activePse.edition;
        const evalUsersQ = query(
          collection(db, 'users'),
          where('cargo', 'in', ['gestor', 'avaliador', 'admin', 'lider', 'membro'])
        );
        const [sessionsData, loadedPchMap, evalUsersSnap, loadedRooms, loadedCriteria] = await Promise.all([
          getSessionsByEdition(String(activePse.edition)),
          targetSemester
            ? listPchBySemester(targetSemester).catch(() => ({}))
            : Promise.resolve({}),
          getDocs(evalUsersQ).catch(() => null),
          getInterviewRooms().catch(() => []),
          getDynamicCriteria().catch(() => DEFAULT_DYNAMIC_CRITERIA),
        ]);
        setRooms(Array.isArray(loadedRooms) ? loadedRooms : []);
        if (Array.isArray(loadedCriteria) && loadedCriteria.length > 0) {
          setCriteria(loadedCriteria);
        }

        const safePchMap = loadedPchMap && typeof loadedPchMap === 'object' ? loadedPchMap : {};
        setPchByUserMap(safePchMap);
        setMyPchSlots(user?.id && Array.isArray(safePchMap[user.id]) ? sanitizeSlots(safePchMap[user.id]) : []);

        const loadedEvaluators = evalUsersSnap
          ? evalUsersSnap.docs
              .filter((d) => {
                const data = d.data();
                if (data.status === 'inativo') return false;
                return isEligibleForEvaluator(data.semestreIngresso, activeSemester, data.cargo);
              })
              .map((d) => {
                const data = d.data();
                const nome = data.nome ?? 'Avaliador';
                const initials = nome.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
                const rawTeam = (data.equipes ?? [])[0];
                return {
                  id: d.id,
                  name: nome,
                  initials,
                  team: rawTeam ? formatEquipeDisplayName(rawTeam) : 'Ramo IEEE',
                  role: data.cargo,
                };
              })
          : [];
        setEligibleEvaluators(loadedEvaluators);

        const enrichedSessions = await Promise.all(
          sessionsData.map(async (sess) => {
            let count = sess.inscritosCount || 0;
            let myEvalAtt = null;
            let volunteerCount = 0;
            let evalAttList = [];
            let traineeAttList = [];
            try {
              // DIDÁTICO: Lê toda a subcoleção attendance da sessão de uma vez e separa trainees vs avaliadores em memória
              const attSnap = await getDocs(collection(db, `dynamic_sessions/${sess.id}/attendance`));
              const activeAttDocs = attSnap.docs.filter(
                (d) => d.data().tipo === 'trainee' && d.data().statusRemarcacao !== 'remarcado'
              );
              count = activeAttDocs.length;
              traineeAttList = activeAttDocs.map((d) => {
                const attData = d.data();
                return {
                  id: d.id,
                  userId: attData.userId || d.id,
                  presente: attData.presente === true,
                  faltaComputada: attData.faltaComputada === true,
                };
              });

              const evaluatorDocs = attSnap.docs.filter((d) => d.data().tipo === 'evaluator');
              const myEvalDoc = user?.id
                ? evaluatorDocs.find((d) => d.id === user.id || d.data().userId === user.id)
                : null;
              myEvalAtt = myEvalDoc ? myEvalDoc.data() : null;
              evalAttList = evaluatorDocs
                .map((d) => {
                  const attData = d.data();
                  return {
                    id: d.id,
                    userId: attData.userId || d.id,
                    confirmadoPrevia: attData.confirmadoPrevia === true,
                    presente: attData.presente === true,
                  };
                })
                .filter((e) => e.confirmadoPrevia || e.presente);
              volunteerCount = evalAttList.length;

              // Registra histórico de faltas computadas (mesmo quando remarcadas para outro dia)
              attSnap.docs.forEach((d) => {
                const attData = d.data();
                const cId = attData.userId || d.id;
                if (attData.statusRemarcacao === 'remarcado' || (sess.status === 'concluida' && attData.presente !== true)) {
                  if (!candidateMissedHistoryMap[cId]) candidateMissedHistoryMap[cId] = [];
                  candidateMissedHistoryMap[cId].push({
                    sessionId: sess.id,
                    sessionDate: sess.date || sess.title || 'Sessão anterior',
                  });
                }
              });

              // MAPEAMENTO DIDÁTICO: Mapeia presença e status da sessão para cada candidato
              activeAttDocs.forEach((d) => {
                const attData = d.data();
                const candidateId = attData.userId || d.id;
                candidateSessionMap[candidateId] = {
                  sessionId: sess.id,
                  sessionTitle: sess.title || `Dinâmica ${sess.date || ''}`,
                  sessionDate: sess.date,
                  isConcluded: sess.status === 'concluida', // True apenas quando encerrada oficialmente
                  isPresent: attData.presente === true,     // True se o candidato constou como presente
                };
              });
            } catch (e) { /* fallback para o campo salvo */ }

            return {
              ...sess,
              totalCandidates: count,
              maxLimit: sess.maxVagas || sess.availableSeats || 10,
              myEvalAtt,
              volunteerCount,
              evalAttList,
              traineeAttList,
            };
          })
        );
        setSessions(enrichedSessions);
      } catch (err) {
        console.error('[ManagerDynamic] Erro ao carregar sessões de dinâmica:', err);
      }

      // 2. Buscar solicitações de remarcação apenas da etapa de dinâmica (isolado)
      try {
        const reschedQ = query(
          collection(db, 'reschedule_requests'),
          where('edition', '==', String(activePse.edition))
        );
        const reschedSnap = await getDocs(reschedQ);
        setReschedules(
          reschedSnap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((r) => !r.stageType || r.stageType === 'dynamic')
        );
      } catch (err) {
        console.error('[ManagerDynamic] Aviso ao buscar remarcações (verifique firestore.rules):', err);
      }

      // 3. Buscar candidatos na etapa de dinâmica e suas avaliações
      try {
        // Buscar todas as avaliações da dinâmica desta edição (exclusivo para Gestão/Liderança que aprova etapas)
        let evalsSnap = null;
        if (canApprove) {
          try {
            const evalsQ = query(
              collection(db, 'dynamic_evaluations'),
              where('edition', '==', String(activePse.edition))
            );
            evalsSnap = await getDocs(evalsQ);
          } catch (e) {
            evalsSnap = await getDocs(collection(db, 'dynamic_evaluations'));
          }
        }

        const evalsByCandidate = {};
        const evaluatorNamesCache = {};

        if (evalsSnap && !evalsSnap.empty) {
          for (const evDoc of evalsSnap.docs) {
            const evData = evDoc.data();
            const cId = evData.candidateId;
            if (!cId) continue;

            let evaluatorName = evData.avaliadorNome || "Membro da Banca";
            if (!evData.avaliadorNome && evData.avaliadoPor) {
              if (evaluatorNamesCache[evData.avaliadoPor]) {
                evaluatorName = evaluatorNamesCache[evData.avaliadoPor];
              } else {
                try {
                  const uSnap = await getDoc(doc(db, 'users', evData.avaliadoPor));
                  if (uSnap.exists()) {
                    evaluatorName = uSnap.data().nome || "Membro da Banca";
                    evaluatorNamesCache[evData.avaliadoPor] = evaluatorName;
                  }
                } catch (uErr) { /* ignore */ }
              }
            }

            const breakdown = extractDynamicEvaluationBreakdown(evData);

            if (!evalsByCandidate[cId]) {
              evalsByCandidate[cId] = [];
            }
            evalsByCandidate[cId].push({
              id: evDoc.id,
              ...evData,
              evaluator: evaluatorName,
              criteriaBreakdown: breakdown.items,
              comunicacao: Number(evData.comunicacao ?? 0),
              lideranca: Number(evData.lideranca ?? 0),
              trabalhoEquipe: Number(evData.trabalhoEquipe ?? 0),
              resolucaoProblemas: Number(evData.resolucaoProblemas ?? 0),
              notaFinal: breakdown.average,
              parecer: evData.parecer || "",
            });
          }
        }

        const appsQ = query(
          collection(db, 'applications'),
          where('edition', '==', String(activePse.edition))
        );
        const appsSnap = await getDocs(appsQ);
        const STAGES_ORDER = ['inscricao', 'dinamica', 'entrevista', 'case'];
        const stageIdx = STAGES_ORDER.indexOf('dinamica');

        // Filtra todos os candidatos que participaram da etapa de dinâmica
        const dynamicApps = appsSnap.docs.filter((docSnap) => {
          const app = docSnap.data();
          const appStageIdx = STAGES_ORDER.indexOf(app.etapaAtual || 'inscricao');
          return (
            app.etapaAtual === 'dinamica' ||
            appStageIdx >= stageIdx ||
            Boolean(app.historicoEtapas?.dinamica) ||
            Boolean(evalsByCandidate[app.userId]?.length)
          );
        });

        const enriched = await Promise.all(
          dynamicApps.map(async (appDoc) => {
            const app = appDoc.data();
            let perfil = {};
            try {
              const userSnap = await getDoc(doc(db, 'users', app.userId));
              if (userSnap.exists()) perfil = userSnap.data();
            } catch (e) { /* ignore */ }

            const nome = perfil.nome ?? 'Sem nome';
            const initials = nome.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
            const candidateEvals = evalsByCandidate[app.userId] || [];
            // DIDÁTICO: Anotação interna lida da subcoleção privada apenas por Gestão/Liderança
            const privateNotes = canApprove ? await getManagerNotes(appDoc.id) : {};

            // Determinar o status deste candidato especificamente na Etapa de Dinâmica:
            const appStageIdx = STAGES_ORDER.indexOf(app.etapaAtual || 'inscricao');
            let stageStatus = 'pendente';
            if (app.historicoEtapas?.dinamica?.status) {
              stageStatus = app.historicoEtapas.dinamica.status;
            } else if (appStageIdx > stageIdx) {
              // Se já está na etapa de entrevista ou case, ele foi aprovado na dinâmica
              stageStatus = 'aprovado';
            } else if (app.etapaAtual === 'dinamica') {
              stageStatus = app.status ?? 'pendente';
            }

            // DIDÁTICO: Cruzamos o candidato com a sessão dele para o bloqueio de segurança
            const sessInfo = candidateSessionMap[app.userId] || null;
            // Só pode ser avaliado se a sessão foi concluída oficialmente e o candidato esteve presente
            const canBeEvaluated = Boolean(sessInfo?.isConcluded && sessInfo?.isPresent);
            // Identifica se o candidato faltou a uma sessão que já terminou
            const hasMissed = Boolean(sessInfo?.isConcluded && !sessInfo?.isPresent);

            return {
              id: appDoc.id,
              userId: app.userId,
              name: nome,
              email: perfil.email ?? '---',
              matricula: perfil.matricula ?? '---',
              team: app.equipeDesejada ?? '---',
              initials,
              status: stageStatus,
              etapaAtual: app.etapaAtual ?? 'dinamica',
              hasAdvanced: appStageIdx > stageIdx,
              managerNote: privateNotes.dinamica ?? app.historicoEtapas?.dinamica?.observacaoGestor ?? app.observacaoGestor ?? '',
              evaluations: candidateEvals,
              sessionInfo: sessInfo,
              // [ETAPA 06] Horários livres (PCH) usados pelo Mapa de Calor
              pchSlots: Array.isArray(app.pchSlots) ? app.pchSlots : [],
              canBeEvaluated,
              hasMissed,
              missedHistory: Array.isArray(app.faltasDinamica) && app.faltasDinamica.length > 0
                ? app.faltasDinamica
                : (candidateMissedHistoryMap[app.userId] || []),
            };
          })
        );
        setDynamicApplicants(enriched);
      } catch (err) {
        console.error('[ManagerDynamic] Erro ao carregar candidatos da dinâmica:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [activePse, activeSemester, user?.id]);

  // DIDÁTICO: Listeners em tempo real (onSnapshot) nas sessões, listas de presença e pedidos de remarcação.
  // Assim, qualquer vaga ocupada, edição de limite ou pedido em dia lotado reflete na hora sem F5.
  useEffect(() => {
    if (!activePse?.edition) return undefined;

    let isActive = true;
    const attUnsubMap = new Map();
    liveRawSessionsRef.current = [];
    liveAttDocsBySessionRef.current = {};

    const syncLiveSessionsAndApplicants = () => {
      if (!isActive) return;
      const rawList = liveRawSessionsRef.current;
      const attMap = liveAttDocsBySessionRef.current;

      const nextSessionMap = {};
      const nextSessions = rawList.map((sess) => {
        const rawAttDocs = attMap[sess.id];
        if (!Array.isArray(rawAttDocs)) {
          return {
            ...sess,
            totalCandidates: sess.inscritosCount || 0,
            maxLimit: Number(sess.maxLimit ?? sess.maxVagas ?? sess.availableSeats ?? 10),
            myEvalAtt: null,
            volunteerCount: 0,
            evalAttList: [],
            traineeAttList: [],
          };
        }

        const activeTraineeDocs = rawAttDocs.filter(
          (d) => d.tipo === 'trainee' && d.statusRemarcacao !== 'remarcado'
        );
        const traineeAttList = activeTraineeDocs.map((attData) => ({
          id: attData._docId,
          userId: attData.userId || attData._docId,
          presente: attData.presente === true,
          faltaComputada: attData.faltaComputada === true,
        }));

        activeTraineeDocs.forEach((attData) => {
          const cId = attData.userId || attData._docId;
          nextSessionMap[cId] = {
            sessionId: sess.id,
            sessionTitle: sess.title || `Dinâmica ${sess.date || ''}`,
            sessionDate: sess.date,
            isConcluded: sess.status === 'concluida',
            isPresent: attData.presente === true,
          };
        });

        const evaluatorDocs = rawAttDocs.filter((d) => d.tipo === 'evaluator');
        const myEvalDoc = user?.id
          ? evaluatorDocs.find((d) => d._docId === user.id || d.userId === user.id)
          : null;
        const evalAttList = evaluatorDocs
          .map((attData) => ({
            id: attData._docId,
            userId: attData.userId || attData._docId,
            confirmadoPrevia: attData.confirmadoPrevia === true,
            presente: attData.presente === true,
          }))
          .filter((e) => e.confirmadoPrevia || e.presente);

        return {
          ...sess,
          totalCandidates: activeTraineeDocs.length,
          maxLimit: Number(sess.maxLimit ?? sess.maxVagas ?? sess.availableSeats ?? 10),
          myEvalAtt: myEvalDoc || null,
          volunteerCount: evalAttList.length,
          evalAttList,
          traineeAttList,
        };
      });

      setSessions(nextSessions);

      // Sincroniza também o vínculo de sessão/falta nos candidatos já carregados na tela
      setDynamicApplicants((prev) => {
        if (prev.length === 0) return prev;
        return prev.map((app) => {
          const sessInfo = nextSessionMap[app.userId] || null;
          return {
            ...app,
            sessionInfo: sessInfo,
            canBeEvaluated: Boolean(sessInfo?.isConcluded && sessInfo?.isPresent),
            hasMissed: Boolean(sessInfo?.isConcluded && !sessInfo?.isPresent),
          };
        });
      });
    };

    const unsubSessions = onSnapshot(
      query(
        collection(db, 'dynamic_sessions'),
        where('edition', '==', String(activePse.edition))
      ),
      (snap) => {
        if (!isActive) return;
        const rawList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        liveRawSessionsRef.current = rawList;

        const currentIds = new Set(rawList.map((s) => s.id));
        for (const [sessId, unsub] of attUnsubMap.entries()) {
          if (!currentIds.has(sessId)) {
            unsub();
            attUnsubMap.delete(sessId);
            delete liveAttDocsBySessionRef.current[sessId];
          }
        }

        rawList.forEach((sess) => {
          if (attUnsubMap.has(sess.id)) return;
          const unsubAtt = onSnapshot(
            collection(db, `dynamic_sessions/${sess.id}/attendance`),
            (attSnap) => {
              if (!isActive) return;
              liveAttDocsBySessionRef.current[sess.id] = attSnap.docs.map((d) => ({
                _docId: d.id,
                ...d.data(),
              }));
              syncLiveSessionsAndApplicants();
            },
            () => {
              syncLiveSessionsAndApplicants();
            }
          );
          attUnsubMap.set(sess.id, unsubAtt);
        });

        syncLiveSessionsAndApplicants();
      },
      () => null
    );

    const unsubResched = onSnapshot(
      query(
        collection(db, 'reschedule_requests'),
        where('edition', '==', String(activePse.edition))
      ),
      (snap) => {
        if (!isActive) return;
        setReschedules(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((r) => !r.stageType || r.stageType === 'dynamic')
        );
      },
      () => null
    );

    return () => {
      isActive = false;
      unsubSessions();
      unsubResched();
      for (const unsub of attUnsubMap.values()) {
        unsub();
      }
      attUnsubMap.clear();
    };
  }, [activePse?.edition, user?.id]);

  // Extrair equipes únicas dos dados reais
  const teamFilterOptions = ["Todos", ...new Set(dynamicApplicants.map(a => a.team).filter(Boolean))];

  const pendingCount = reschedules.filter((r) => r.status === "pendente").length;

  // DIDÁTICO: Regra do Gate — calcula quantos trainees ainda estão sem decisão nesta etapa
  // Só desbloqueia se houver pelo menos 1 candidato e todos tiverem sido decididos (0 pendentes)
  const pendingApprovalCount = dynamicApplicants.filter((a) => a.status === "pendente").length;
  const isGateUnlocked = pendingApprovalCount === 0 && dynamicApplicants.length > 0;

  const handleCreateSession = async (newSession) => {
    try {
      const sessionData = {
        ...newSession,
        edition: String(activePse.edition)
      };
      const docRef = await createSession(sessionData, user?.id);

      setSessions((prev) => [{ id: docRef.id, ...sessionData, myEvalAtt: null, volunteerCount: 0, evalAttList: [], traineeAttList: [] }, ...prev]);
      showToast(`✨ Dinâmica "${newSession.date}" criada com sucesso!`);
    } catch (err) {
      // console.error("Erro ao criar dinâmica", err);
      showToast("❌ Erro ao salvar dinâmica no banco de dados.");
    }
  };

  // DIDÁTICO: Registra pré-confirmação (RSVP para controle da gestão), sem conceder presença real na sala
  const handleJoinAsEvaluator = async (sessionId) => {
    if (!user?.id || !sessionId) return;
    const targetSession = sessions.find((s) => s.id === sessionId);
    if (!targetSession || targetSession.status === "concluida") return;

    setEvaluatorActionLoadingId(sessionId);
    try {
      const currentPresent = targetSession.myEvalAtt?.presente === true;
      await setDoc(
        doc(db, `dynamic_sessions/${sessionId}/attendance`, user.id),
        {
          userId: user.id,
          tipo: "evaluator",
          presente: currentPresent,
          confirmadoPrevia: true,
          confirmadoEm: serverTimestamp(),
        },
        { merge: true }
      );

      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== sessionId) return s;
          const prevList = Array.isArray(s.evalAttList) ? s.evalAttList : [];
          const nextEntry = {
            id: user.id,
            userId: user.id,
            presente: currentPresent,
            confirmadoPrevia: true,
          };
          const exists = prevList.some((e) => e.userId === user.id || e.id === user.id);
          const nextList = exists
            ? prevList.map((e) => (e.userId === user.id || e.id === user.id ? nextEntry : e))
            : [...prevList, nextEntry];

          return {
            ...s,
            myEvalAtt: {
              userId: user.id,
              tipo: "evaluator",
              presente: currentPresent,
              confirmadoPrevia: true,
            },
            evalAttList: nextList,
            volunteerCount: nextList.length,
          };
        })
      );
      showToast("Participação pré-confirmada na banca desta dinâmica.");
    } catch (err) {
      console.error("[ManagerDynamic] Erro ao confirmar interesse na banca:", err);
      showToast("Erro ao confirmar interesse na banca.");
    } finally {
      setEvaluatorActionLoadingId(null);
    }
  };

  // DIDÁTICO: Remove a pré-confirmação (RSVP) caso o avaliador ainda não tenha recebido presença na sala
  const handleLeaveAsEvaluator = async (sessionId) => {
    if (!user?.id || !sessionId) return;
    const targetSession = sessions.find((s) => s.id === sessionId);
    if (!targetSession || targetSession.status === "concluida") return;
    if (targetSession.myEvalAtt?.presente === true) {
      showToast("Você já foi marcado como presente nesta sessão.");
      return;
    }

    setEvaluatorActionLoadingId(sessionId);
    try {
      await deleteDoc(doc(db, `dynamic_sessions/${sessionId}/attendance`, user.id));
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== sessionId) return s;
          const nextList = (Array.isArray(s.evalAttList) ? s.evalAttList : []).filter(
            (e) => e.userId !== user.id && e.id !== user.id
          );
          return {
            ...s,
            myEvalAtt: null,
            evalAttList: nextList,
            volunteerCount: nextList.length,
          };
        })
      );
      showToast("Confirmação removida desta dinâmica.");
    } catch (err) {
      console.error("[ManagerDynamic] Erro ao remover confirmação na banca:", err);
      showToast("Erro ao remover confirmação na banca.");
    } finally {
      setEvaluatorActionLoadingId(null);
    }
  };

  // Abre o modal de Detalhes reaproveitando perfis já carregados em dynamicApplicants e buscando eventuais ausentes sob demanda
  const handleOpenSessionDetails = async (session) => {
    setDetailsModalTab("evaluators");
    setSelectedSessionIdForDetails(session.id);

    const applicantIds = new Set(dynamicApplicants.map((a) => a.userId));
    const missingTraineeIds = (session.traineeAttList || [])
      .map((t) => t.userId)
      .filter((uid) => uid && !applicantIds.has(uid) && !extraTraineeProfiles[uid]);

    if (missingTraineeIds.length > 0) {
      const fetched = {};
      await Promise.all(
        missingTraineeIds.map(async (uid) => {
          try {
            const snap = await getDoc(doc(db, "users", uid));
            if (snap.exists()) {
              const d = snap.data();
              const nome = d.nome || "Candidato";
              fetched[uid] = {
                name: nome,
                initials: nome.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase(),
                team: (d.equipes ?? [])[0] ? formatEquipeDisplayName(d.equipes[0]) : "Ramo IEEE",
              };
            }
          } catch { /* fallback para candidato */ }
        })
      );
      if (Object.keys(fetched).length > 0) {
        setExtraTraineeProfiles((prev) => ({ ...prev, ...fetched }));
      }
    }
  };

  // DIDÁTICO: Atualiza uma sessão existente no Firestore e reflete imediatamente nos cards e na aba de aprovação
  const handleUpdateSession = async (sessionId, updatedFields) => {
    try {
      const snap = await getDoc(doc(db, "dynamic_sessions", sessionId));
      if (snap.exists() && snap.data().status === "concluida") {
        showToast("Não é possível editar uma dinâmica que já foi concluída.");
        return;
      }

      await updateSession(sessionId, updatedFields);

      setSessions((prev) =>
        prev.map((sess) =>
          sess.id === sessionId
            ? {
                ...sess,
                ...updatedFields,
                maxLimit: updatedFields.maxVagas,
              }
            : sess
        )
      );

      setDynamicApplicants((prev) =>
        prev.map((app) =>
          app.sessionInfo?.sessionId === sessionId
            ? {
                ...app,
                sessionInfo: {
                  ...app.sessionInfo,
                  sessionTitle: updatedFields.title,
                  sessionDate: updatedFields.date,
                },
              }
            : app
        )
      );

      showToast(`Sessão atualizada para "${updatedFields.date}" com sucesso!`);
    } catch (err) {
      showToast("❌ Erro ao atualizar as informações da sessão.");
    }
  };

  // DIDÁTICO: Exclui a sessão de dinâmica (limpando subcoleções attendance/groups),
  // recusa remarcações pendentes ligadas a ela e notifica todos os trainees confirmados.
  const handleDeleteSession = async (sessionToDelete) => {
    if (!sessionToDelete?.id || !isManager) return;
    if (sessionToDelete.status === "concluida") {
      showToast("Sessões já concluídas não podem ser excluídas.");
      return;
    }

    const { removedTraineeIds } = await deleteDynamicSessionCascade(sessionToDelete.id);

    const localTraineeIds = (sessionToDelete.traineeAttList || [])
      .map((t) => t.userId)
      .filter(Boolean);
    const affectedTraineeIds = Array.from(new Set([...removedTraineeIds, ...localTraineeIds]));

    // 1. Notifica todos os trainees que estavam confirmados/agendados nessa dinâmica
    if (affectedTraineeIds.length > 0) {
      await Promise.all(
        affectedTraineeIds.map((uid) =>
          notifyUser(uid, {
            title: `Dinâmica de ${sessionToDelete.date || "data agendada"} cancelada`,
            description: `A sessão de Dinâmica em Grupo de ${sessionToDelete.date || ""} (${sessionToDelete.time || ""}) foi cancelada pela gestão. Acesse a aba Dinâmica para escolher outro horário disponível.`,
            statusBadgeText: "Escolha novo horário",
            statusBadgeVariant: "warning",
            avatarInitials: "DG",
            targetRoute: "/dynamic",
            actionLabel: "🗓️ Escolher Novo Horário ➔",
          }).catch(() => null)
        )
      );
    }

    // 2. Recusa pedidos de remarcação pendentes que apontavam para ou saíam desta sessão
    const linkedPendingReschedules = reschedules.filter(
      (r) =>
        r.status === "pendente" &&
        (r.requestedSlotId === sessionToDelete.id || r.currentSlotId === sessionToDelete.id)
    );
    if (linkedPendingReschedules.length > 0) {
      const affectedSet = new Set(affectedTraineeIds);
      await Promise.all(
        linkedPendingReschedules.map(async (req) => {
          await updateDoc(doc(db, "reschedule_requests", req.id), {
            status: "recusado",
            atualizadoEm: serverTimestamp(),
          }).catch(() => null);
          if (req.candidateId && !affectedSet.has(req.candidateId)) {
            await notifyUser(req.candidateId, {
              title: "Pedido de remarcação cancelado",
              description: `A sessão de dinâmica de ${sessionToDelete.date || ""} vinculada ao seu pedido foi excluída pela gestão.`,
              statusBadgeText: "Atualizado",
              statusBadgeVariant: "warning",
              avatarInitials: "DG",
              targetRoute: "/dynamic",
              actionLabel: "🗓️ Ver Horários ➔",
            }).catch(() => null);
          }
        })
      );
    }

    // 3. Atualiza estados locais imediatamente e fecha o modal
    setSessions((prev) => prev.filter((s) => s.id !== sessionToDelete.id));
    setReschedules((prev) =>
      prev.map((r) =>
        linkedPendingReschedules.some((lr) => lr.id === r.id)
          ? { ...r, status: "recusado" }
          : r
      )
    );
    setDynamicApplicants((prev) =>
      prev.map((app) =>
        app.sessionInfo?.sessionId === sessionToDelete.id
          ? { ...app, sessionInfo: null, canBeEvaluated: false, hasMissed: false }
          : app
      )
    );

    setIsModalOpen(false);
    setEditingSession(null);

    showToast(
      affectedTraineeIds.length > 0
        ? `🗑️ Dinâmica excluída e ${affectedTraineeIds.length} trainee(s) notificado(s) para escolher novo horário.`
        : `🗑️ Dinâmica "${sessionToDelete.date}" excluída com sucesso.`
    );
  };

  const handleAcceptReschedule = async (req, { expandSeat = false } = {}) => {
    if (req?.requestedSlotId && req?.currentSlotId && req?.candidateId) {
      try {
        // DIDÁTICO: 1) Impede aprovar remarcação para uma dinâmica que já foi encerrada pela banca
        const checkTargetSnap = await getDoc(doc(db, 'dynamic_sessions', req.requestedSlotId));
        if (
          checkTargetSnap.exists() &&
          (checkTargetSnap.data().status === "concluida" || checkTargetSnap.data().currentStep === "concluido")
        ) {
          alert(
            "Não é possível aprovar: a dinâmica solicitada pelo candidato já foi encerrada pela banca. Recuse a solicitação para que ele possa escolher outra sessão futura."
          );
          return;
        }

        // DIDÁTICO: 2) Impede aprovar remarcação caso o candidato já tenha comparecido e concluído a sessão original
        const checkCurrentSnap = await getDoc(doc(db, 'dynamic_sessions', req.currentSlotId));
        const checkCurrentAttSnap = await getDoc(
          doc(db, 'dynamic_sessions', req.currentSlotId, 'attendance', req.candidateId)
        );
        if (
          checkCurrentSnap.exists() &&
          (checkCurrentSnap.data().status === "concluida" || checkCurrentSnap.data().currentStep === "concluido") &&
          checkCurrentAttSnap.exists() &&
          checkCurrentAttSnap.data().presente === true
        ) {
          alert(
            "Não é possível aprovar: este candidato compareceu e já concluiu sua participação na sessão original."
          );
          return;
        }
      } catch (preCheckErr) {
        console.warn("[ManagerDynamic] Aviso ao validar status da sessão:", preCheckErr);
      }
    }
    if (!req?.id || !req?.currentSlotId || !req?.requestedSlotId || !req?.candidateId) {
      // console.error("Dados incompletos no objeto req:", req);
      alert("Erro: Dados do pedido incompletos.");
      return;
    }
    try {
      // DIDÁTICO: Verifica em tempo real no Firestore se a sessão solicitada ainda possui vagas disponíveis
      const targetSessionSnap = await getDoc(doc(db, 'dynamic_sessions', req.requestedSlotId));
      const targetAttSnap = await getDocs(
        query(collection(db, `dynamic_sessions/${req.requestedSlotId}/attendance`), where('tipo', '==', 'trainee'))
      );
      const activeEnrolled = targetAttSnap.docs.filter(
        (d) => d.data().statusRemarcacao !== 'remarcado' && (d.data().userId || d.id) !== req.candidateId
      ).length;
      const maxLimit = targetSessionSnap.exists()
        ? Number(
            targetSessionSnap.data().maxLimit ??
              targetSessionSnap.data().maxVagas ??
              targetSessionSnap.data().availableSeats ??
              10
          )
        : 10;

      // DIDÁTICO: Se a sessão solicitada está lotada, em vez de travar o Gestor com erro seco,
      // perguntamos se ele deseja abrir +1 vaga extra para comportar este trainee.
      let expandedToLimit = null;
      if (activeEnrolled >= maxLimit) {
        if (!expandSeat) {
          setFullSessionPrompt({
            req,
            activeEnrolled,
            maxLimit,
            sessionDate:
              (targetSessionSnap.exists() && targetSessionSnap.data().date) ||
              req.requestedSlot ||
              "a sessão solicitada",
          });
          return;
        }
        expandedToLimit = Math.max(maxLimit + 1, activeEnrolled + 1);
        await updateSession(req.requestedSlotId, {
          maxVagas: expandedToLimit,
          maxLimit: expandedToLimit,
          availableSeats: expandedToLimit,
        });
      }

      // 1. Atualiza a solicitação no Firestore
      await updateDoc(doc(db, 'reschedule_requests', req.id), {
        status: "aprovado"
      });

      // 2. Remove da sessão antiga e insere na nova
      const oldSession = sessions.find((s) => s.id === req.currentSlotId);
      const newSession = sessions.find((s) => s.id === req.requestedSlotId);
      const wasAbsenceReschedule = Boolean(req.motivoFalta || oldSession?.status === "concluida");

      if (wasAbsenceReschedule) {
        // DIDÁTICO: Preserva o registro histórico de que o candidato faltou naquela dinâmica
        await setDoc(
          doc(db, 'dynamic_sessions', req.currentSlotId, 'attendance', req.candidateId),
          {
            userId: req.candidateId,
            tipo: "trainee",
            presente: false,
            faltaComputada: true,
            statusRemarcacao: "remarcado",
            remarcadoPara: req.requestedSlotId,
            justificativaFalta: req.justificativa || "",
          },
          { merge: true }
        );

        const targetApplicant = dynamicApplicants.find((a) => a.userId === req.candidateId);
        if (targetApplicant?.id) {
          await updateDoc(doc(db, 'applications', targetApplicant.id), {
            faltasDinamica: arrayUnion({
              sessionId: req.currentSlotId,
              sessionTitle: oldSession?.title || `Dinâmica ${req.currentSlot || ''}`,
              sessionDate: req.currentSlot || oldSession?.date || '',
              justificativa: req.justificativa || '',
              computadaEm: new Date().toISOString(),
            }),
          });
        }
      } else {
        await deleteDoc(doc(db, 'dynamic_sessions', req.currentSlotId, 'attendance', req.candidateId));
      }
      await setDoc(doc(db, 'dynamic_sessions', req.requestedSlotId, 'attendance', req.candidateId), {
        userId: req.candidateId,
        tipo: "trainee",
        presente: false,
        registradoEm: serverTimestamp()
      });

      // 3. Atualiza a tela
      setReschedules((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: "aprovado" } : r))
      );

      // 3. Atualiza os estados locais (remarcações, sessões e candidatos) imediatamente sem precisar de F5
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id === req.currentSlotId) {
            return { ...s, totalCandidates: Math.max(0, (s.totalCandidates || 1) - 1) };
          }
          if (s.id === req.requestedSlotId) {
            return { ...s, totalCandidates: (s.totalCandidates || 0) + 1 };
          }
          return s;
        })
      );

      setDynamicApplicants((prev) =>
        prev.map((a) => {
          if (a.userId !== req.candidateId) return a;
          const updatedSessionInfo = newSession
            ? {
                sessionId: newSession.id,
                sessionTitle: newSession.title || `Dinâmica ${newSession.date || ''}`,
                sessionDate: newSession.date || req.requestedSlot,
                isConcluded: newSession.status === 'concluida',
                isPresent: false,
              }
            : {
                sessionId: req.requestedSlotId,
                sessionTitle: `Dinâmica ${req.requestedSlot || ''}`,
                sessionDate: req.requestedSlot || '',
                isConcluded: false,
                isPresent: false,
              };
          const updatedMissedHistory = wasAbsenceReschedule
            ? [
                ...(a.missedHistory || []).filter((m) => m.sessionId !== req.currentSlotId),
                {
                  sessionId: req.currentSlotId,
                  sessionDate: req.currentSlot || oldSession?.date || 'Sessão anterior',
                  justificativa: req.justificativa || '',
                },
              ]
            : (a.missedHistory || []);
          return {
            ...a,
            sessionInfo: updatedSessionInfo,
            canBeEvaluated: false,
            hasMissed: false,
            missedHistory: updatedMissedHistory,
          };
        })
      );

      // Notifica o trainee sobre a aprovação da remarcação (não bloqueia se falhar)
      try {
        await notifyUser(req.candidateId, {
          title: "Remarcação de dinâmica aprovada",
          description: `Sua solicitação de mudança para ${newSession?.date || req.requestedSlot || "a nova data"} foi aprovada pela gestão.`,
          statusBadgeText: "Aprovada",
          statusBadgeVariant: "success",
          avatarInitials: "DG",
        });
      } catch (_notifErr) {
        // Não bloqueia o fluxo principal se a notificação falhar
      }

      if (expandedToLimit !== null) {
        setFullSessionPrompt(null);
        showToast(
          `✅ Remarcação aprovada! Limite da sessão aumentado para ${expandedToLimit} vagas (+1 vaga extra).`
        );
      } else {
        showToast("✅ Solicitação de remarcação APROVADA com sucesso!");
      }
    } catch (error) {
      // console.error("Erro ao aprovar:", error);
      showToast("❌ Erro ao atualizar o banco de dados.");
    }
  };

  const handleRejectReschedule = async (req) => {
    try {
      await updateDoc(doc(db, 'reschedule_requests', req.id), {
        status: "recusado"
      });
      setReschedules((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: "recusado" } : r))
      );

      // Notifica o trainee sobre a recusa da remarcação (não bloqueia se falhar)
      if (req.candidateId) {
        try {
          await notifyUser(req.candidateId, {
            title: "Remarcação de dinâmica recusada",
            description: `Sua solicitação de mudança para ${req.requestedSlot || "o horário solicitado"} não foi aprovada. Seu horário original foi mantido.`,
            statusBadgeText: "Recusada",
            statusBadgeVariant: "error",
            avatarInitials: "DG",
          });
        } catch (_notifErr) {
          // Não bloqueia o fluxo principal se a notificação falhar
        }
      }

      showToast("❌ Solicitação de remarcação recusada.");
    } catch (_error) {
      showToast("❌ Erro ao atualizar o banco de dados.");
    }
  };


  // DIDÁTICO: Altera a decisão de aprovação de um candidato (aprovado, reprovado, desistiu, pendente)
  // e persiste a alteração diretamente no Firestore
  const handleApplicantStatusChange = async (id, newStatus) => {
    try {
      const applicant = dynamicApplicants.find((a) => a.id === id);
      const applicantUserId = applicant?.userId;

      await updateDoc(doc(db, 'applications', id), {
        status: newStatus,
        [`historicoEtapas.dinamica`]: {
          status: newStatus,
          atualizadoEm: new Date(),
        }
      });

      // DIDÁTICO: A decisão fica salva na inscrição (applications) e só é oficializada no usuário na virada da etapa
      setDynamicApplicants((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a))
      );
      const labels = {
        aprovado: "🟢 Candidato marcado como APROVADO na Dinâmica!",
        reprovado: "🔴 Candidato marcado como REPROVADO na Dinâmica.",
        desistiu: "⚪ Desistência registrada.",
        pendente: "↺ Status retornado para Pendente.",
      };
      showToast(labels[newStatus] || "Status atualizado!");
    } catch (err) {
      // console.error('[ManagerDynamic] Erro ao atualizar status:', err);
      showToast("❌ Erro ao salvar decisão no banco de dados.");
    }
  };

  // DIDÁTICO: Atualiza a observação interna exclusiva do Gestor/Admin no Firestore
  const handleManagerNoteChange = async (id, noteText) => {
    // DIDÁTICO: A anotação agora é gravada na subcoleção privada da banca (applications/{id}/private/notes),
    // porque o candidato tem permissão de ler o documento principal da própria inscrição.
    saveManagerNote(id, 'dinamica', noteText).catch(() => {});
    setDynamicApplicants((prev) =>
      prev.map((a) => (a.id === id ? { ...a, managerNote: noteText } : a))
    );
    try {
      await updateDoc(doc(db, 'applications', id), {
        observacaoGestor: deleteField(), // DIDÁTICO: remove o campo legado visível ao candidato
        [`historicoEtapas.dinamica.observacaoGestor`]: deleteField(),
      });
    } catch (err) {
      // console.warn('[ManagerDynamic] Erro ao salvar observação:', err);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4000);
  };

  // ─── CRUD DE CRITÉRIOS DA DINÂMICA EM GRUPO (ESCALA NUMÉRICA 0 A 5) ───
  const handleOpenNewCriterion = () => {
    setEditingCriterionId(null);
    setCriterionTitle("");
    setCriterionDescription("");
    setCriterionDefaultScore("4");
    setIsCriterionFormOpen(true);
  };

  const handleStartEditCriterion = (item) => {
    setEditingCriterionId(item.id);
    setCriterionTitle(item.title || "");
    setCriterionDescription(item.description || "");
    setCriterionDefaultScore(String(item.defaultScore ?? 4));
    setIsCriterionFormOpen(true);
  };

  const handleSaveCriterion = async (e) => {
    e.preventDefault();
    if (!canManage || savingCriterion) return;
    const cleanTitle = criterionTitle.trim();
    if (!cleanTitle) {
      showToast("Informe o nome do critério.");
      return;
    }

    setSavingCriterion(true);
    try {
      if (editingCriterionId) {
        await updateDynamicCriterion(editingCriterionId, {
          title: cleanTitle,
          description: criterionDescription,
          defaultScore: Number(criterionDefaultScore),
        });
        const refreshed = await getDynamicCriteria();
        setCriteria(refreshed);
        showToast(`Critério "${cleanTitle}" atualizado com sucesso!`);
      } else {
        await createDynamicCriterion({
          title: cleanTitle,
          description: criterionDescription,
          defaultScore: Number(criterionDefaultScore),
        });
        const refreshed = await getDynamicCriteria();
        setCriteria(refreshed);
        showToast(`Critério "${cleanTitle}" adicionado à ficha de avaliação!`);
      }
      setIsCriterionFormOpen(false);
      setEditingCriterionId(null);
    } catch (err) {
      showToast(err?.message || "Erro ao salvar critério. Verifique as permissões no Firestore.");
    } finally {
      setSavingCriterion(false);
    }
  };

  const handleDeleteCriterion = async (item) => {
    if (!canManage || savingCriterion) return;
    if (criteria.length <= 1) {
      showToast("Mantenha pelo menos 1 critério ativo na ficha de avaliação.");
      return;
    }
    if (!window.confirm(`Deseja excluir o critério "${item.title}" da ficha de avaliação?`)) {
      return;
    }

    setSavingCriterion(true);
    try {
      await deleteDynamicCriterion(item.id);
      const refreshed = await getDynamicCriteria();
      setCriteria(refreshed);
      showToast(`Critério "${item.title}" removido.`);
    } catch (err) {
      showToast(err?.message || "Erro ao excluir critério.");
    } finally {
      setSavingCriterion(false);
    }
  };

  const handleMoveCriterion = async (index, direction) => {
    if (!canManage || savingCriterion) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= criteria.length) return;

    const reordered = [...criteria];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setCriteria(reordered);

    try {
      await reorderDynamicCriteria(reordered);
    } catch (_err) {
      const refreshed = await getDynamicCriteria();
      setCriteria(refreshed);
      showToast("Erro ao salvar nova ordem dos critérios.");
    }
  };

  const handleRestoreDefaultCriteria = async () => {
    if (!canManage || savingCriterion) return;
    if (
      !window.confirm(
        "Deseja restaurar os 4 critérios padrão (Comunicação, Liderança, Trabalho em Equipe e Resolução de Problemas)? Os critérios personalizados atuais serão substituídos."
      )
    ) {
      return;
    }

    setSavingCriterion(true);
    try {
      const restored = await restoreDefaultDynamicCriteria();
      setCriteria(restored);
      setIsCriterionFormOpen(false);
      setEditingCriterionId(null);
      showToast("Os 4 critérios padrão foram restaurados com sucesso!");
    } catch (_err) {
      showToast("Erro ao restaurar os critérios padrão.");
    } finally {
      setSavingCriterion(false);
    }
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


  // DIDÁTICO: Guarda de carregamento — evita renderizar o JSX antes dos dados do Firebase estarem prontos
  if (loading) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-text-secondary animate-pulse">Carregando dinâmicas...</p>
      </main>
    );
  }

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
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              {isManager
                ? `PSE ${formatPseEdition(activePse?.edition)} • Painel do Gestor`
                : canApprove
                  ? `PSE ${formatPseEdition(activePse?.edition)} • Liderança e Banca`
                  : `PSE ${formatPseEdition(activePse?.edition)} • Painel do Avaliador`}
            </span>
            <h2 className="text-2xl font-bold text-text-primary mt-1">
              {isManager
                ? "Dinâmicas em Grupo Organizadas"
                : canApprove
                  ? "Dinâmicas em Grupo & Aprovações"
                  : "Agenda de Avaliações da Dinâmica"}
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              {isManager
                ? "Gerencie os dias de avaliação, avaliadores, remarcações e aprovações de trainees."
                : canApprove
                  ? "Participe das sessões de dinâmica em grupo e defina a aprovação dos trainees da etapa."
                  : "Acesse as sessões de dinâmica em grupo e registre suas notas e pareceres."}

            </p>
          </div>

          {canManage && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                onClick={() => setActiveTab("criterios")}
                className="shrink-0 flex items-center gap-1.5 text-xs !min-h-[38px] !py-1.5 !px-3"
              >
                <span>📋 Critérios ({criteria.length})</span>
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setEditingSession(null);
                  setIsModalOpen(true);
                }}
                className="shrink-0 flex items-center gap-2 shadow-sm"
              >
                <PlusIcon />
                <span>Nova Dinâmica</span>
              </Button>
            </div>
          )}
        </Card>

        {/* Card Decrementador de Vagas vs. Trainees da Dinâmica */}
        {(() => {
          const activeDynamicCandidates = dynamicApplicants.filter(
            (a) =>
              a.etapaAtual === "dinamica" &&
              !["reprovado", "desistiu"].includes(a.status)
          );
          const needed = activeDynamicCandidates.length;
          const totalSeats = sessions.reduce(
            (sum, s) => sum + Number(s.maxLimit ?? s.maxVagas ?? s.availableSeats ?? 10),
            0
          );
          const alreadyScheduled = activeDynamicCandidates.filter((a) => Boolean(a.sessionInfo)).length;
          const unscheduled = Math.max(0, needed - alreadyScheduled);
          const missedPending = activeDynamicCandidates.filter((a) => a.hasMissed).length;
          const deficit = Math.max(0, needed - totalSeats);
          const extraSeats = Math.max(0, totalSeats - needed);
          const avgCapacity =
            sessions.length > 0 ? Math.max(1, Math.round(totalSeats / sessions.length)) : 10;
          const suggestedExtraSessions = deficit > 0 ? Math.ceil(deficit / avgCapacity) : 0;

          return (
            <Card
              className={`py-4 px-5 border ${
                deficit > 0
                  ? "border-warning/60 bg-warning-light/25"
                  : "border-success/40 bg-success-light/15"
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
                      Cobertura de Vagas da Dinâmica
                    </span>
                    <Badge variant={deficit > 0 ? "warning" : "success"}>
                      {deficit > 0
                        ? `Faltam criar ${deficit} vaga(s)`
                        : extraSeats > 0
                          ? `Coberto (+${extraSeats} de folga)`
                          : "100% coberto"}
                    </Badge>
                  </div>
                  <p className="text-xs text-text-primary leading-relaxed">
                    {deficit > 0 ? (
                      <>
                        Existem <strong>{needed} trainee(s)</strong> na etapa e{" "}
                        <strong>{totalSeats} vaga(s)</strong> distribuídas em {sessions.length} sessão(ões) —{" "}
                        <strong className="text-warning-dark">restam {deficit} trainee(s) para cobrir</strong> (sugestão: +{suggestedExtraSessions} sessão(ões)).
                      </>
                    ) : needed > 0 ? (
                      <>
                        Todos os <strong>{needed} trainees</strong> estão cobertos ({totalSeats} vagas em {sessions.length} sessão(ões)).
                        {missedPending > 0 && (
                          <>
                            {" "}Há <strong className="text-warning-dark">{missedPending} faltoso(s)</strong> que podem solicitar remarcação (+1 vaga sob aprovação).
                          </>
                        )}
                      </>
                    ) : (
                      <>Nenhum trainee ativo aguardando dinâmica neste momento.</>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="rounded-xl bg-white border border-border/70 px-3 py-2 text-center min-w-[74px]">
                    <span className="block text-lg font-extrabold text-primary leading-none">{needed}</span>
                    <span className="text-[10px] font-bold uppercase text-text-secondary">Trainees</span>
                  </div>
                  <div className="rounded-xl bg-white border border-border/70 px-3 py-2 text-center min-w-[74px]">
                    <span className="block text-lg font-extrabold text-text-primary leading-none">{totalSeats}</span>
                    <span className="text-[10px] font-bold uppercase text-text-secondary">Vagas</span>
                  </div>
                  <div className="rounded-xl bg-white border border-border/70 px-3 py-2 text-center min-w-[82px]">
                    <span className={`block text-lg font-extrabold leading-none ${deficit > 0 ? "text-warning" : "text-success"}`}>
                      {deficit > 0 ? deficit : 0}
                    </span>
                    <span className="text-[10px] font-bold uppercase text-text-secondary">Faltam Criar</span>
                  </div>
                  <div className="rounded-xl bg-white border border-border/70 px-3 py-2 text-center min-w-[82px]">
                    <span className={`block text-lg font-extrabold leading-none ${unscheduled > 0 ? "text-warning" : "text-success"}`}>
                      {unscheduled}
                    </span>
                    <span className="text-[10px] font-bold uppercase text-text-secondary">Sem Horário</span>
                  </div>
                  {missedPending > 0 && (
                    <div className="rounded-xl bg-white border border-warning/50 px-3 py-2 text-center min-w-[74px]">
                      <span className="block text-lg font-extrabold text-warning-dark leading-none">
                        {missedPending}
                      </span>
                      <span className="text-[10px] font-bold uppercase text-text-secondary">Faltosos</span>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          );
        })()}

        {/* Feedback Temporário (Toast) */}
        {toastMessage ? (
          <div className="rounded-xl border border-primary bg-primary-light p-4 text-sm font-bold text-primary animate-fade-in">
            {toastMessage}
          </div>
        ) : null}

        {/* Navegação por Abas (Sessões vs Remarcações vs Aprovação) */}
        <Card className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">

            <button
              type="button"
              onClick={() => setActiveTab("sessoes")}
              className={`
                relative rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 shrink-0 flex items-center gap-2
                ${activeTab === "sessoes"
                  ? "bg-primary text-white shadow-sm"
                  : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
              `}
            >
              <span>Sessões Criadas</span>

              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold shrink-0 transition-colors
                  ${activeTab === "sessoes"
                    ? "bg-white text-primary" // Quando ativa: Fundo branco, texto azul
                    : "bg-primary text-white" // Quando inativa: Fundo preenchido azul, texto branco
                  }
                `}
              >
                {sessions.length}
              </span>
            </button>

            {/* Botão do CRUD de Critérios da Ficha de Avaliação (escala 0 a 5) */}
            <Can permission={PERMISSIONS.MANAGE_DYNAMIC}>
              <button
                type="button"
                onClick={() => setActiveTab("criterios")}
                className={`
                  relative rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 shrink-0 flex items-center gap-2 cursor-pointer
                  ${activeTab === "criterios"
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                `}
              >
                <span>CRUD de Critérios</span>
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold shrink-0 transition-colors ${
                    activeTab === "criterios"
                      ? "bg-white text-primary"
                      : "bg-primary text-white"
                  }`}
                >
                  {criteria.length}
                </span>
              </button>
            </Can>

            {/* Botão da Aba 2: Solicitações de Remarcação */}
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
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold shrink-0 ml-1 transition-colors
                      ${activeTab === "remarcacoes"
                        ? "bg-white text-warning" // Quando ativo: Fundo branco, texto da cor da aba
                        : "bg-warning text-white" // Quando inativo: Fundo colorido, texto branco
                      }
                    `}
                  >
                    {pendingCount}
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
                <span>Aprovação de Trainees </span>
                {pendingApprovalCount > 0 && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-warning text-[11px] font-bold text-white">
                    {pendingApprovalCount}
                  </span>
                )}
              </button>
            </Can>
          </div>

        </Card>

        {/* CONTEÚDO DA ABA 1: SESSÕES CRIADAS */}
        {activeTab === "sessoes" && (() => {
          const safeMyPchSlots = Array.isArray(myPchSlots) ? myPchSlots : [];
          const myPchMatchedSessions = sessions.filter((sess) => {
            if (sess.status === "concluida") return false;
            const sessSlots = getSessionPchSlotIds(sess);
            return sessSlots.some((slot) => safeMyPchSlots.includes(slot));
          });

          return (
          <div className="flex flex-col gap-4">
            {/* Faixa informativa dos dias cruzados com a PCH do usuário logado */}
            <Card className="border-primary/25 bg-primary-light/20 py-4 px-5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-sm font-bold text-text-primary">
                  Disponibilidade Cruzada pela PCH
                </p>
                <Badge variant="info">Semestre {activeSemester || activePse?.edition || "---"}</Badge>
              </div>
              {myPchMatchedSessions.length > 0 ? (
                <>
                  <p className="text-xs text-text-secondary">
                    Dias e horários das dinâmicas em aberto em que você possui horário livre na PCH:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {myPchMatchedSessions.map((matched) => (
                      <button
                        key={matched.id}
                        type="button"
                        onClick={() => handleOpenSessionDetails(matched)}
                        className="rounded-full border border-primary/30 bg-white px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary-light/40 transition-colors cursor-pointer"
                      >
                        {matched.date} • {matched.time} ({matched.location || matched.local || "Sala a definir"})
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-text-secondary">
                  Nenhuma dinâmica em aberto coincide com a sua PCH neste semestre. Caso possa apoiar, confirme sua participação nos cards abaixo.
                </p>
              )}
            </Card>

            {/* Barra de alternância entre Calendário Semanal (padrão) e Lista de Cards */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-text-primary">Sessões da Dinâmica em Grupo</h3>
                <p className="text-xs text-text-secondary">
                  Alterne entre o calendário semanal em tempo real e a lista detalhada de cards.
                </p>
              </div>
              <DynamicViewModeToggle viewMode={sessionsViewMode} onChange={setSessionsViewMode} />
            </div>

            {sessionsViewMode === "calendario" ? (
              <DynamicCalendarGrid
                mode="staff"
                sessions={sessions}
                currentUserId={user?.id}
                currentUserRole={user?.role}
                myPchSlots={safeMyPchSlots}
                eligibleEvaluators={eligibleEvaluators}
                pchByUserMap={pchByUserMap}
                canManage={canManage}
                evaluatorActionLoadingId={evaluatorActionLoadingId}
                onJoinAsEvaluator={handleJoinAsEvaluator}
                onLeaveAsEvaluator={handleLeaveAsEvaluator}
                onOpenSessionDetails={handleOpenSessionDetails}
                onEditSession={(session) => {
                  setEditingSession(session);
                  setIsModalOpen(true);
                }}
                onEnterSession={(sessionId) => navigate(`/admin/dinamicas/${sessionId}/execucao`)}
              />
            ) : sessions.length === 0 ? (
              <Card className="p-6">
                <p className="text-sm text-text-secondary text-center">
                  Nenhuma sessão de dinâmica criada para esta edição ainda.
                </p>
              </Card>
            ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sessions.map((session) => {
              const sessionSlots = getSessionPchSlotIds(session);
              const isMyPchMatch = sessionSlots.some((slot) => safeMyPchSlots.includes(slot));
              const isSessionLeader = Boolean(user?.id && session.liderBancaId === user.id);
              const isVolunteerConfirmed = Boolean(
                session.myEvalAtt && (session.myEvalAtt.confirmadoPrevia === true || session.myEvalAtt.presente === true)
              );
              const isAlreadyPresent = session.myEvalAtt?.presente === true;
              const isConcluded = session.status === "concluida";

              // Cruzamento nominal e numérico da banca nesta sessão via PCH + confirmações prévias
              const pchMatchedIds = new Set();
              const pchFreeEvaluators = eligibleEvaluators.filter((ev) => {
                const slots = pchByUserMap[ev.id] || [];
                const matched = sessionSlots.some((slot) => slots.includes(slot));
                if (matched) pchMatchedIds.add(ev.id);
                return matched;
              });
              const evalList = Array.isArray(session.evalAttList) ? session.evalAttList : [];
              const confirmedPchCount = evalList.filter((e) => pchMatchedIds.has(e.userId)).length;
              const confirmedExtraCount = evalList.filter((e) => !pchMatchedIds.has(e.userId)).length;

              // Qualquer avaliador apto (com ou sem PCH) pode confirmar participação prévia antes da dinâmica
              const canToggleInterest = Boolean(
                user?.id && user?.role !== ROLES.TRAINEE && !isConcluded && !isSessionLeader && !isAlreadyPresent
              );

              return (
              <Card
                key={session.id}
                className="min-w-0 overflow-hidden flex flex-col justify-between gap-4 p-4 sm:p-5 border-border/80 hover:border-primary/40 transition-all duration-200"
              >
                <div className="flex flex-col gap-3 min-w-0">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <Badge
                      className="shrink-0"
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
                    <span
                      className="text-xs font-bold text-text-secondary truncate min-w-0 text-right"
                      title={`#Sessão ${session.id}`}
                    >
                      #Sessão {session.id}
                    </span>
                  </div>

                  {/* Selos de vínculo do avaliador logado com esta sessão */}
                  {(isSessionLeader || isMyPchMatch || isVolunteerConfirmed) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isSessionLeader && <Badge variant="primary">Líder da Sessão</Badge>}
                      {!isSessionLeader && isMyPchMatch && <Badge variant="info">Seu horário na PCH</Badge>}
                      {!isSessionLeader && isAlreadyPresent && (
                        <Badge variant="success">Presença confirmada</Badge>
                      )}
                      {!isSessionLeader && !isAlreadyPresent && isVolunteerConfirmed && (
                        <Badge variant="success">Pré-confirmado</Badge>
                      )}
                    </div>
                  )}

                  <div className="min-w-0">
                    <h3 className="font-bold text-text-primary text-base truncate">{session.title}</h3>
                    <p className="text-xs text-text-secondary mt-1">{session.date} • {session.time}</p>
                    <p className="text-xs text-text-secondary mt-0.5 truncate">📍 {session.location}</p>
                  </div>

                  <div className="rounded-xl bg-background p-3 border border-border/60 text-xs space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-text-secondary shrink-0">Candidatos inscritos:</span>
                      <span className="font-bold text-text-primary text-right">
                        {session.totalCandidates ?? 0}/{session.maxLimit ?? session.maxVagas ?? session.availableSeats ?? 10}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-text-secondary shrink-0">Líder da Banca:</span>
                      <span className="font-bold text-text-primary text-right truncate min-w-0">
                        {session.liderBancaName || (session.evaluators ? session.evaluators.join(", ") : session.instructor || "A definir na sala")}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-text-secondary shrink-0">Banca livre na PCH:</span>
                      <span className="font-bold text-text-primary text-right">
                        {pchFreeEvaluators.length} avaliador(es)
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-text-secondary shrink-0">Avaliadores pré-confirmados:</span>
                      <span className="font-bold text-text-primary text-right">
                        {evalList.length > 0 && confirmedExtraCount > 0
                          ? `${evalList.length} (${confirmedPchCount} PCH • ${confirmedExtraCount} fora)`
                          : evalList.length}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-3 border-t border-border/60">
                  {canToggleInterest && !isVolunteerConfirmed && (
                    <Button
                      variant="secondary"
                      className="w-full text-xs !min-h-[38px] !py-2 !px-3"
                      disabled={evaluatorActionLoadingId === session.id}
                      onClick={() => handleJoinAsEvaluator(session.id)}
                    >
                      {evaluatorActionLoadingId === session.id ? "Salvando..." : "Confirmar participação"}
                    </Button>
                  )}

                  {canToggleInterest && isVolunteerConfirmed && !isAlreadyPresent && (
                    <Button
                      variant="ghost"
                      className="w-full text-xs !min-h-[38px] !py-2 !px-3 border border-border/80"
                      disabled={evaluatorActionLoadingId === session.id}
                      onClick={() => handleLeaveAsEvaluator(session.id)}
                    >
                      {evaluatorActionLoadingId === session.id ? "Removendo..." : "Cancelar confirmação"}
                    </Button>
                  )}

                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      className="flex-1 text-xs !min-h-[38px] !py-2 !px-3 whitespace-nowrap"
                      onClick={() => handleOpenSessionDetails(session)}
                    >
                      Detalhes
                    </Button>
                    {canManage && (
                      <Button
                        variant="secondary"
                        disabled={session.status === "concluida"}
                        title={
                          session.status === "concluida"
                            ? "Sessões concluídas não podem ser editadas"
                            : "Editar informações da sessão"
                        }
                        className="flex-1 text-xs !min-h-[38px] !py-2 !px-3 whitespace-nowrap"
                        onClick={() => {
                          setEditingSession(session);
                          setIsModalOpen(true);
                        }}
                      >
                        Editar
                      </Button>
                    )}
                  </div>

                  <Button
                    variant="primary"
                    className="w-full text-xs !min-h-[40px] !py-2 !px-4 whitespace-nowrap"
                    onClick={() => navigate(`/admin/dinamicas/${session.id}/execucao`)}
                  >
                    {session.status === "em_andamento" ? "Acessar Sessão Ao Vivo ➔" : "Iniciar / Ver Sessão ➔"}
                  </Button>
                </div>
              </Card>
              );
            })}
            </div>
            )}
          </div>
          );
        })()}

        {/* CONTEÚDO DA ABA: CRUD DE CRITÉRIOS DA DINÂMICA EM GRUPO (ESCALA NUMÉRICA 0 A 5) */}
        {activeTab === "criterios" && canManage && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold text-text-primary">
                    Critérios da Ficha de Avaliação Individual
                  </h3>
                  <Badge variant="info">Escala numérica: 0 a 5</Badge>
                </div>
                <p className="text-xs text-text-secondary mt-0.5">
                  Estes critérios são exibidos para todos os avaliadores na execução ao vivo da Dinâmica em Grupo. A média final do candidato é calculada automaticamente entre os critérios ativos.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={savingCriterion}
                  className="text-xs !min-h-[38px] !py-1.5 !px-3"
                  onClick={handleRestoreDefaultCriteria}
                >
                  ↺ Restaurar Padrões
                </Button>
                {!isCriterionFormOpen && (
                  <Button
                    type="button"
                    variant="primary"
                    className="flex items-center gap-1.5"
                    onClick={handleOpenNewCriterion}
                  >
                    <PlusIcon />
                    <span>Novo Critério</span>
                  </Button>
                )}
              </div>
            </div>

            {/* Formulário de Criar / Editar Critério */}
            {isCriterionFormOpen && (
              <Card className="border-primary/40 bg-primary-light/10 p-5 animate-fade-in">
                <form onSubmit={handleSaveCriterion} className="flex flex-col gap-4">
                  <h4 className="font-bold text-primary text-base">
                    {editingCriterionId ? "Editar Critério de Avaliação" : "Novo Critério de Avaliação"}
                  </h4>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
                        Nome do Critério *
                      </label>
                      <Input
                        value={criterionTitle}
                        onChange={(e) => setCriterionTitle(e.target.value)}
                        placeholder="Ex: Comunicação e Oratória"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
                        Nota Inicial Sugerida (0 a 5)
                      </label>
                      <Input
                        type="number"
                        min="0"
                        max="5"
                        step="1"
                        value={criterionDefaultScore}
                        onChange={(e) => setCriterionDefaultScore(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
                      Descrição Curta / Orientação para a Banca
                    </label>
                    <Input
                      value={criterionDescription}
                      onChange={(e) => setCriterionDescription(e.target.value)}
                      placeholder="Ex: Clareza ao expressar ideias e ouvir outros."
                    />
                  </div>

                  <div className="flex justify-end gap-2 border-t border-border/60 pt-3 mt-1">
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={savingCriterion}
                      onClick={() => {
                        setIsCriterionFormOpen(false);
                        setEditingCriterionId(null);
                      }}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" variant="primary" disabled={savingCriterion}>
                      {savingCriterion
                        ? "Salvando..."
                        : editingCriterionId
                          ? "Salvar Alterações"
                          : "Cadastrar Critério"}
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            {/* Lista de Critérios Ativos (Pré-visualização fiel à Ficha de Avaliação) */}
            <div className="space-y-3">
              {criteria.map((item, index) => (
                <Card
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 hover:border-primary/40 transition-all duration-200"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-light font-bold text-xs text-primary mt-0.5">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-text-primary">{item.title}</p>
                        <Badge variant="secondary" className="!text-[10px]">
                          Nota 0–5 (padrão: {item.defaultScore ?? 4})
                        </Badge>
                      </div>
                      {item.description ? (
                        <p className="text-xs text-text-secondary mt-0.5">{item.description}</p>
                      ) : (
                        <p className="text-xs text-text-muted italic mt-0.5">Sem descrição complementar</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={index === 0 || savingCriterion}
                      title="Mover para cima"
                      className="text-xs !py-1 !px-2 !min-h-0"
                      onClick={() => handleMoveCriterion(index, -1)}
                    >
                      ↑
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={index === criteria.length - 1 || savingCriterion}
                      title="Mover para baixo"
                      className="text-xs !py-1 !px-2 !min-h-0"
                      onClick={() => handleMoveCriterion(index, 1)}
                    >
                      ↓
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={savingCriterion}
                      className="text-xs !py-1 !px-2.5 !min-h-0"
                      onClick={() => handleStartEditCriterion(item)}
                    >
                      Editar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={criteria.length <= 1 || savingCriterion}
                      title={
                        criteria.length <= 1
                          ? "A ficha precisa ter pelo menos 1 critério ativo"
                          : "Excluir critério"
                      }
                      className="text-xs !py-1 !px-2.5 !min-h-0 text-danger hover:bg-danger-light"
                      onClick={() => handleDeleteCriterion(item)}
                    >
                      Excluir
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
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

            {pendingCount > 0 ? (
              <div className="space-y-4">
                {reschedules.filter((req) => req.status === "pendente").map((req) => {
                  const targetSess = sessions.find((s) => s.id === req.requestedSlotId);
                  const isTargetConcluded = targetSess?.status === "concluida";
                  const tMax = Number(
                    targetSess?.maxLimit ?? targetSess?.maxVagas ?? targetSess?.availableSeats ?? 10
                  );
                  const tEnrolled = Number(targetSess?.totalCandidates ?? 0);
                  const isTargetFullNow = Boolean(
                    targetSess && !isTargetConcluded && tEnrolled >= tMax
                  );

                  return (
                  <div
                    key={req.id}
                    className={`flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-4 rounded-2xl border ${
                      isTargetFullNow
                        ? "border-warning/60 bg-warning-light/15"
                        : "border-border/70 bg-background/50"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-text-primary text-base">{req.candidateName}</span>
                        {req.motivoFalta && <Badge variant="danger">Falta na Dinâmica</Badge>}
                        {isTargetConcluded && (
                          <Badge variant="warning">Sessão Solicitada já Encerrada</Badge>
                        )}
                        {isTargetFullNow && (
                          <Badge variant="warning">
                            Dia Lotado ({tEnrolled}/{tMax} vagas)
                          </Badge>
                        )}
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
                        <span className="font-bold text-danger">Data Atual:</span> {req.currentSlot} ➔{" "}
                        <span className="font-bold text-success">Nova Data Solicitada:</span> {req.requestedSlot}
                      </p>

                      {isTargetFullNow && (
                        <p className="text-[11px] font-semibold text-warning-dark">
                          Esta dinâmica já está com as vagas cheias ({tEnrolled}/{tMax}). Ao aceitar, você poderá abrir +1 vaga extra para comportar este trainee.
                        </p>
                      )}

                      <p className="text-xs text-text-primary font-medium mt-1 bg-white p-2.5 rounded-xl border border-border/60">
                        <span className="font-bold">Justificativa:</span> {req.justificativa}
                      </p>
                    </div>

                    {req.status === "pendente" && canManage ? (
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
                          disabled={isTargetConcluded}
                          title={
                            isTargetConcluded
                              ? "A sessão solicitada já foi encerrada. Recuse o pedido."
                              : isTargetFullNow
                                ? "Sessão lotada — clique para confirmar abertura de +1 vaga extra"
                                : ""
                          }
                          className="text-xs px-3"
                        >
                          {isTargetFullNow ? "Aceitar (+1 Vaga)" : "Aceitar Remarcação"}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-text-secondary">
                <p className="text-base font-semibold">Nenhuma solicitação de remarcação pendente.</p>
              </div>
            )}
          </Card>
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
                    {dynamicApplicants.length === 0
                      ? "Nenhum trainee está na etapa de Dinâmica no momento."
                      : isGateUnlocked
                        ? "✨ Todos os trainees desta etapa foram avaliados e processados!"
                        : `Aguardando decisão para ${pendingApprovalCount} trainee(s) nesta etapa`}
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {dynamicApplicants.length === 0
                      ? "Avance os candidatos aprovados da Etapa de Inscrição através do Painel Admin para que apareçam aqui."
                      : isGateUnlocked
                        ? "O Admin pode agora avançar com segurança para a Etapa 3 (Entrevistas Individuais)."
                        : "Para liberar a transição de etapa, defina o status (Aprovado, Reprovado ou Desistiu) de cada candidato."}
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
                    ? (user?.role === ROLES.ADMIN ? "Avançar para Etapa 3 (Entrevistas) ➔" : "✅ Gate Liberado (Aguardando Admin)")
                    : "🔒 Transição Bloqueada"}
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
                    {team === "Todos" ? "Todos" : getPseTeamOptionLabel(team)}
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
                      min-w-0 overflow-hidden flex flex-col justify-between gap-4 p-4 sm:p-5 transition-all duration-200
                      ${applicant.status === "aprovado" ? "hover:border-success/50" : ""}
                      ${applicant.status === "reprovado" ? "opacity-80 hover:border-error/40" : ""}
                      ${applicant.status === "desistiu" ? "opacity-60 bg-surface-muted/50" : ""}
                      ${applicant.status === "pendente" ? "border-warning/40 hover:border-warning" : ""}
                      ${applicant.hasMissed && applicant.status === "pendente" ? "border-2 !border-warning bg-warning-light/15 ring-2 ring-warning/30" : ""}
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

                    {/* DIDÁTICO: Observação Exclusiva da Gestão/Admin */}
                    <div className="rounded-xl border border-border/70 bg-background/80 p-3">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-text-secondary mb-1.5">
                        Observação Interna da Gestão (Visível apenas para Gestores/Admins):
                      </label>
                      <Input
                        placeholder="Ex: Candidato forte para a WolfByte. Acompanhar no Case."
                        value={applicant.managerNote || ""}
                        onChange={(e) => handleManagerNoteChange(applicant.id, e.target.value)}
                        className="bg-white text-xs !min-h-[42px] !py-2"
                      />
                    </div>

                    {/* Botões de Ação de Aprovação + Ver Pareceres da Banca */}
                    <div className="flex flex-col gap-2.5 border-t border-border/60 pt-3">
                        {/* DIDÁTICO: Histórico de faltas computadas em sessões anteriores */}
                        {applicant.missedHistory && applicant.missedHistory.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {applicant.missedHistory.map((m, idx) => (
                              <span
                                key={`${m.sessionId || idx}`}
                                className="text-[11px] font-semibold text-danger bg-danger-light/40 px-2 py-0.5 rounded-lg border border-danger/30"
                                title={m.justificativa ? `Justificativa: ${m.justificativa}` : "Ausência computada"}
                              >
                                Falta registrada em: {m.sessionDate || m.sessionTitle}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Linha 1: Pareceres, média e status da sessão sem quebrar em coluna */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Button
                              variant="ghost"
                              className="text-xs !py-1.5 !px-2.5 !min-h-0 whitespace-nowrap text-primary font-bold hover:underline"
                              onClick={() => setSelectedApplicantForDetails(applicant)}
                            >
                              🔍 Ver Pareceres da Banca ({applicant.evaluations?.length || 0})
                            </Button>
                            {applicant.evaluations && applicant.evaluations.length > 0 && (
                              <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-300 whitespace-nowrap">
                                Média: {(
                                  applicant.evaluations.reduce((acc, ev) => acc + (ev.notaFinal || 0), 0) /
                                  applicant.evaluations.length
                                ).toFixed(1)}
                              </span>
                            )}
                          </div>

                          {/* DIDÁTICO: Aviso discreto se a dinâmica ainda não foi concluída */}
                          {!applicant.canBeEvaluated && !applicant.hasMissed && !applicant.hasAdvanced && (
                            <span className="text-[11px] font-semibold text-text-muted bg-surface-muted px-2.5 py-1 rounded-lg border border-border/60 whitespace-nowrap">
                              {applicant.sessionInfo ? `Agendado (${applicant.sessionInfo.sessionDate || applicant.sessionInfo.sessionTitle})` : "Sem dinâmica agendada"}
                            </span>
                          )}

                          {/* DIDÁTICO: Aviso se o candidato constou como ausente */}
                          {applicant.hasMissed && applicant.status === "pendente" && (
                            <span className="text-[11px] font-semibold text-danger bg-danger-light px-2.5 py-1 rounded-lg border border-danger/40 whitespace-nowrap">
                              Ausente na sessão
                            </span>
                          )}
                        </div>

                        {/* Linha 2: Ações de aprovação com quebra automática para telas estreitas */}
                        <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-border/40">
                          {/* Botão Aprovar: liberado apenas após conclusão da dinâmica com presença */}
                          {applicant.status !== "aprovado" && (
                            <Button
                              variant="ghost"
                              disabled={!applicant.canBeEvaluated}
                              className={`text-xs !py-1.5 !px-3 !min-h-0 whitespace-nowrap font-bold ${
                                applicant.canBeEvaluated
                                  ? "text-success hover:bg-success-light"
                                  : "opacity-40 cursor-not-allowed text-text-muted"
                              }`}
                              onClick={() => handleApplicantStatusChange(applicant.id, "aprovado")}
                              title={!applicant.canBeEvaluated ? "Aguarde a finalização oficial da dinâmica pela banca para aprovar." : ""}
                            >
                              Aprovar
                            </Button>
                          )}

                          {/* Botão Reprovar: liberado se avaliado OU se faltou à sessão encerrada */}
                          {applicant.status !== "reprovado" && (
                            <Button
                              variant="ghost"
                              disabled={!applicant.canBeEvaluated && !applicant.hasMissed}
                              className={`text-xs !py-1.5 !px-3 !min-h-0 whitespace-nowrap font-bold ${
                                applicant.canBeEvaluated || applicant.hasMissed
                                  ? "text-error hover:bg-danger-light"
                                  : "opacity-40 cursor-not-allowed text-text-muted"
                              }`}
                              onClick={() => handleApplicantStatusChange(applicant.id, "reprovado")}
                              title={!applicant.canBeEvaluated && !applicant.hasMissed ? "Aguarde a finalização oficial da dinâmica para reprovar." : ""}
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
                selectedApplicantForDetails.evaluations.map((ev, index) => {
                  const breakdown = extractDynamicEvaluationBreakdown(ev);
                  return (
                  <Card key={index} className="flex flex-col gap-2 p-3 bg-background border-border/80">
                    <div className="flex items-center justify-between border-b border-border/50 pb-2">
                      <span className="font-bold text-text-primary">👤 Avaliador: {ev.evaluator}</span>
                      <span className="text-[11px] font-bold text-primary bg-primary-light px-2 py-0.5 rounded-full">
                        Média: {breakdown.average.toFixed(1)} / 5.0
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-white p-2 rounded-lg border border-border/50">
                      {breakdown.items.map((item) => (
                        <span key={item.id}>
                          {item.title}: <strong className="text-primary">{item.score}/5</strong>
                        </span>
                      ))}
                    </div>
                    {ev.parecer ? (
                      <p className="text-xs text-text-secondary italic mt-1 bg-white p-2 rounded-lg border border-border/50">
                        "{ev.parecer}"
                      </p>
                    ) : (
                      <p className="text-xs text-text-muted italic mt-1 bg-white p-2 rounded-lg border border-border/50">
                        Sem parecer descritivo preenchido.
                      </p>
                    )}
                  </Card>
                  );
                })
              ) : (
                <Card className="py-6 text-center text-text-secondary">
                  <p className="text-sm font-semibold">Nenhum parecer preenchido para este candidato ainda.</p>
                </Card>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Modal de Criação / Edição de Dinâmica */}
      <CreateDynamicModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingSession(null);
        }}
        editingSession={editingSession}
        onCreate={handleCreateSession}
        onUpdate={handleUpdateSession}
        onDelete={handleDeleteSession}
        existingSessions={sessions}
        rooms={rooms}
        heatmapCandidates={dynamicApplicants.filter(
          (a) =>
            a.etapaAtual === 'dinamica' &&
            !['reprovado', 'desistiu'].includes(a.status)
        )}
        coverageSummary={(() => {
          const activeList = dynamicApplicants.filter(
            (a) =>
              a.etapaAtual === 'dinamica' &&
              !['reprovado', 'desistiu'].includes(a.status)
          );
          const needed = activeList.length;
          const missedPending = activeList.filter((a) => a.hasMissed).length;
          const totalSeats = sessions.reduce(
            (sum, s) => sum + Number(s.maxLimit ?? s.maxVagas ?? s.availableSeats ?? 10),
            0
          );
          return {
            needed,
            totalSeats,
            missedPending,
            deficit: Math.max(0, needed - totalSeats),
          };
        })()}
        pseEdition={activePse?.edition ? String(activePse.edition) : ''}
        eligibleEvaluators={eligibleEvaluators}
        pchByUserMap={pchByUserMap}
      />

      {/* Modal de Confirmação: Sessão Lotada -> Pergunta ao Gestor se deseja abrir +1 Vaga */}
      <Modal
        open={Boolean(fullSessionPrompt)}
        onClose={() => {
          if (!approvingFullReschedule) setFullSessionPrompt(null);
        }}
        title="Sessão Lotada — Abrir +1 Vaga?"
      >
        {fullSessionPrompt && (
          <div className="flex flex-col gap-4 text-sm text-text-primary">
            <p className="leading-relaxed">
              A dinâmica de <strong className="text-primary">{fullSessionPrompt.sessionDate}</strong>{" "}
              solicitada por <strong>{fullSessionPrompt.req.candidateName}</strong> já está com as
              vagas preenchidas (
              <strong>
                {fullSessionPrompt.activeEnrolled}/{fullSessionPrompt.maxLimit} vagas
              </strong>
              ).
            </p>

            <div className="rounded-xl border border-warning/50 bg-warning-light/30 p-3.5 text-xs leading-relaxed">
              Deseja aumentar o limite desta sessão em <strong>+1 vaga</strong> (de{" "}
              <strong>{fullSessionPrompt.maxLimit}</strong> para{" "}
              <strong>{Math.max(fullSessionPrompt.maxLimit + 1, fullSessionPrompt.activeEnrolled + 1)}</strong>{" "}
              vagas) para comportar este trainee e aprovar a remarcação?
            </div>

            {fullSessionPrompt.req.justificativa && (
              <div className="rounded-xl border border-border/70 bg-background p-3 text-xs">
                <span className="font-bold text-text-secondary">Justificativa do trainee:</span>{" "}
                &ldquo;{fullSessionPrompt.req.justificativa}&rdquo;
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-3">
              <Button
                type="button"
                variant="ghost"
                disabled={approvingFullReschedule}
                onClick={() => setFullSessionPrompt(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={approvingFullReschedule}
                onClick={async () => {
                  const targetReq = fullSessionPrompt.req;
                  setFullSessionPrompt(null);
                  await handleRejectReschedule(targetReq);
                }}
              >
                Recusar Pedido
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={approvingFullReschedule}
                onClick={async () => {
                  setApprovingFullReschedule(true);
                  try {
                    await handleAcceptReschedule(fullSessionPrompt.req, { expandSeat: true });
                  } finally {
                    setApprovingFullReschedule(false);
                  }
                }}
              >
                {approvingFullReschedule
                  ? "Aumentando vaga..."
                  : "Sim, aumentar +1 vaga e aprovar"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal de Detalhes da Dinâmica: lista nominal de Avaliadores (PCH + fora da PCH) e Trainees */}
      {(() => {
        const detailsSession = sessions.find((s) => s.id === selectedSessionIdForDetails) || null;
        if (!detailsSession) return null;

        const sessionSlots = getSessionPchSlotIds(detailsSession);
        const evalAttList = Array.isArray(detailsSession.evalAttList) ? detailsSession.evalAttList : [];
        const evalAttById = {};
        evalAttList.forEach((item) => {
          const uid = item.userId || item.id;
          if (uid) evalAttById[uid] = item;
        });

        const evaluatorProfileById = {};
        eligibleEvaluators.forEach((ev) => {
          evaluatorProfileById[ev.id] = ev;
        });

        // Grupo 1: Avaliadores sincronizados pela PCH (Confirmado vs Em aguardo)
        const pchMatchedIds = new Set();
        const pchEvaluatorsList = eligibleEvaluators
          .filter((ev) => {
            const slots = pchByUserMap[ev.id] || [];
            const matched = sessionSlots.some((slot) => slots.includes(slot));
            if (matched) pchMatchedIds.add(ev.id);
            return matched;
          })
          .map((ev) => {
            const att = evalAttById[ev.id];
            const isConfirmed = Boolean(att && (att.confirmadoPrevia || att.presente));
            return {
              ...ev,
              isConfirmed,
              isPresent: Boolean(att?.presente),
              isLeader: detailsSession.liderBancaId === ev.id,
            };
          })
          .sort((a, b) => {
            if (a.isConfirmed !== b.isConfirmed) return a.isConfirmed ? -1 : 1;
            return a.name.localeCompare(b.name);
          });

        // Grupo 2: Avaliadores que confirmaram participação sem fazer parte da sincronização pela PCH
        const extraConfirmedList = evalAttList
          .filter((att) => !pchMatchedIds.has(att.userId || att.id) && (att.confirmadoPrevia || att.presente))
          .map((att) => {
            const uid = att.userId || att.id;
            const profile = evaluatorProfileById[uid];
            const fallbackName =
              uid === user?.id
                ? (user?.name || "Avaliador")
                : (uid === detailsSession.liderBancaId && detailsSession.liderBancaName) || "Avaliador";
            const initials = profile?.initials || fallbackName.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
            return {
              id: uid,
              name: profile?.name || fallbackName,
              initials,
              team: profile?.team || "Ramo IEEE",
              isPresent: Boolean(att.presente),
              isLeader: detailsSession.liderBancaId === uid,
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name));

        // Lista da Aba 2: Trainees com 3 status (Confirmado, Presente ou Falta)
        const applicantByUserId = {};
        dynamicApplicants.forEach((app) => {
          if (app.userId) applicantByUserId[app.userId] = app;
        });

        const isCallDone = Boolean(detailsSession.attendanceFinalized || detailsSession.status === "concluida");
        const detailsTrainees = (detailsSession.traineeAttList || [])
          .map((t) => {
            const app = applicantByUserId[t.userId];
            const extra = extraTraineeProfiles[t.userId];
            const name = app?.name || extra?.name || "Candidato";
            const initials = app?.initials || extra?.initials || name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
            const team = app?.team || extra?.team || "Ramo IEEE";

            let statusLabel = "Confirmado";
            let statusVariant = "info";
            if (isCallDone) {
              if (t.presente) {
                statusLabel = "Presente";
                statusVariant = "success";
              } else {
                statusLabel = "Falta";
                statusVariant = "error";
              }
            }

            return {
              id: t.userId,
              name,
              initials,
              team,
              statusLabel,
              statusVariant,
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name));

        const totalEvaluatorsShown = pchEvaluatorsList.length + extraConfirmedList.length;
        const confirmedPchCount = pchEvaluatorsList.filter((e) => e.isConfirmed).length;

        return (
          <Modal
            open={Boolean(detailsSession)}
            onClose={() => setSelectedSessionIdForDetails(null)}
            title={`Detalhes — ${detailsSession.title || `Dinâmica ${detailsSession.date}`}`}
            className="max-w-2xl"
          >
            <div className="flex flex-col gap-4 text-xs text-text-primary">
              {/* Resumo rápido da sessão */}
              <div className="rounded-xl border border-border/70 bg-background p-3.5 space-y-1">
                <p className="font-bold text-text-primary">
                  {detailsSession.date} • {detailsSession.time} • {detailsSession.location || detailsSession.local || "Sala a definir"}
                </p>
                <p className="text-text-secondary">
                  Líder da Banca:{" "}
                  <strong className="text-text-primary">
                    {detailsSession.liderBancaName || "A definir na sala"}
                  </strong>
                </p>
              </div>

              {/* Abas do modal: Avaliadores e Trainees */}
              <div className="flex items-center gap-2 border-b border-border/60 pb-2.5">
                <button
                  type="button"
                  onClick={() => setDetailsModalTab("evaluators")}
                  className={`rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                    detailsModalTab === "evaluators"
                      ? "bg-primary text-white shadow-xs"
                      : "bg-surface-muted text-text-secondary hover:bg-border/60"
                  }`}
                >
                  <span>Avaliadores</span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px]">
                    {totalEvaluatorsShown}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setDetailsModalTab("trainees")}
                  className={`rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                    detailsModalTab === "trainees"
                      ? "bg-primary text-white shadow-xs"
                      : "bg-surface-muted text-text-secondary hover:bg-border/60"
                  }`}
                >
                  <span>Trainees</span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px]">
                    {detailsTrainees.length}
                  </span>
                </button>
              </div>

              {/* Aba 1: Avaliadores */}
              {detailsModalTab === "evaluators" && (
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-bold uppercase tracking-wider text-text-secondary">
                        Sincronizados pela PCH ({pchEvaluatorsList.length})
                      </h4>
                      <span className="font-semibold text-text-secondary">
                        {confirmedPchCount} confirmado(s)
                      </span>
                    </div>

                    {pchEvaluatorsList.length > 0 ? (
                      <div className="space-y-2">
                        {pchEvaluatorsList.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background px-3 py-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Avatar initials={ev.initials} size="sm" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-bold text-text-primary truncate">{ev.name}</p>
                                  {ev.isLeader && <Badge variant="primary">Líder</Badge>}
                                </div>
                                <p className="text-[11px] text-text-secondary truncate">{ev.team}</p>
                              </div>
                            </div>
                            {ev.isConfirmed ? (
                              <Badge variant="success">Confirmado</Badge>
                            ) : (
                              <Badge variant="warning">Em aguardo</Badge>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-border p-4 text-center text-text-secondary">
                        Nenhum avaliador com horário sincronizado pela PCH nesta dinâmica.
                      </div>
                    )}
                  </div>

                  {/* Grupo 2: Confirmados fora da PCH (controle visual) */}
                  <div className="space-y-2.5 pt-2 border-t border-border/60">
                    <h4 className="font-bold uppercase tracking-wider text-text-secondary">
                      Confirmados fora da PCH ({extraConfirmedList.length})
                    </h4>

                    {extraConfirmedList.length > 0 ? (
                      <div className="space-y-2">
                        {extraConfirmedList.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background px-3 py-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Avatar initials={ev.initials} size="sm" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-bold text-text-primary truncate">{ev.name}</p>
                                  {ev.isLeader && <Badge variant="primary">Líder</Badge>}
                                </div>
                                <p className="text-[11px] text-text-secondary truncate">{ev.team}</p>
                              </div>
                            </div>
                            <Badge variant="success">Confirmado</Badge>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-border p-4 text-center text-text-secondary">
                        Nenhum avaliador fora da PCH confirmou participação nesta sessão.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Aba 2: Trainees */}
              {detailsModalTab === "trainees" && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold uppercase tracking-wider text-text-secondary">
                      Trainees nesta sessão ({detailsTrainees.length}/{detailsSession.maxLimit ?? detailsSession.maxVagas ?? detailsSession.availableSeats ?? 10})
                    </h4>
                  </div>

                  {detailsTrainees.length > 0 ? (
                    <div className="space-y-2">
                      {detailsTrainees.map((tr) => (
                        <div
                          key={tr.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background px-3 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar initials={tr.initials} size="sm" />
                            <div className="min-w-0">
                              <p className="font-bold text-text-primary truncate">{tr.name}</p>
                              <p className="text-[11px] text-text-secondary truncate">{getPseTeamOptionLabel(tr.team)}</p>
                            </div>
                          </div>
                          <Badge variant={tr.statusVariant}>{tr.statusLabel}</Badge>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-border p-4 text-center text-text-secondary">
                      Nenhum trainee inscrito nesta dinâmica ainda.
                    </div>
                  )}
                </div>
              )}
            </div>
          </Modal>
        );
      })()}


      <BottomNavigation items={navigationItems} />
    </main>
  );
}
