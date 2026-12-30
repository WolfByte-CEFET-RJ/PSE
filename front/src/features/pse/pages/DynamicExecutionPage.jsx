import { useState, useRef, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { doc, getDoc, collection, query, where, getDocs, updateDoc, setDoc, deleteDoc, onSnapshot, arrayUnion, arrayRemove } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import {
  getAttendance,
  getDynamicCriteria,
  DEFAULT_DYNAMIC_CRITERIA,
} from "../../../app/services/dynamicService";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { Input } from "../../../components/ui/Input/Input";
import { Modal } from "../../../components/ui/Modal/Modal";
import { navigationItems } from "../../../app/config/navigation";
import { formatEquipeDisplayName, getPseTeamOptionLabel } from "../../../app/config/pseTeams";
import { isEligibleForEvaluator } from "../../../app/services/systemService";
import { listPchBySemester, getSessionPchSlotIds } from "../../../app/services/pchService";
import { notifyUser } from "../../../app/services/notificationService";
import { EvaluateCandidateModal } from "../components/EvaluateCandidateModal";
import { useAuth } from "../../../app/auth/AuthContext";
import { ROLES } from "../../../app/auth/roles";
import { filterEvaluatorsBySearch, normalizeSearchText } from "../../../app/utils/evaluatorSearch";

// DIDÁTICO: Organiza documentos de dynamic_evaluations no mapa { [candidateId]: { [evaluatorId]: evalData } }
// Mantém compatibilidade automática com eventuais documentos legados que não possuam avaliadoPor.
function groupEvaluationsByCandidate(docs) {
  const map = {};
  docs.forEach((docSnap) => {
    const ed = docSnap.data();
    if (!ed?.candidateId) return;
    const evaluatorKey = ed.avaliadoPor || docSnap.id;
    if (!map[ed.candidateId]) {
      map[ed.candidateId] = {};
    }
    map[ed.candidateId][evaluatorKey] = ed;
  });
  return map;
}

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

export function DynamicExecutionPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user, activePse, activeSemester } = useAuth();
  const currentUserId = user?.id || user?.uid;

  const [sessionInfo, setSessionInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  // Etapas da execução simplificada: 'chamada' | 'grupos' | 'concluido'
  const [currentStep, setCurrentStep] = useState("chamada");
  const [attendanceSubTab, setAttendanceSubTab] = useState("trainees");

  // Lista de Candidatos e Lista de Avaliadores da Banca
  const [candidates, setCandidates] = useState([]);
  const [evaluators, setEvaluators] = useState([]);
  const [evaluatorSearch, setEvaluatorSearch] = useState("");
  const [myLiveAttendance, setMyLiveAttendance] = useState(undefined);
  const [evaluatorToRemove, setEvaluatorToRemove] = useState(null);
  const [removingEvaluator, setRemovingEvaluator] = useState(false);

  // Líder da Banca do Dia (definido por quem clica no botão "Assumir Líder")
  const [sessionLeader, setSessionLeader] = useState(null);

  // Grupos formados
  const [groups, setGroups] = useState([
    { id: "group-a", name: "Grupo A", candidateIds: [], status: "em_andamento" },
    { id: "group-b", name: "Grupo B", candidateIds: [], status: "em_andamento" },
  ]);

  // Modal de Avaliação individual, critérios dinâmicos (0 a 5) e mapa isolado por candidato -> avaliador
  const [evaluatingCandidate, setEvaluatingCandidate] = useState(null);
  const [dynamicCriteria, setDynamicCriteria] = useState(DEFAULT_DYNAMIC_CRITERIA);
  const [evaluations, setEvaluations] = useState({});
  const [evalsPermissionError, setEvalsPermissionError] = useState(false);

  // Listener em tempo real para sincronizar a sessão entre todos os avaliadores
  useEffect(() => {
    if (!id) return;
    const unsub = onSnapshot(doc(db, 'dynamic_sessions', id), (sessionSnap) => {
      if (sessionSnap.exists()) {
        const sessionData = sessionSnap.data();
        setSessionInfo({ id: sessionSnap.id, ...sessionData });

        if (sessionData.liderBancaId) {
          setSessionLeader({
            id: sessionData.liderBancaId,
            name: sessionData.liderBancaName || "Líder da Banca",
            team: "Ramo IEEE"
          });
        } else {
          setSessionLeader(null);
        }

        if (sessionData.groups && sessionData.groups.length > 0) {
          setGroups(sessionData.groups);
        }

        if (sessionData.currentStep) {
          setCurrentStep(sessionData.currentStep);
        }

        // DIDÁTICO: Sincroniza a presença dos trainees em tempo real sem leituras extras
        // (evita sobrescrever a edição local enquanto o Líder está marcando a chamada no Passo 1).
        if (
          Array.isArray(sessionData.presentCandidateIds) &&
          (sessionData.currentStep !== 'chamada' || sessionData.liderBancaId !== currentUserId)
        ) {
          const presentCandidateSet = new Set(sessionData.presentCandidateIds);
          setCandidates((prev) =>
            prev.map((c) => ({ ...c, isPresent: presentCandidateSet.has(c.id) }))
          );
        }
      }
    });

    return () => {
      unsub();
    };
  }, [id, currentUserId]);

  // DIDÁTICO: Separa o perfil de gestão/liderança (pode listar toda a coleção da sessão via query)
  // do avaliador comum (+6m), que escuta apenas os docs determinísticos desta sessão via getDoc/onSnapshot,
  // evitando o bloqueio de list+get() do Firestore e mantendo isolamento real entre sessões.
  const isStaffOrLeaderRole = Boolean(
    user?.role === ROLES.ADMIN ||
      user?.role === ROLES.GESTOR ||
      user?.role === ROLES.LIDER
  );

  const isSessionParticipant = Boolean(
    currentUserId &&
      (
        sessionInfo?.liderBancaId === currentUserId ||
        (Array.isArray(sessionInfo?.presentEvaluatorIds) &&
          sessionInfo.presentEvaluatorIds.includes(currentUserId))
      )
  );

  const evalCandidateIdsKey = Array.from(
    new Set(
      (Array.isArray(sessionInfo?.presentCandidateIds) && sessionInfo.presentCandidateIds.length > 0
        ? sessionInfo.presentCandidateIds
        : candidates.filter((c) => c.isPresent).map((c) => c.id)
      ).filter(Boolean)
    )
  )
    .sort()
    .join(',');

  const evalEvaluatorIdsKey = Array.from(
    new Set(
      (Array.isArray(sessionInfo?.presentEvaluatorIds)
        ? [
            ...sessionInfo.presentEvaluatorIds,
            ...(sessionInfo?.liderBancaId ? [sessionInfo.liderBancaId] : []),
          ]
        : []
      ).filter(Boolean)
    )
  )
    .sort()
    .join(',');

  useEffect(() => {
    if (!id || !currentUserId) return undefined;

    if (!isStaffOrLeaderRole && !isSessionParticipant) {
      setEvaluations({});
      setEvalsPermissionError(false);
      return undefined;
    }

    if (isStaffOrLeaderRole) {
      const evalsQ = query(collection(db, 'dynamic_evaluations'), where('sessionId', '==', id));
      const unsubEvals = onSnapshot(
        evalsQ,
        (snap) => {
          setEvalsPermissionError(false);
          setEvaluations(groupEvaluationsByCandidate(snap.docs));
        },
        (err) => {
          console.warn("[DynamicExecution] Erro/bloqueio no listener em tempo real de notas:", err);
          if (err?.code === "permission-denied") {
            setEvalsPermissionError(true);
          }
        }
      );

      return () => {
        unsubEvals();
      };
    }

    // Avaliador comum (+6m) participante da sessão: assina apenas os IDs determinísticos
    // '${sessionId}_${candidateId}_${evaluatorId}' (usa regra 'get', 100% compatível com escopo por sessão)
    const candidateIds = evalCandidateIdsKey ? evalCandidateIdsKey.split(',') : [];
    const evaluatorIds = evalEvaluatorIdsKey ? evalEvaluatorIdsKey.split(',') : [];

    if (candidateIds.length === 0 || evaluatorIds.length === 0) {
      setEvaluations({});
      setEvalsPermissionError(false);
      return undefined;
    }

    const docsById = new Map();
    const unsubs = [];

    for (const cId of candidateIds) {
      for (const evId of evaluatorIds) {
        const evalDocId = `${id}_${cId}_${evId}`;
        const unsubDoc = onSnapshot(
          doc(db, 'dynamic_evaluations', evalDocId),
          (snap) => {
            setEvalsPermissionError(false);
            if (snap.exists()) {
              docsById.set(snap.id, snap);
            } else {
              docsById.delete(evalDocId);
            }
            setEvaluations(groupEvaluationsByCandidate(Array.from(docsById.values())));
          },
          (err) => {
            console.warn("[DynamicExecution] Erro/bloqueio ao ouvir nota da sessão:", evalDocId, err);
            if (err?.code === "permission-denied") {
              setEvalsPermissionError(true);
            }
          }
        );
        unsubs.push(unsubDoc);
      }
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [id, currentUserId, isStaffOrLeaderRole, isSessionParticipant, evalCandidateIdsKey, evalEvaluatorIdsKey]);

  // DIDÁTICO: Ouve em tempo real apenas o documento de presença do avaliador logado (~1 leitura).
  // Assim, se ele entrou atrasado e o Líder adicionou/confirmou presença, a tela de grupos desbloqueia sem precisar dar F5.
  useEffect(() => {
    if (!id || !currentUserId) return;
    const attRef = doc(db, "dynamic_sessions", id, "attendance", currentUserId);
    const unsubMyAtt = onSnapshot(attRef, (snap) => {
      if (!snap.exists()) {
        setMyLiveAttendance(null);
        return;
      }
      const attData = snap.data();
      setMyLiveAttendance(attData);

      if (attData?.tipo === "evaluator") {
        const isNowPresent = attData.presente === true;
        setEvaluators((prev) =>
          prev.map((e) =>
            e.id === currentUserId
              ? {
                  ...e,
                  isPresent: isNowPresent,
                  inSessionCall: e.inSessionCall || isNowPresent || Boolean(attData.confirmadoPrevia),
                  confirmadoPrevia: Boolean(attData.confirmadoPrevia ?? e.confirmadoPrevia),
                }
              : e
          )
        );
      }
    });

    return () => unsubMyAtt();
  }, [id, currentUserId]);

  // Carregar dados reais da sessão e candidatos da edição
  useEffect(() => {
    const fetchSessionData = async () => {
      try {
        if (!activePse) return;
        // Buscar dados da sessão inicial
        const sessionSnap = await getDoc(doc(db, 'dynamic_sessions', id));
        let sessionData = {};
        if (sessionSnap.exists()) {
          sessionData = sessionSnap.data();
          setSessionInfo({ id: sessionSnap.id, ...sessionData });

          if (sessionData.liderBancaId) {
            setSessionLeader({
              id: sessionData.liderBancaId,
              name: sessionData.liderBancaName || "Líder da Banca",
              team: "Ramo IEEE"
            });
          }

          if (sessionData.groups && sessionData.groups.length > 0) {
            setGroups(sessionData.groups);
          }

          if (sessionData.currentStep) {
            setCurrentStep(sessionData.currentStep);
          }
        }

        // Buscar dados de presença já salvos em attendance
        const allAttSnap = await getDocs(collection(db, `dynamic_sessions/${id}/attendance`));
        const attendanceMap = {};
        allAttSnap.docs.forEach(d => {
          attendanceMap[d.id] = d.data();
        });

        // Buscar candidatos que agendaram para esta sessão
        const attendanceQ = query(collection(db, `dynamic_sessions/${id}/attendance`), where('tipo', '==', 'trainee'));
        const attSnap = await getDocs(attendanceQ);

        const candidatesData = await Promise.all(
          attSnap.docs.filter(d => d.data().statusRemarcacao !== 'remarcado').map(async (attDoc) => {
            const att = attDoc.data();
            let perfil = {};
            let application = {};
            let applicationId = null;

            try {
              const userSnap = await getDoc(doc(db, 'users', att.userId));
              if (userSnap.exists()) perfil = userSnap.data();

              // Buscar a aplicação para pegar a equipeDesejada
              const appsQ = query(collection(db, 'applications'), where('userId', '==', att.userId), where('edition', '==', String(activePse.edition)));
              const appsSnap = await getDocs(appsQ);
              if (!appsSnap.empty) {
                applicationId = appsSnap.docs[0].id;
                application = appsSnap.docs[0].data();
              }
            } catch (e) { /* ignore */ }

            const nome = perfil.nome ?? 'Sem nome';
            const initials = nome.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

            // Respeita a presença sincronizada na sessão ou salva em attendance
            const hasSavedPresentList =
              Array.isArray(sessionData.presentCandidateIds) && sessionData.attendanceFinalized;
            const isPresentSaved = hasSavedPresentList
              ? sessionData.presentCandidateIds.includes(att.userId)
              : attendanceMap[att.userId]
                ? attendanceMap[att.userId].presente !== false
                : true;

            return {
              id: att.userId, // Usando userId como id do candidato para avaliações
              applicationId,
              name: nome,
              email: perfil.email ?? '---',
              team: application.equipeDesejada ?? '---',
              matricula: perfil.matricula ?? '---',
              pcd: Boolean(perfil.pcd),
              neurodivergente: perfil.neurodivergente ?? 'nao',
              initials,
              isPresent: isPresentSaved,
            };
          })
        );
        setCandidates(candidatesData);

        // Buscar avaliadores aptos (Admin, Gestor, Líder, Avaliador e Membros pós-carência +6m)
        // e cruzar com a PCH do semestre para pré-montar apenas a chamada enxuta desta sessão
        const evalQ = query(
          collection(db, 'users'),
          where('cargo', 'in', ['gestor', 'avaliador', 'admin', 'lider', 'membro'])
        );
        const targetSemester = activeSemester || activePse?.edition;
        const [evalSnap, pchByUserMap, loadedCriteria] = await Promise.all([
          getDocs(evalQ),
          targetSemester ? listPchBySemester(targetSemester).catch(() => ({})) : Promise.resolve({}),
          getDynamicCriteria().catch(() => DEFAULT_DYNAMIC_CRITERIA),
        ]);
        if (Array.isArray(loadedCriteria) && loadedCriteria.length > 0) {
          setDynamicCriteria(loadedCriteria);
        }
        const sessionSlots = getSessionPchSlotIds(sessionData);

        const evaluatorsData = evalSnap.docs
          .filter((d) => {
            const data = d.data();
            if (data.status === 'inativo') return false;
            return isEligibleForEvaluator(data.semestreIngresso, activeSemester, data.cargo);
          })
          .map((d) => {
            const data = d.data();
            const nome = data.nome ?? 'Avaliador';
            const initials = nome.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
            const rawSavedAtt = attendanceMap[d.id];
            const savedAtt = rawSavedAtt?.tipo === 'evaluator' ? rawSavedAtt : null;
            const isLeader = sessionData.liderBancaId === d.id;
            const userPchSlots = pchByUserMap[d.id] || [];
            const isPchFree = sessionSlots.some((slot) => userPchSlots.includes(slot));
            const confirmadoPrevia = Boolean(savedAtt?.confirmadoPrevia);
            // DIDÁTICO: Apenas o Líder inicia Presente por padrão; membros da PCH e pré-confirmados começam como Falta até confirmarem presença na hora
            const isPresentSaved = savedAtt ? savedAtt.presente === true : isLeader;
            // DIDÁTICO: Entram por padrão na chamada apenas o Líder ativo e quem já confirmou/possui
            // vínculo salvo nesta sessão (`savedAtt`). Quem apenas tinha horário livre na PCH sem confirmar
            // não entra mais automaticamente como falta (pode ser adicionado na hora pela busca).
            const inSessionCall = Boolean(isLeader || savedAtt);
            const rawTeam = (data.equipes ?? [])[0];

            return {
              id: d.id,
              name: nome,
              role: data.cargo,
              team: rawTeam ? formatEquipeDisplayName(rawTeam) : 'Ramo IEEE',
              initials,
              isPresent: isPresentSaved,
              isPchFree,
              confirmadoPrevia,
              inSessionCall,
              faltaComputada: Boolean(savedAtt?.faltaComputada),
              addedManually: Boolean(
                savedAtt && savedAtt.presente === true && !savedAtt.confirmadoPrevia && !isLeader
              ),
            };
          });
        setEvaluators(evaluatorsData);
        // As avaliações da sessão são carregadas e sincronizadas pelo listener dedicado acima
        // (evita consulta duplicada sem escopo antes de sessionInfo carregar).
      } catch (err) {
        // console.error('[DynamicExecution] Erro ao carregar dados:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchSessionData();
  }, [id, activePse, activeSemester]);

  // Grupo atualmente em edição/avaliação na tela
  const [evaluatingGroupId, setEvaluatingGroupId] = useState(null);

  // Controla quais grupos estão colapsados (Set de groupIds)
  const [collapsedGroupIds, setCollapsedGroupIds] = useState(new Set());

  // Drag-and-drop
  const [draggedCandidateId, setDraggedCandidateId] = useState(null);
  const [dragOverGroupId, setDragOverGroupId] = useState(null);

  const groupLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  // Identificação do usuário logado, liderança simplificada (+6m) e bloqueio em tempo real de ausentes
  const isUserLeader = sessionLeader?.id === currentUserId;
  const currentEvaluator = evaluators.find((e) => e.id === currentUserId);
  const isEligibleLeader = Boolean(
    user?.role &&
    user.role !== ROLES.TRAINEE &&
    isEligibleForEvaluator(user?.semestreIngresso, activeSemester, user?.role)
  );
  // Regra simplificada: qualquer integrante apto (+6 meses, Líder, Gestor ou Admin) pode assumir como Líder da Banca na sala
  const isSessionConcluded =
    sessionInfo?.status === "concluida" || currentStep === "concluido";
  const canClaimLeadership =
    !isSessionConcluded && (isUserLeader || (!loading && isEligibleLeader));
  const isAttendanceFinalized = Boolean(sessionInfo?.attendanceFinalized);
  const isCurrentEvaluatorAbsent = !isUserLeader && (
    myLiveAttendance && myLiveAttendance.tipo === "evaluator"
      ? myLiveAttendance.presente !== true
      : (currentEvaluator ? currentEvaluator.isPresent === false : false)
  );

  // Salva no Firestore quando alguém assume ou troca a liderança da banca
  const handleClaimLeadership = async () => {
    if (!canClaimLeadership || isSessionConcluded) return;

    const isCurrentlyLeader = sessionLeader?.id === currentUserId;
    const newLeader = isCurrentlyLeader
      ? null
      : {
        id: currentUserId || "leader-current",
        name: user?.name || "Avaliador",
        team: (user?.teams ?? [])[0] ?? "Ramo IEEE",
      };

    setSessionLeader(newLeader);

    // DIDÁTICO: Quando o avaliador assume a liderança, garante presença imediata e entrada na chamada
    if (newLeader) {
      setEvaluators((prev) =>
        prev.map((e) =>
          e.id === newLeader.id ? { ...e, isPresent: true, inSessionCall: true } : e
        )
      );
    }
    try {
      const updates = [
        updateDoc(doc(db, 'dynamic_sessions', id), {
          liderBancaId: newLeader ? newLeader.id : null,
          liderBancaName: newLeader ? newLeader.name : null,
          ...(newLeader ? { presentEvaluatorIds: arrayUnion(newLeader.id) } : {}),
        }),
      ];
      if (newLeader) {
        updates.push(
          setDoc(
            doc(db, 'dynamic_sessions', id, 'attendance', newLeader.id),
            {
              userId: newLeader.id,
              tipo: 'evaluator',
              presente: true,
              confirmadoPrevia: Boolean(currentEvaluator?.confirmadoPrevia),
              registradoEm: new Date(),
            },
            { merge: true }
          )
        );
      }
      await Promise.all(updates);
    } catch (err) {
      console.error("[DynamicExecution] Erro ao salvar líder da banca:", err);
    }
  };

  // Adiciona na chamada um avaliador apto que compareceu sem ter horário marcado na PCH
  const handleAddManualEvaluator = (evaluatorId) => {
    setEvaluators((prev) =>
      prev.map((e) =>
        e.id === evaluatorId
          ? { ...e, inSessionCall: true, isPresent: true, addedManually: true }
          : e
      )
    );
    setEvaluatorSearch("");
  };

  // Alterna presença dos candidatos na chamada
  const toggleCandidatePresence = (candidateId) => {
    setCandidates((prev) =>
      prev.map((c) => (c.id === candidateId ? { ...c, isPresent: !c.isPresent } : c))
    );
  };

  // Alterna presença dos avaliadores da banca na chamada
  const toggleEvaluatorPresence = (evaluatorId) => {
    // DIDÁTICO: Impede que o Líder da Banca dê falta em si mesmo por engano
    if (evaluatorId === sessionLeader?.id) {
      alert("Você é o Líder da Banca ativo desta sessão e não pode ser marcado como ausente.");
      return;
    }
    setEvaluators((prev) =>
      prev.map((e) => (e.id === evaluatorId ? { ...e, isPresent: !e.isPresent } : e))
    );
  };

  // DIDÁTICO: Remove o avaliador da chamada desta sessão após confirmação no pop-up,
  // sem computar falta e limpando qualquer vínculo anterior em attendance / presentEvaluatorIds.
  const handleConfirmRemoveEvaluator = async () => {
    if (!evaluatorToRemove || removingEvaluator) return;
    if (evaluatorToRemove.id === sessionLeader?.id) {
      alert("O Líder da Banca ativo não pode ser removido da chamada. Troque o líder primeiro.");
      setEvaluatorToRemove(null);
      return;
    }

    const targetId = evaluatorToRemove.id;
    setRemovingEvaluator(true);
    try {
      const ops = [
        deleteDoc(doc(db, "dynamic_sessions", id, "attendance", targetId)),
      ];
      if (
        Array.isArray(sessionInfo?.presentEvaluatorIds) &&
        sessionInfo.presentEvaluatorIds.includes(targetId)
      ) {
        ops.push(
          updateDoc(doc(db, "dynamic_sessions", id), {
            presentEvaluatorIds: arrayRemove(targetId),
          })
        );
      }
      await Promise.all(ops);

      setEvaluators((prev) =>
        prev.map((e) =>
          e.id === targetId
            ? {
                ...e,
                inSessionCall: false,
                isPresent: false,
                confirmadoPrevia: false,
                addedManually: false,
                faltaComputada: false,
              }
            : e
        )
      );
      setEvaluatorToRemove(null);
    } catch (err) {
      console.error("[DynamicExecution] Erro ao remover avaliador da chamada:", err);
      alert("Não foi possível remover o avaliador da chamada. Tente novamente.");
    } finally {
      setRemovingEvaluator(false);
    }
  };

  // STEP 1: Finalizar Chamada e salvar tudo no Firestore
  const handleFinalizeAttendance = async () => {
    setCurrentStep("grupos");

    // DIDÁTICO: Apenas candidatos PRESENTES podem permanecer nos grupos.
    const presentCandidates = candidates.filter((c) => c.isPresent);
    const presentIds = new Set(presentCandidates.map((c) => c.id));
    const hasAnyEvaluation = Object.keys(evaluations).length > 0;

    let newGroups = [];

    // Se nenhuma avaliação foi salva ainda, refazemos a distribuição limpa com quem está presente:
    if (!hasAnyEvaluation) {
      if (presentCandidates.length === 0) {
        // Se todos faltaram, deixa 1 grupo vazio
        newGroups = [
          {
            id: `group-a`,
            name: `Grupo A`,
            candidateIds: [],
            status: "em_andamento",
          }
        ];
      } else {
        const shuffled = [...presentCandidates].sort(() => 0.5 - Math.random());
        const numGroups = Math.max(1, Math.ceil(shuffled.length / 3));

        newGroups = Array.from({ length: numGroups }, (_, i) => ({
          id: `group-${groupLetters[i].toLowerCase()}`,
          name: `Grupo ${groupLetters[i]}`,
          candidateIds: [],
          status: "em_andamento",
        }));

        shuffled.forEach((c, i) => {
          newGroups[i % numGroups].candidateIds.push(c.id);
        });
      }
    } else {
      // Se já houver avaliações salvas, mantemos os grupos mas removemos IMEDIATAMENTE quem tomou falta:
      newGroups = groups.map((g) => ({
        ...g,
        candidateIds: (g.candidateIds || []).filter((cid) => presentIds.has(cid)),
      }));

      // E se algum candidato presente não estiver em nenhum grupo (chegou depois), adiciona no menor grupo:
      const allocatedIds = new Set(newGroups.flatMap((g) => g.candidateIds));
      const unallocated = presentCandidates.filter((c) => !allocatedIds.has(c.id));
      unallocated.forEach((c) => {
        let smallestGroup = newGroups[0];
        newGroups.forEach((g) => {
          if (g.candidateIds.length < smallestGroup.candidateIds.length) {
            smallestGroup = g;
          }
        });
        if (smallestGroup) {
          smallestGroup.candidateIds.push(c.id);
        }
      });
    }

    setGroups(newGroups);
    setEvaluatingGroupId(null);
    setCollapsedGroupIds(new Set());

    // Persiste a chamada dos candidatos
    try {
      await Promise.all([
        ...candidates.map((c) =>
          setDoc(doc(db, `dynamic_sessions/${id}/attendance`, c.id), {
            userId: c.id,
            tipo: "trainee",
            presente: Boolean(c.isPresent),
            registradoEm: new Date(),
          })
        ),
        ...evaluators
          .filter((e) => e.inSessionCall || e.isPresent)
          .map((e) =>
            setDoc(doc(db, `dynamic_sessions/${id}/attendance`, e.id), {
              userId: e.id,
              tipo: "evaluator",
              presente: Boolean(e.isPresent),
              confirmadoPrevia: Boolean(e.confirmadoPrevia),
              registradoEm: new Date(),
            })
          ),
        updateDoc(doc(db, 'dynamic_sessions', id), {
          currentStep: 'grupos',
          attendanceFinalized: true,
          groups: newGroups,
          presentCandidateIds: presentCandidates.map((c) => c.id),
          presentEvaluatorIds: evaluators.filter((e) => e.isPresent).map((e) => e.id),
        })
      ]);
    } catch (err) {
      console.error("[DynamicExecution] Erro ao salvar chamada no Firestore:", err);
    }
  };

  // STEP 2: Sorteia candidatos presentes entre os grupos (1 grupo a cada 3 presentes)
  // Bloqueia re-sorteio se qualquer avaliação já foi feita
  const hasCandidateAnyEvaluation = (candidateId) =>
    Boolean(evaluations[candidateId] && Object.keys(evaluations[candidateId]).length > 0);
  const hasAnyEvaluation = Object.values(evaluations).some(
    (byEvaluator) => byEvaluator && Object.keys(byEvaluator).length > 0
  );
  const handleRandomizeGroups = async () => {
    if (hasAnyEvaluation) return;
    const presentCandidates = candidates.filter((c) => c.isPresent);
    const shuffled = [...presentCandidates].sort(() => 0.5 - Math.random());
    const numGroups = Math.max(1, Math.ceil(shuffled.length / 3));

    const newGroups = Array.from({ length: numGroups }, (_, i) => ({
      id: `group-${groupLetters[i].toLowerCase()}`,
      name: `Grupo ${groupLetters[i]}`,
      candidateIds: [],
      status: "em_andamento",
    }));

    // Round-robin distribution
    shuffled.forEach((c, i) => {
      newGroups[i % numGroups].candidateIds.push(c.id);
    });

    setGroups(newGroups);
    setEvaluatingGroupId(null);
    setCollapsedGroupIds(new Set());

    try {
      await updateDoc(doc(db, 'dynamic_sessions', id), { groups: newGroups });
    } catch (err) {
      console.error("[DynamicExecution] Erro ao salvar grupos no Firestore:", err);
    }
  };

  // STEP 2: Mover candidato de grupo manualmente (salva na hora para todos via onSnapshot)
  const handleMoveCandidate = async (candidateId, targetGroupId) => {
    const sourceGroup = groups.find((g) => g.candidateIds.includes(candidateId));
    if (!sourceGroup || sourceGroup.id === targetGroupId) return;
    if (sourceGroup.candidateIds.length <= 1) return;

    const sourceHasEvals = sourceGroup.candidateIds.some((cId) => hasCandidateAnyEvaluation(cId));
    const targetGroup = groups.find((g) => g.id === targetGroupId);
    const targetHasEvals = targetGroup?.candidateIds.some((cId) => hasCandidateAnyEvaluation(cId));
    if (sourceHasEvals || targetHasEvals) return;
    if (sourceGroup.status === 'finalizado' || targetGroup?.status === 'finalizado') return;

    const updatedGroups = groups.map((g) => {
      if (g.id === targetGroupId) {
        return { ...g, candidateIds: [...g.candidateIds, candidateId] };
      }
      if (g.id === sourceGroup.id) {
        return { ...g, candidateIds: g.candidateIds.filter((cid) => cid !== candidateId) };
      }
      return g;
    });

    setGroups(updatedGroups);

    try {
      await updateDoc(doc(db, 'dynamic_sessions', id), { groups: updatedGroups });
    } catch (err) {
      console.error("[DynamicExecution] Erro ao mover candidato de grupo no Firestore:", err);
    }
  };

  // Drag handlers — Pointer Events API (funciona em mouse E touch/mobile)
  // Usa um ghost element flutuante que segue o ponteiro
  const ghostRef = useRef(null);

  const handlePointerDown = (e, candidateId, draggable) => {
    if (!draggable) return;
    // Previne scroll no touch e seleção de texto
    e.currentTarget.setPointerCapture(e.pointerId);

    setDraggedCandidateId(candidateId);

    // Cria um ghost visual que segue o dedo/mouse
    const ghost = document.createElement('div');
    ghost.id = 'drag-ghost';
    ghost.textContent = '✋ Movendo candidato...';
    ghost.style.cssText = `
      position: fixed; z-index: 9999; pointer-events: none;
      background: var(--color-primary, #1e40af); color: white;
      padding: 8px 14px; border-radius: 12px; font-size: 12px; font-weight: bold;
      box-shadow: 0 8px 20px rgba(0,0,0,0.3); transform: translate(-50%, -110%);
      white-space: nowrap; top: ${e.clientY}px; left: ${e.clientX}px;
    `;
    document.body.appendChild(ghost);
    ghostRef.current = ghost;
  };

  const handlePointerMove = (e) => {
    if (!draggedCandidateId) return;
    // Move o ghost
    if (ghostRef.current) {
      ghostRef.current.style.top = `${e.clientY}px`;
      ghostRef.current.style.left = `${e.clientX}px`;
    }
    // Hit-test: descobre qual grupo card está sob o ponteiro
    const elements = document.elementsFromPoint(e.clientX, e.clientY);
    const dropTarget = elements.find(el => el.dataset.groupId);
    setDragOverGroupId(dropTarget ? dropTarget.dataset.groupId : null);
  };

  const handlePointerUp = (e) => {
    if (ghostRef.current) {
      ghostRef.current.remove();
      ghostRef.current = null;
    }
    if (draggedCandidateId && dragOverGroupId) {
      handleMoveCandidate(draggedCandidateId, dragOverGroupId);
    }
    setDraggedCandidateId(null);
    setDragOverGroupId(null);
  };

  // Mantidos para compatibilidade com HTML5 drag em desktop
  const handleDragLeave = () => setDragOverGroupId(null);
  const handleDragEnd = () => {
    setDraggedCandidateId(null);
    setDragOverGroupId(null);
  };

  // Toggle collapse de grupo
  const toggleGroupCollapse = (groupId) => {
    setCollapsedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  // Verifica se um candidato pode ser arrastado (grupo sem avaliações e não finalizado)
  const canDragFromGroup = (group) => {
    if (group.status === 'finalizado') return false;
    if (group.candidateIds.some((cId) => hasCandidateAnyEvaluation(cId))) return false;
    if (group.candidateIds.length <= 1) return false;
    return true;
  };

  // Salvar avaliação individual deste avaliador no estado e no Firestore (sem sobrescrever colegas)
  const handleSaveEvaluation = async ({ candidateId, evaluation }) => {
    if (!currentUserId || !candidateId) return;

    const previousEval = evaluations[candidateId]?.[currentUserId];
    const payload = {
      ...evaluation,
      sessionId: id,
      candidateId,
      edition: String(activePse?.edition || ''),
      avaliadoPor: currentUserId,
      avaliadorNome: user?.name || 'Membro da Banca',
      salvoEm: new Date(),
    };

    setEvaluations((prev) => ({
      ...prev,
      [candidateId]: {
        ...(prev[candidateId] || {}),
        [currentUserId]: payload,
      },
    }));

    try {
      const evalDocId = `${id}_${candidateId}_${currentUserId}`;
      await setDoc(doc(db, 'dynamic_evaluations', evalDocId), payload, { merge: true });
    } catch (err) {
      console.error("[DynamicExecution] Erro ao salvar avaliação no Firestore:", err);
      // Reverte estado local caso o Firestore rejeite (ex.: membro sem semestreIngressoIndex)
      setEvaluations((prev) => {
        const currentForCandidate = { ...(prev[candidateId] || {}) };
        if (previousEval) {
          currentForCandidate[currentUserId] = previousEval;
        } else {
          delete currentForCandidate[currentUserId];
        }
        return { ...prev, [candidateId]: currentForCandidate };
      });
      alert("Não foi possível salvar sua avaliação no banco. Verifique se o usuário possui permissão de banca (+6m / semestreIngressoIndex) e tente novamente.");
    }
  };

  // Finalizar avaliação de um grupo (exclusivo do Líder ativo após todos avaliarem)
  const handleFinalizeGroup = async (groupId) => {
    if (!isUserLeader) return;
    const targetGroup = groups.find((g) => g.id === groupId);
    const presentInGroup = (targetGroup?.candidateIds || []).filter((cId) => {
      const c = candidates.find((cand) => cand.id === cId);
      return c ? c.isPresent : false;
    });

    // DIDÁTICO: Exibe alerta caso o grupo esteja sem candidatos presentes ao ser finalizado
    if (presentInGroup.length === 0) {
      alert(`Atenção: O ${targetGroup?.name || "grupo"} está vazio (todos os candidatos ausentes) e será encerrado.`);
    }
    const updatedGroups = groups.map((g) => (g.id === groupId ? { ...g, status: "finalizado" } : g));
    setGroups(updatedGroups);
    setEvaluatingGroupId(null);
    try {
      await updateDoc(doc(db, 'dynamic_sessions', id), { groups: updatedGroups });
    } catch (err) {
      console.error("[DynamicExecution] Erro ao salvar status do grupo:", err);
    }
  };

  // Finalizar Dinâmica do Dia Master (exclusivo do Líder ativo)
  const handleFinalizeMasterDynamic = async () => {
    if (!isUserLeader) return;
    setCurrentStep("concluido");
    try {
      await updateDoc(doc(db, 'dynamic_sessions', id), {
        status: 'concluida',
        currentStep: 'concluido',
        finalizadaEm: new Date(),
      });

      // DIDÁTICO: Computa oficialmente a ausência dos candidatos e avaliadores na chamada
      // apenas quando a sessão da dinâmica em grupo é finalizada (sem registro de strike).
      const absentCandidates = candidates.filter((c) => !c.isPresent);
      const absentEvaluators = evaluators.filter(
        (e) => e.inSessionCall && !e.isPresent && e.id !== sessionLeader?.id && !e.faltaComputada
      );
      const nowIso = new Date().toISOString();
      const sessionTitle = sessionInfo?.title || `Dinâmica ${sessionInfo?.date || ''}`;
      const sessionDate = sessionInfo?.date || '';

      await Promise.all([
        // DIDÁTICO: Garante que todos os candidatos presentes tenham presente: true gravado no encerramento
        ...candidates
          .filter((c) => c.isPresent)
          .map((c) =>
            setDoc(
              doc(db, `dynamic_sessions/${id}/attendance`, c.id),
              {
                userId: c.id,
                tipo: "trainee",
                presente: true,
                participacaoConcluida: true,
                concluidaEm: new Date(),
              },
              { merge: true }
            )
          ),
        ...absentCandidates.map((c) =>
          setDoc(
            doc(db, `dynamic_sessions/${id}/attendance`, c.id),
            {
              userId: c.id,
              tipo: "trainee",
              presente: false,
              faltaComputada: true,
              faltaComputadaEm: new Date(),
            },
            { merge: true }
          )
        ),
        ...absentEvaluators.map((e) =>
          setDoc(
            doc(db, `dynamic_sessions/${id}/attendance`, e.id),
            {
              userId: e.id,
              tipo: "evaluator",
              presente: false,
              confirmadoPrevia: Boolean(e.confirmadoPrevia),
              faltaComputada: true,
              faltaComputadaEm: new Date(),
            },
            { merge: true }
          )
        ),
        ...absentCandidates
          .filter((c) => Boolean(c.applicationId))
          .map((c) =>
            updateDoc(doc(db, 'applications', c.applicationId), {
              faltasDinamica: arrayUnion({
                sessionId: id,
                sessionTitle,
                sessionDate,
                computadaEm: nowIso,
              }),
            })
          ),
      ]);

      // DIDÁTICO: Atualiza localmente o status de falta computada na chamada (sem aplicar strikes)
      if (absentEvaluators.length > 0) {
        setEvaluators((prev) =>
          prev.map((ev) =>
            absentEvaluators.some((a) => a.id === ev.id)
              ? { ...ev, faltaComputada: true }
              : ev
          )
        );
      }
    } catch (err) {
      console.error("[DynamicExecution] Erro ao finalizar dinâmica master:", err);
    }
  };

  // DIDÁTICO: Lista oficial dos avaliadores presentes nesta sessão (sincronizada pelo onSnapshot da sessão)
  const presentEvaluatorIds = Array.isArray(sessionInfo?.presentEvaluatorIds)
    ? sessionInfo.presentEvaluatorIds
    : evaluators.filter((e) => e.isPresent).map((e) => e.id);

  // Retorna os candidatos presentes do grupo que ainda NÃO receberam nenhuma avaliação (0 notas)
  const getGroupUnevaluatedCandidates = (group) => {
    return group.candidateIds
      .map((cId) => candidates.find((cand) => cand.id === cId))
      .filter((c) => {
        if (!c || !c.isPresent) return false;
        const byEval = evaluations[c.id] || {};
        return Object.keys(byEval).length === 0;
      });
  };

  // Nova regra: um grupo está pronto para finalizar quando TODOS os trainees presentes
  // possuem ao menos 1 avaliação (não é obrigatório que todos os avaliadores avaliem todos).
  const isGroupFullyEvaluated = (group) => {
    const presentMembers = group.candidateIds.filter((cId) => {
      const c = candidates.find((cand) => cand.id === cId);
      return c ? c.isPresent : false;
    });
    if (presentMembers.length === 0) return true;
    return getGroupUnevaluatedCandidates(group).length === 0;
  };

  const allGroupsFinalized = groups.length > 0 && groups.every((g) => g.status === "finalizado");
  // Lista enxuta exibida na chamada (Líder, PCH, pré-confirmados ou adicionados na mão) e filtro inteligente por nome/parecidos
  const visibleEvaluators = evaluators.filter((e) => e.inSessionCall);
  const normalizedEvaluatorSearch = normalizeSearchText(evaluatorSearch);
  const extraEvaluatorMatches = normalizedEvaluatorSearch
    ? filterEvaluatorsBySearch(
        evaluators.filter((e) => !e.inSessionCall),
        normalizedEvaluatorSearch,
        8
      )
    : [];

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">

        {/* Cabeçalho */}
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para a Gestão"
            variant="secondary"
            onClick={() => navigate("/admin/dinamicas")}
            className="h-10 w-10 shrink-0"
          >
            <BackArrowIcon />
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title="Execução da Dinâmica ao Vivo" initials="RF" />
          </div>
        </div>

        {/* Banner de Informações da Sessão */}
        <Card className="min-w-0 overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-primary/30 bg-primary-light/30 py-4">
          <div className="min-w-0 flex-1 w-full">
            <div className="flex items-center gap-2 min-w-0">
              <Badge variant={isSessionConcluded ? "success" : "primary"} className="shrink-0">
                {isSessionConcluded
                  ? "Concluída"
                  : sessionInfo?.status === "em_andamento"
                    ? "Ao Vivo"
                    : "Em Andamento"}
              </Badge>
              <span className="text-xs font-bold text-text-secondary truncate min-w-0" title={`#Sessão ${id}`}>
                #Sessão {id}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-text-primary mt-1">
              {sessionInfo?.title || `Dinâmica ${sessionInfo?.date || ''}`} • {sessionInfo?.time || `${sessionInfo?.horaInicio || ''} - ${sessionInfo?.horaFim || ''}`}
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Local: {sessionInfo?.local || sessionInfo?.location || "Sala a definir"} • Edição {activePse?.edition || ''}
            </p>
          </div>

          {/* Stepper dos Passos: trava o Passo 2 enquanto não finalizar chamada e bloqueia tudo após concluída */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold shrink-0">
            <button
              type="button"
              disabled={isSessionConcluded || !isUserLeader || !isAttendanceFinalized}
              onClick={async () => {
                if (isSessionConcluded || !isUserLeader || !isAttendanceFinalized) return;
                setCurrentStep("chamada");
                try {
                  await updateDoc(doc(db, "dynamic_sessions", id), { currentStep: "chamada" });
                } catch (err) {
                  console.error("[DynamicExecution] Erro ao voltar para chamada:", err);
                }
              }}
              title={
                isSessionConcluded
                  ? "Dinâmica já encerrada"
                  : !isUserLeader
                    ? "Apenas o Líder da Banca conduz a mudança de etapas"
                    : ""
              }
              className={`px-3 py-1.5 rounded-full whitespace-nowrap transition-all duration-200 ${currentStep === 'chamada'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-white text-text-secondary'
                } ${!isSessionConcluded && isUserLeader && isAttendanceFinalized ? 'cursor-pointer hover:bg-white/80 hover:text-text-primary' : 'cursor-default'}`}
            >
              1. Chamada
            </button>

            <span className="text-text-secondary">➔</span>

            <button
              type="button"
              disabled={isSessionConcluded || !isUserLeader || !isAttendanceFinalized}
              onClick={async () => {
                if (isSessionConcluded || !isUserLeader || !isAttendanceFinalized) return;
                setCurrentStep("grupos");
                try {
                  await updateDoc(doc(db, "dynamic_sessions", id), { currentStep: "grupos" });
                } catch (err) {
                  console.error("[DynamicExecution] Erro ao avançar para grupos:", err);
                }
              }}
              title={
                isSessionConcluded
                  ? "Dinâmica já encerrada"
                  : !isAttendanceFinalized
                    ? "Finalize a Chamada (Passo 1) primeiro para liberar os Grupos"
                    : !isUserLeader
                      ? "Apenas o Líder da Banca conduz a mudança de etapas"
                      : ""
              }
              className={`px-3 py-1.5 rounded-full whitespace-nowrap transition-all duration-200 ${currentStep === 'grupos'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-white text-text-secondary'
                } ${!isSessionConcluded && isUserLeader && isAttendanceFinalized
                  ? 'cursor-pointer hover:bg-white/80 hover:text-text-primary'
                  : 'opacity-50 cursor-not-allowed'}`}
            >
              2. Grupos & Avaliação
            </button>
          </div>
        </Card>

        {/* Banner do Líder da Banca */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 py-3 border-slate-200 bg-slate-50">
          <div>
            {isSessionConcluded ? (
              sessionLeader ? (
                <>
                  <p className="text-xs font-bold text-slate-900">
                    Líder da Sala: <span className="text-primary">{sessionLeader.name}</span>
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Sessão encerrada — liderança registrada apenas para histórico.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs font-bold text-slate-900">
                    Nenhum Líder registrado nesta sessão.
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Sessão encerrada — não aceita mais alterações de liderança.
                  </p>
                </>
              )
            ) : sessionLeader ? (
              <>
                <p className="text-xs font-bold text-slate-900">
                  Líder da Sala Ativo: <span className="text-primary">{sessionLeader.name}</span>
                </p>
                <p className="text-[11px] text-slate-600">
                  Responsável por puxar a chamada da banca e dos trainees no aplicativo.
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-bold text-slate-900">
                  Nenhum Líder definido para esta sala hoje no aplicativo.
                </p>
                <p className="text-[11px] text-slate-600">
                  Após combinar presencialmente quem vai puxar a chamada, clique em "Assumir Líder da Banca".
                </p>
              </>
            )}
          </div>

          {!isSessionConcluded && (
            <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
              <Button
                variant={sessionLeader ? "secondary" : "primary"}
                onClick={handleClaimLeadership}
                disabled={!canClaimLeadership}
                className="shrink-0 text-xs"
              >
                {sessionLeader ? "Reivindicar / Trocar Líder" : "Assumir Líder da Banca"}
              </Button>
            </div>
          )}
        </Card>

        {/* PASSO 1: CHAMADA DE PRESENÇA (EXCLUSIVA PARA O LÍDER DA BANCA) */}
        {currentStep === "chamada" && (
          <Card className="flex flex-col gap-5 py-6">
            {!isUserLeader ? (
              <div className="flex flex-col items-center justify-center py-10 text-center gap-3">
                <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xl font-bold">
                  📋
                </div>
                <h3 className="text-lg font-bold text-text-primary">Chamada em Andamento</h3>
                <p className="text-xs text-text-secondary max-w-md">
                  {sessionLeader
                    ? `O líder da banca (${sessionLeader.name}) está realizando a chamada de presença.`
                    : "Aguardando um líder assumir a banca para realizar a chamada."}
                </p>
                <p className="text-xs text-slate-500">
                  Assim que a chamada for finalizada, você terá acesso à formação de grupos e às notas de avaliação.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border/60 pb-4">
                  <div>
                    <h3 className="text-lg font-bold text-text-primary">Passo 1: Realizar Chamada de Presença</h3>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Você é o Líder da Banca. Alterne entre a chamada dos Trainees e da Banca Avaliadora.
                    </p>
                  </div>

                  {/* Botão de Finalizar Chamada */}
                  <Button variant="primary" onClick={handleFinalizeAttendance}>
                    Finalizar Chamada e Ir para Grupos ➔
                  </Button>
                </div>

                {/* Alternador de Abas de Chamada */}
                <div className="flex flex-wrap items-center gap-2 border-b border-border/40 pb-2">
                  <button
                    type="button"
                    onClick={() => setAttendanceSubTab("trainees")}
                    className={`
                      rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap transition-all duration-200 flex items-center gap-2 cursor-pointer
                      ${attendanceSubTab === "trainees"
                        ? "bg-primary text-white shadow-xs"
                        : "bg-surface-muted text-text-secondary hover:bg-border/60"}
                    `}
                  >
                    <span>Trainees Candidatos</span>
                    <Badge variant={attendanceSubTab === "trainees" ? "secondary" : "primary"} className="!px-2 !py-0.5">
                      {candidates.filter(c => c.isPresent).length}/{candidates.length}
                    </Badge>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAttendanceSubTab("evaluators")}
                    className={`
                      rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap transition-all duration-200 flex items-center gap-2 cursor-pointer
                      ${attendanceSubTab === "evaluators"
                        ? "bg-primary text-white shadow-xs"
                        : "bg-surface-muted text-text-secondary hover:bg-border/60"}
                    `}
                  >
                    <span>Banca / Avaliadores</span>
                    <Badge variant={attendanceSubTab === "evaluators" ? "secondary" : "primary"} className="!px-2 !py-0.5">
                      {visibleEvaluators.filter(e => e.isPresent).length}/{visibleEvaluators.length}
                    </Badge>
                  </button>
                </div>

                {/* LISTA 1: CHAMADA DOS TRAINEES */}
                {attendanceSubTab === "trainees" && (
                  <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {candidates.map((c) => (
                      <div
                        key={c.id}
                        onClick={() => toggleCandidatePresence(c.id)}
                        className={`
                      min-w-0 overflow-hidden flex items-center justify-between gap-3 p-4 rounded-2xl border cursor-pointer transition-all duration-200
                      ${c.isPresent ? 'border-success bg-success-light/30 shadow-xs' : 'border-error/40 bg-error-light/20 opacity-75'}
                    `}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <Avatar initials={c.initials} size="sm" className="shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-bold text-text-primary text-sm truncate">{c.name}</p>
                              {c.pcd && (
                                <span
                                  title="Pessoa com Deficiência (PCD)"
                                  aria-label="Pessoa com Deficiência (PCD)"
                                  className="inline-flex items-center rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800"
                                >
                                  ♿ PCD
                                </span>
                              )}
                              {c.neurodivergente &&
                                !['nao', 'não', ''].includes(String(c.neurodivergente).trim().toLowerCase()) && (
                                  <span
                                    title={`Neurodivergência: ${c.neurodivergente}`}
                                    aria-label={`Neurodivergência: ${c.neurodivergente}`}
                                    className="inline-flex items-center rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                                  >
                                    🧠 {c.neurodivergente}
                                  </span>
                                )}
                            </div>
                            <p className="text-xs text-text-secondary truncate">{getPseTeamOptionLabel(c.team)}</p>
                          </div>
                        </div>
                        {c.isPresent ? (
                          <Badge variant="success" className="shrink-0 whitespace-nowrap !px-2.5 !py-1">Presente</Badge>
                        ) : (
                          <Badge variant="error" className="shrink-0 whitespace-nowrap !px-2.5 !py-1">Falta</Badge>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* LISTA 2: CHAMADA DA BANCA / AVALIADORES */}
                {attendanceSubTab === "evaluators" && (
                  <div className="space-y-3">
                    <div className="rounded-xl bg-slate-100 p-3 border border-slate-200 text-xs text-slate-700">
                      <strong>Importante:</strong> Apenas o Líder e os avaliadores que confirmaram participação previamente aparecem por padrão. Se alguém confirmado faltar, marque <strong>Falta</strong>; para retirar alguém da lista sem contar falta, clique no <strong>✕</strong>; se outro avaliador chegar na hora, adicione pela busca abaixo.
                    </div>

                    {/* Busca em memória para adicionar avaliadores aptos que chegaram na hora */}
                    <div className="rounded-xl border border-border/70 bg-background p-3 space-y-2.5">
                      <label className="block text-xs font-bold text-text-primary">
                        Adicionar avaliador na chamada
                      </label>
                      <Input
                        type="text"
                        value={evaluatorSearch}
                        onChange={(ev) => setEvaluatorSearch(ev.target.value)}
                        placeholder="Buscar avaliador apto por nome ou equipe..."
                        className="!min-h-[42px] !py-2 text-xs"
                      />
                      {normalizedEvaluatorSearch && (
                        extraEvaluatorMatches.length > 0 ? (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {extraEvaluatorMatches.map((match) => (
                              <Button
                                key={match.id}
                                type="button"
                                variant="secondary"
                                className="text-xs !min-h-[36px] !py-1.5 !px-3"
                                onClick={() => handleAddManualEvaluator(match.id)}
                              >
                                + {match.name} ({match.team}){match.isPchFree ? " • PCH" : ""}
                              </Button>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-text-secondary">
                            Nenhum avaliador apto fora desta chamada encontrado para "{evaluatorSearch}".
                          </p>
                        )
                      )}
                    </div>

                    {visibleEvaluators.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-text-secondary">
                        Nenhum avaliador pré-confirmado vinculado a este horário ainda. Use a busca acima para adicionar avaliadores manualmente.
                      </div>
                    ) : (
                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {[...visibleEvaluators]
                        .sort((a, b) => {
                          if (a.id === sessionLeader?.id) return -1;
                          if (b.id === sessionLeader?.id) return 1;
                          if (a.id === currentUserId) return -1;
                          if (b.id === currentUserId) return 1;
                          if (a.isPchFree !== b.isPchFree) return a.isPchFree ? -1 : 1;
                          if (a.confirmadoPrevia !== b.confirmadoPrevia) return a.confirmadoPrevia ? -1 : 1;
                          return a.name.localeCompare(b.name);
                        })
                        .map((e) => (
                        <div
                          key={e.id}
                          onClick={() => toggleEvaluatorPresence(e.id)}
                          className={`
                        min-w-0 overflow-hidden flex items-start justify-between gap-3 p-4 rounded-2xl border cursor-pointer transition-all duration-200
                        ${e.isPresent ? 'border-emerald-500 bg-emerald-50/60 shadow-xs' : 'border-error/40 bg-error-light/20 opacity-75'}
                        ${e.id === sessionLeader?.id ? 'ring-2 ring-primary/50 !border-primary bg-primary-light/20' : ''}
                      `}
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <Avatar initials={e.initials} size="sm" className="shrink-0 mt-0.5" />
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-text-primary text-sm truncate">{e.name}</p>
                              <p className="text-xs text-text-secondary truncate mt-0.5">Banca • {e.team}</p>
                              <div className="flex items-center gap-1 flex-wrap mt-1.5">
                                {e.id === sessionLeader?.id && (
                                  <Badge variant="primary" className="!px-2 !py-0.5 text-[11px]">
                                    {e.id === currentUserId ? "Líder (Você)" : "Líder"}
                                  </Badge>
                                )}
                                {e.id !== sessionLeader?.id && e.id === currentUserId && (
                                  <Badge variant="info" className="!px-2 !py-0.5 text-[11px]">Você</Badge>
                                )}
                                {e.confirmadoPrevia && (
                                  <Badge variant="primary" className="!px-2 !py-0.5 text-[11px]">Pré-confirmado</Badge>
                                )}
                                {!e.confirmadoPrevia && e.addedManually && (
                                  <Badge variant="warning" className="!px-2 !py-0.5 text-[11px]">Adicionado</Badge>
                                )}
                                {e.isPchFree && <Badge variant="info" className="!px-2 !py-0.5 text-[11px]">PCH</Badge>}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {e.isPresent ? (
                              <Badge variant="success" className="shrink-0 whitespace-nowrap !px-2.5 !py-1 bg-emerald-100 text-emerald-800 border-emerald-300">Presente</Badge>
                            ) : (
                              <Badge variant="error" className="shrink-0 whitespace-nowrap !px-2.5 !py-1">Falta</Badge>
                            )}
                            {e.id !== sessionLeader?.id && (
                              <button
                                type="button"
                                title={`Remover ${e.name} da chamada`}
                                aria-label={`Remover ${e.name} da chamada`}
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setEvaluatorToRemove(e);
                                }}
                                className="flex h-7 w-7 items-center justify-center rounded-full border border-border/80 bg-white/90 text-xs font-bold text-text-secondary transition hover:border-error hover:bg-error-light hover:text-error cursor-pointer"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    )}
                  </div>
                )}
              </>
            )}
          </Card>
        )}

        {/* PASSO 2: FORMAÇÃO E AVALIAÇÃO DE GRUPOS NA MESMA TELA */}
        {currentStep === "grupos" && (
          isCurrentEvaluatorAbsent ? (
            <Card className="flex flex-col items-center justify-center py-12 text-center gap-3 border-red-200 bg-red-50/50">
              <div className="h-12 w-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-xl font-bold">
                ⚠️
              </div>
              <h3 className="text-lg font-bold text-text-primary">Acesso Indisponível à Banca</h3>
              <p className="text-sm text-text-secondary max-w-md">
                Você foi marcado como ausente (Falta) na chamada desta dinâmica.
              </p>
              <p className="text-xs text-slate-500 max-w-md">
                Apenas avaliadores presentes têm permissão para participar da formação dos grupos e lançar notas de avaliação. Caso tenha chegado agora, contate o Líder da Banca para reabrir a chamada.
              </p>
            </Card>
          ) : (
            <div className="flex flex-col gap-4">

              {evalsPermissionError && (
                <div className="rounded-xl border border-warning/60 bg-warning-light/40 p-3 text-xs text-text-primary">
                  <strong>Aviso de sincronização:</strong> O Firestore bloqueou a leitura em tempo real das notas para esta conta (<code>permission-denied</code>). Se ela for de um membro (+6m), confira se o campo numérico <code>semestreIngressoIndex</code> está preenchido no documento do usuário.
                </div>
              )}

              {/* Barra de Controles Gerais dos Grupos */}
              <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 py-4">
                <div>
                  <h3 className="text-lg font-bold text-text-primary">Passo 2: Formação e Avaliação dos Grupos</h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Trainees presentes: {candidates.filter((c) => c.isPresent).length} • Avaliadores presentes: {presentEvaluatorIds.length}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {isUserLeader && (
                    <Button variant="secondary" onClick={async () => {
                      setCurrentStep("chamada");
                      try {
                        await updateDoc(doc(db, 'dynamic_sessions', id), {
                          currentStep: 'chamada'
                        });
                      } catch (err) {
                        console.error("[DynamicExecution] Erro ao salvar reabertura da chamada:", err);
                      }
                    }}>
                      Reabrir Chamada
                    </Button>
                  )}
                  {isUserLeader && (
                    <Button
                      variant="secondary"
                      onClick={handleRandomizeGroups}
                      disabled={hasAnyEvaluation}
                      title={hasAnyEvaluation ? 'Não é possível re-sortear após avaliações iniciadas' : ''}
                    >
                      Sorteio Aleatório
                    </Button>
                  )}
                </div>
              </Card>

              {/* Lista dos Grupos em destaque total na tela */}
              <div className="space-y-4">
                {groups.map((group) => {
                  // DIDÁTICO: Apenas membros PRESENTES são exibidos como integrantes ativos do grupo
                  const groupMembers = candidates.filter((c) => group.candidateIds.includes(c.id) && c.isPresent);
                  const isFinalized = group.status === "finalizado";
                  const unevaluatedCandidates = getGroupUnevaluatedCandidates(group);
                  const isFullyEvaluated = isGroupFullyEvaluated(group);
                  const isEvaluatingThisGroup = evaluatingGroupId === group.id;
                  const isCollapsed = collapsedGroupIds.has(group.id);
                  const isDragTarget = dragOverGroupId === group.id;
                  const draggable = canDragFromGroup(group);

                  return (
                    <Card
                      key={group.id}
                      className={`
                      transition-all duration-300 border-2
                      ${isFinalized
                          ? "border-emerald-500 bg-emerald-50/50 shadow-sm"
                          : isDragTarget
                            ? "border-primary border-dashed bg-primary-light/10 shadow-lg"
                            : isEvaluatingThisGroup
                              ? "border-primary bg-white shadow-md"
                              : "border-border/70 bg-white"}
                    `}
                      data-group-id={group.id}
                    >
                      {/* Cabeçalho do Card do Grupo */}
                      <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-3 mb-3">
                        <div className="flex items-center gap-2">
                          {/* Chevron de expandir/colapsar */}
                          <button
                            type="button"
                            onClick={() => toggleGroupCollapse(group.id)}
                            className="p-1 rounded-lg hover:bg-surface-muted transition-colors cursor-pointer"
                            title={isCollapsed ? "Expandir grupo" : "Recolher grupo"}
                          >
                            <svg
                              viewBox="0 0 24 24"
                              className={`h-5 w-5 text-primary transition-transform duration-200 ${isCollapsed ? '-rotate-90' : ''}`}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.5"
                            >
                              <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </button>

                          <h4 className="font-extrabold text-primary text-lg">{group.name}</h4>
                          <Badge variant="primary">{groupMembers.length} Candidatos</Badge>

                          {isFinalized && (
                            <Badge variant="success" className="bg-emerald-100 text-emerald-800 border-emerald-300">
                              Finalizado com Sucesso
                            </Badge>
                          )}
                        </div>

                        {/* Badge de status ao lado direito do header */}
                        {isFinalized && isUserLeader && (
                          <Button
                            variant="secondary"
                            onClick={() => setEvaluatingGroupId(isEvaluatingThisGroup ? null : group.id)}
                            className="text-xs"
                          >
                            {isEvaluatingThisGroup ? "Fechar Notas" : "Editar Minhas Notas"}
                          </Button>
                        )}
                      </div>

                      {/* Conteúdo do grupo (oculto quando colapsado) */}
                      {!isCollapsed && (
                        <div className="flex flex-col gap-3">
                          {/* Lista de membros com drag-and-drop */}
                          <div className="space-y-2">
                            {/* DIDÁTICO: Alerta visual quando todos os candidatos do grupo faltaram */}
                            {groupMembers.length === 0 && (
                              <div className="rounded-xl border border-warning/50 bg-warning-light/30 p-4 text-center">
                                <p className="text-xs font-bold text-warning-dark">
                                  Este grupo está vazio (nenhum candidato presente) e será encerrado sem avaliações.
                                </p>
                              </div>
                            )}
                            {groupMembers.map((member) => {
                              const memberEvals = evaluations[member.id] || {};
                              const myEvalData = currentUserId ? memberEvals[currentUserId] : null;
                              const totalEvalCount = Object.keys(memberEvals).length;
                              const completedPresentCount = presentEvaluatorIds.filter(
                                (evId) => Boolean(memberEvals[evId])
                              ).length;
                              const totalPresentEvaluators = presentEvaluatorIds.length;
                              const hasAtLeastOneEval = totalEvalCount >= 1;
                              const isBeingDragged = draggedCandidateId === member.id;

                              return (
                                <div
                                  key={member.id}
                                  className={`
                                  flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/50 p-3
                                  transition-all duration-200
                                  ${isBeingDragged ? 'opacity-40 scale-95' : ''}
                                `}
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    {/* Grip handle de arrastar — apenas este elemento inicia o drag */}
                                    {draggable && (
                                      <span
                                        className="text-text-secondary/60 text-lg select-none cursor-grab active:cursor-grabbing touch-none p-1"
                                        title="Arraste para mover de grupo"
                                        onPointerDown={(e) => handlePointerDown(e, member.id, draggable)}
                                        onPointerMove={handlePointerMove}
                                        onPointerUp={handlePointerUp}
                                        onPointerCancel={handlePointerUp}
                                      >⠿</span>
                                    )}
                                    <Avatar initials={member.initials} size="sm" />
                                    <div>
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <p className="font-bold text-text-primary text-sm">{member.name}</p>
                                        {member.pcd && (
                                          <span
                                            title="Pessoa com Deficiência (PCD)"
                                            aria-label="Pessoa com Deficiência (PCD)"
                                            className="inline-flex items-center rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800"
                                          >
                                            ♿ PCD
                                          </span>
                                        )}
                                        {member.neurodivergente &&
                                          !['nao', 'não', ''].includes(String(member.neurodivergente).trim().toLowerCase()) && (
                                            <span
                                              title={`Neurodivergência: ${member.neurodivergente}`}
                                              aria-label={`Neurodivergência: ${member.neurodivergente}`}
                                              className="inline-flex items-center rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                                            >
                                              🧠 {member.neurodivergente}
                                            </span>
                                          )}
                                        {myEvalData ? (
                                          <Badge variant="success">Sua nota: {myEvalData.notaFinal ?? myEvalData.finalScore}</Badge>
                                        ) : null}
                                        <Badge variant={hasAtLeastOneEval ? "success" : "warning"}>
                                          {hasAtLeastOneEval
                                            ? `Avaliado (${Math.max(completedPresentCount, totalEvalCount)}${totalPresentEvaluators > 0 ? `/${totalPresentEvaluators}` : ''})`
                                            : "Sem avaliação"}
                                        </Badge>
                                      </div>
                                      <p className="text-xs text-text-secondary">{getPseTeamOptionLabel(member.team)}</p>
                                    </div>
                                  </div>

                                  {/* Botão individual visível diretamente para o avaliador lançar/editar sua nota */}
                                  {(!isFinalized || isEvaluatingThisGroup) && (
                                    <Button
                                      variant={myEvalData ? "secondary" : "primary"}
                                      onClick={() => setEvaluatingCandidate(member)}
                                      className="shrink-0 text-xs"
                                    >
                                      {myEvalData ? "Editar Minha Nota" : "Avaliar Candidato"}
                                    </Button>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Drop zone hint quando arrastando */}
                          {isDragTarget && (
                            <div className="flex items-center justify-center rounded-xl border-2 border-dashed border-primary/40 bg-primary-light/10 py-4 text-xs font-bold text-primary animate-pulse">
                              Solte aqui para mover para o {group.name}
                            </div>
                          )}

                          {/* Footer do grupo: garante ao menos 1 avaliação por trainee presente */}
                          {!isFinalized && (
                            <div className="flex flex-col gap-2 pt-3 border-t border-border/60 mt-1">
                              {unevaluatedCandidates.length > 0 ? (
                                <p className="text-xs text-text-secondary">
                                  Falta pelo menos 1 avaliação para:{" "}
                                  <strong className="text-text-primary">
                                    {unevaluatedCandidates.map((c) => c.name).join(", ")}
                                  </strong>
                                </p>
                              ) : groupMembers.length > 0 ? (
                                <p className="text-xs font-semibold text-emerald-700">
                                  ✅ Todos os trainees deste grupo já possuem ao menos 1 avaliação.
                                </p>
                              ) : null}

                              {isUserLeader && (
                                <Button
                                  variant="success"
                                  disabled={!isFullyEvaluated}
                                  onClick={() => handleFinalizeGroup(group.id)}
                                  className="text-xs w-full sm:w-auto sm:self-end"
                                >
                                  Finalizar {group.name}
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>

              {/* Botão Master quando TODOS os grupos foram finalizados */}
              {allGroupsFinalized ? (
                <Card className="border-2 border-emerald-500 bg-emerald-50 py-5 text-center shadow-md animate-fade-in mt-2">
                  <h3 className="text-xl font-extrabold text-emerald-800 mb-1">
                    Todos os grupos foram avaliados e finalizados com sucesso!
                  </h3>
                  <p className="text-xs text-emerald-700 mb-4 max-w-md mx-auto">
                    As notas individuais de toda a banca avaliadora estão prontas para serem consolidadas no sistema.
                  </p>
                  {isUserLeader ? (
                    <Button variant="primary" className="mx-auto text-base px-6 py-3" onClick={handleFinalizeMasterDynamic}>
                      Encerrar e Salvar Dinâmica do Dia
                    </Button>
                  ) : (
                    <p className="text-xs font-bold text-emerald-800">
                      Aguardando o Líder da Banca encerrar a dinâmica do dia.
                    </p>
                  )}
                </Card>
              ) : null}

            </div>
          )
        )}

        {/* PASSO 3: SESSÃO FINALIZADA COM SUCESSO */}
        {currentStep === "concluido" && (
          <Card className="flex flex-col items-center justify-center py-12 text-center border-success bg-success-light/20">
            <h2 className="text-2xl font-bold text-text-primary">Dinâmica do Dia Finalizada com Sucesso!</h2>
            <p className="text-sm text-text-secondary mt-1 max-w-md">
              Todas as presenças, grupos e notas da banca avaliadora foram gravados no sistema do PSE 20{activePse?.edition}.
            </p>
            <Button variant="primary" className="mt-6" onClick={() => navigate("/admin/dinamicas")}>
              Voltar para o Painel de Dinâmicas
            </Button>
          </Card>
        )}

        {/* Modal de Avaliação do Candidato (exclusivo da nota do avaliador logado) */}
        <EvaluateCandidateModal
          isOpen={Boolean(evaluatingCandidate)}
          onClose={() => setEvaluatingCandidate(null)}
          criteria={dynamicCriteria}
          candidate={
            evaluatingCandidate
              ? {
                ...evaluatingCandidate,
                evaluation: currentUserId
                  ? evaluations[evaluatingCandidate.id]?.[currentUserId] || null
                  : null,
              }
              : null
          }
          key={`${evaluatingCandidate?.id || 'none'}_${currentUserId || 'anon'}`}
          onSave={handleSaveEvaluation}
        />

        {/* Pop-up de confirmação para remover avaliador da chamada sem contar falta */}
        <Modal
          open={Boolean(evaluatorToRemove)}
          onClose={() => {
            if (!removingEvaluator) setEvaluatorToRemove(null);
          }}
          title="Remover Avaliador da Chamada?"
          footer={
            <div className="flex flex-col sm:flex-row gap-2 justify-end">
              <Button
                type="button"
                variant="ghost"
                disabled={removingEvaluator}
                onClick={() => setEvaluatorToRemove(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={removingEvaluator}
                onClick={handleConfirmRemoveEvaluator}
              >
                {removingEvaluator ? "Removendo..." : "Sim, remover da chamada"}
              </Button>
            </div>
          }
        >
          {evaluatorToRemove && (
            <div className="flex flex-col gap-3 text-sm text-text-primary">
              <p className="leading-relaxed">
                Deseja remover <strong className="text-primary">{evaluatorToRemove.name}</strong> ({evaluatorToRemove.team}) da chamada desta sessão?
              </p>
              <div className="rounded-xl border border-border/70 bg-background p-3 text-xs text-text-secondary leading-relaxed">
                O avaliador sairá da lista desta dinâmica <strong>sem receber registro de falta</strong>. Caso precise incluí-lo novamente depois, basta buscá-lo no campo de adicionar avaliador.
              </div>
            </div>
          )}
        </Modal>

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
