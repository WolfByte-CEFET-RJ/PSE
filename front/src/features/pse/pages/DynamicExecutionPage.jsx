import { useState, useRef, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { doc, getDoc, collection, query, where, getDocs, updateDoc, setDoc, onSnapshot, arrayUnion } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { getAttendance } from "../../../app/services/dynamicService";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { navigationItems } from "../../../app/config/navigation";
import { formatEquipeDisplayName, getPseTeamOptionLabel } from "../../../app/config/pseTeams";
import { isEligibleForEvaluator } from "../../../app/services/systemService";
import { EvaluateCandidateModal } from "../components/EvaluateCandidateModal";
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

export function DynamicExecutionPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user, activePse, activeSemester } = useAuth();

  const [sessionInfo, setSessionInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  // Etapas da execução simplificada: 'chamada' | 'grupos' | 'concluido'
  const [currentStep, setCurrentStep] = useState("chamada");
  const [attendanceSubTab, setAttendanceSubTab] = useState("trainees");

  // Lista de Candidatos e Lista de Avaliadores da Banca
  const [candidates, setCandidates] = useState([]);
  const [evaluators, setEvaluators] = useState([]);

  // Líder da Banca do Dia (definido por quem clica no botão "Assumir Líder")
  const [sessionLeader, setSessionLeader] = useState(null);

  // Grupos formados
  const [groups, setGroups] = useState([
    { id: "group-a", name: "Grupo A", candidateIds: [], status: "em_andamento" },
    { id: "group-b", name: "Grupo B", candidateIds: [], status: "em_andamento" },
  ]);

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
      }
    });

    const evalsQ = query(collection(db, 'dynamic_evaluations'), where('sessionId', '==', id));
    const unsubEvals = onSnapshot(evalsQ, (snap) => {
      const evalsMap = {};
      snap.docs.forEach((docSnap) => {
        const ed = docSnap.data();
        if (ed.candidateId) {
          evalsMap[ed.candidateId] = ed;
        }
      });
      setEvaluations((prev) => ({ ...prev, ...evalsMap }));
    });

    return () => {
      unsub();
      unsubEvals();
    };
  }, [id]);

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

            // Respeita a presença salva no Firestore se existir
            const isPresentSaved = attendanceMap[att.userId] ? attendanceMap[att.userId].presente !== false : true;

            return {
              id: att.userId, // Usando userId como id do candidato para avaliações
              applicationId,
              name: nome,
              email: perfil.email ?? '---',
              team: application.equipeDesejada ?? '---',
              matricula: perfil.matricula ?? '---',
              initials,
              isPresent: isPresentSaved,
            };
          })
        );
        setCandidates(candidatesData);

        // Buscar avaliadores aptos (Admin, Gestor, Líder, Avaliador e Membros pós-carência +6m)
        const evalQ = query(
          collection(db, 'users'),
          where('cargo', 'in', ['gestor', 'avaliador', 'admin', 'lider', 'membro'])
        );
        const evalSnap = await getDocs(evalQ);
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
            const isPresentSaved = attendanceMap[d.id] ? attendanceMap[d.id].presente !== false : true;
            const rawTeam = (data.equipes ?? [])[0];

            return {
              id: d.id,
              name: nome,
              team: rawTeam ? formatEquipeDisplayName(rawTeam) : 'Ramo IEEE',
              initials,
              isPresent: isPresentSaved,
            };
          });
        setEvaluators(evaluatorsData);

        // Buscar avaliações já salvas no Firestore para restaurar notas
        try {
          const evalsQ = query(collection(db, 'dynamic_evaluations'), where('sessionId', '==', id));
          const evalsSnap = await getDocs(evalsQ);
          const evalsMap = {};
          evalsSnap.docs.forEach(docSnap => {
            const ed = docSnap.data();
            if (ed.candidateId) {
              evalsMap[ed.candidateId] = ed;
            }
          });
          setEvaluations(evalsMap);
        } catch (evErr) {
          console.warn("[DynamicExecution] Aviso ao buscar avaliações prévias:", evErr);
        }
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

  // Modal de Avaliação de candidato individual
  const [evaluatingCandidate, setEvaluatingCandidate] = useState(null);
  const [evaluations, setEvaluations] = useState({});

  const groupLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  // Identificação do usuário logado e se é líder ou ausente
  const currentUserId = user?.id || user?.uid;
  const isUserLeader = sessionLeader?.id === currentUserId;
  const currentEvaluator = evaluators.find((e) => e.id === currentUserId);
  const isCurrentEvaluatorAbsent = currentEvaluator ? currentEvaluator.isPresent === false : false;

  // Salva no Firestore quando alguém assume ou troca a liderança da banca
  const handleClaimLeadership = async () => {
    const isCurrentlyLeader = sessionLeader?.id === currentUserId;
    const newLeader = isCurrentlyLeader
      ? null
      : {
        id: currentUserId || "leader-current",
        name: user?.name || "Avaliador",
        team: (user?.teams ?? [])[0] ?? "Ramo IEEE",
      };

    setSessionLeader(newLeader);

    // DIDÁTICO: Quando o avaliador assume a liderança, garante que ele próprio esteja marcado como Presente
    if (newLeader) {
      setEvaluators((prev) =>
        prev.map((e) => (e.id === newLeader.id ? { ...e, isPresent: true } : e))
      );
    }
    try {
      await updateDoc(doc(db, 'dynamic_sessions', id), {
        liderBancaId: newLeader ? newLeader.id : null,
        liderBancaName: newLeader ? newLeader.name : null,
      });
    } catch (err) {
      console.error("[DynamicExecution] Erro ao salvar líder da banca:", err);
    }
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
        ...evaluators.map((e) =>
          setDoc(doc(db, `dynamic_sessions/${id}/attendance`, e.id), {
            userId: e.id,
            tipo: "evaluator",
            presente: Boolean(e.isPresent),
            registradoEm: new Date(),
          })
        ),
        updateDoc(doc(db, 'dynamic_sessions', id), {
          currentStep: 'grupos',
          attendanceFinalized: true,
          groups: newGroups,
        })
      ]);
    } catch (err) {
      console.error("[DynamicExecution] Erro ao salvar chamada no Firestore:", err);
    }
  };

  // STEP 2: Sorteia candidatos presentes entre os grupos (1 grupo a cada 3 presentes)
  // Bloqueia re-sorteio se qualquer avaliação já foi feita
  const hasAnyEvaluation = Object.keys(evaluations).length > 0;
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

  // STEP 2: Mover candidato de grupo manualmente (funciona com N grupos)
  const handleMoveCandidate = (candidateId, targetGroupId) => {
    const sourceGroup = groups.find((g) => g.candidateIds.includes(candidateId));
    if (!sourceGroup || sourceGroup.id === targetGroupId) return;
    if (sourceGroup.candidateIds.length <= 1) return;

    const sourceHasEvals = sourceGroup.candidateIds.some((cId) => Boolean(evaluations[cId]));
    const targetGroup = groups.find((g) => g.id === targetGroupId);
    const targetHasEvals = targetGroup?.candidateIds.some((cId) => Boolean(evaluations[cId]));
    if (sourceHasEvals || targetHasEvals) return;
    if (sourceGroup.status === 'finalizado' || targetGroup?.status === 'finalizado') return;

    setGroups((prev) =>
      prev.map((g) => {
        if (g.id === targetGroupId) {
          return { ...g, candidateIds: [...g.candidateIds, candidateId] };
        }
        if (g.id === sourceGroup.id) {
          return { ...g, candidateIds: g.candidateIds.filter((id) => id !== candidateId) };
        }
        return g;
      })
    );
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
    if (group.candidateIds.some((cId) => Boolean(evaluations[cId]))) return false;
    if (group.candidateIds.length <= 1) return false;
    return true;
  };

  // Salvar avaliação de um candidato no estado e no Firestore
  const handleSaveEvaluation = async ({ candidateId, evaluation }) => {
    setEvaluations((prev) => ({ ...prev, [candidateId]: evaluation }));
    try {
      const evalDocId = `${id}_${candidateId}`;
      await setDoc(doc(db, 'dynamic_evaluations', evalDocId), {
        ...evaluation,
        sessionId: id,
        candidateId,
        edition: String(activePse?.edition || ''),
        avaliadoPor: user?.id || user?.uid,
        salvoEm: new Date(),
      }, { merge: true });
    } catch (err) {
      console.error("[DynamicExecution] Erro ao salvar avaliação no Firestore:", err);
    }
  };

  // Finalizar avaliação de um grupo
  const handleFinalizeGroup = async (groupId) => {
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

  // Finalizar Dinâmica do Dia Master
  const handleFinalizeMasterDynamic = async () => {
    setCurrentStep("concluido");
    try {
      await updateDoc(doc(db, 'dynamic_sessions', id), {
        status: 'concluida',
        currentStep: 'concluido',
        finalizadaEm: new Date(),
      });

      // DIDÁTICO: Computa oficialmente a ausência apenas quando a sessão da dinâmica em grupo é finalizada
      const absentCandidates = candidates.filter((c) => !c.isPresent);
      const nowIso = new Date().toISOString();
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
        ...absentCandidates
          .filter((c) => Boolean(c.applicationId))
          .map((c) =>
            updateDoc(doc(db, 'applications', c.applicationId), {
              faltasDinamica: arrayUnion({
                sessionId: id,
                sessionTitle: sessionInfo?.title || `Dinâmica ${sessionInfo?.date || ''}`,
                sessionDate: sessionInfo?.date || '',
                computadaEm: nowIso,
              }),
            })
          ),
      ]);
      if (false) await updateDoc(doc(db, 'dynamic_sessions', id), {
      });
    } catch (err) {
      console.error("[DynamicExecution] Erro ao finalizar dinâmica master:", err);
    }
  };

  // DIDÁTICO: Um grupo só é considerado totalmente avaliado se todos os membros PRESENTES foram avaliados
  const isGroupFullyEvaluated = (group) => {
    const presentMembers = group.candidateIds.filter((id) => {
      const c = candidates.find((cand) => cand.id === id);
      return c ? c.isPresent : false;
    });
    if (presentMembers.length === 0) return true;
    return presentMembers.every((id) => Boolean(evaluations[id]));
  };

  const allGroupsFinalized = groups.length > 0 && groups.every((g) => g.status === "finalizado");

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
        <Card className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-primary/30 bg-primary-light/30 py-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant="primary">{sessionInfo?.status === "em_andamento" ? "Ao Vivo" : "Em Andamento"}</Badge>
              <span className="text-xs font-bold text-text-secondary">#Sessão {id}</span>
            </div>
            <h2 className="text-xl font-bold text-text-primary mt-1">
              {sessionInfo?.title || `Dinâmica ${sessionInfo?.date || ''}`} • {sessionInfo?.time || `${sessionInfo?.horaInicio || ''} - ${sessionInfo?.horaFim || ''}`}
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Local: {sessionInfo?.local || sessionInfo?.location || "Sala a definir"} • Edição {activePse?.edition || ''}
            </p>
          </div>

          {/* Stepper Clicável dos Passos */}
          <div className="flex items-center gap-2 text-xs font-bold">
            <button
              type="button"
              onClick={() => setCurrentStep("chamada")}
              className={`px-3 py-1.5 rounded-full cursor-pointer transition-all duration-200 ${currentStep === 'chamada'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-white text-text-secondary hover:bg-white/80 hover:text-text-primary'
                }`}
            >
              1. Chamada
            </button>

            <span className="text-text-secondary">➔</span>

            <button
              type="button"
              onClick={() => setCurrentStep("grupos")}
              className={`px-3 py-1.5 rounded-full cursor-pointer transition-all duration-200 ${currentStep === 'grupos'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-white text-text-secondary hover:bg-white/80 hover:text-text-primary'
                }`}
            >
              2. Grupos & Avaliação
            </button>
          </div>
        </Card>

        {/* Banner do Líder da Banca */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 py-3 border-slate-200 bg-slate-50">
          <div>
            {sessionLeader ? (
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

          <Button
            variant={sessionLeader ? "secondary" : "primary"}
            onClick={handleClaimLeadership}
            className="shrink-0 text-xs"
          >
            {sessionLeader ? "Reivindicar / Trocar Líder" : "Assumir Líder da Banca"}
          </Button>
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
                <div className="flex items-center gap-2 border-b border-border/40 pb-2">
                  <button
                    type="button"
                    onClick={() => setAttendanceSubTab("trainees")}
                    className={`
                      rounded-full px-4 py-2 text-xs font-bold transition-all duration-200 flex items-center gap-2 cursor-pointer
                      ${attendanceSubTab === "trainees"
                        ? "bg-primary text-white shadow-xs"
                        : "bg-surface-muted text-text-secondary hover:bg-border/60"}
                    `}
                  >
                    <span>Trainees Candidatos</span>
                    <Badge variant={attendanceSubTab === "trainees" ? "secondary" : "primary"}>
                      {candidates.filter(c => c.isPresent).length}/{candidates.length}
                    </Badge>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAttendanceSubTab("evaluators")}
                    className={`
                      rounded-full px-4 py-2 text-xs font-bold transition-all duration-200 flex items-center gap-2 cursor-pointer
                      ${attendanceSubTab === "evaluators"
                        ? "bg-primary text-white shadow-xs"
                        : "bg-surface-muted text-text-secondary hover:bg-border/60"}
                    `}
                  >
                    <span>Banca / Avaliadores</span>
                    <Badge variant={attendanceSubTab === "evaluators" ? "secondary" : "primary"}>
                      {evaluators.filter(e => e.isPresent).length}/{evaluators.length}
                    </Badge>
                  </button>
                </div>

                {/* LISTA 1: CHAMADA DOS TRAINEES */}
                {attendanceSubTab === "trainees" && (
                  <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                    {candidates.map((c) => (
                      <div
                        key={c.id}
                        onClick={() => toggleCandidatePresence(c.id)}
                        className={`
                      flex items-center justify-between p-4 rounded-2xl border cursor-pointer transition-all duration-200
                      ${c.isPresent ? 'border-success bg-success-light/30 shadow-xs' : 'border-danger/40 bg-danger-light/20 opacity-70'}
                    `}
                      >
                        <div className="flex items-center gap-3">
                          <Avatar initials={c.initials} size="sm" />
                          <div>
                            <p className="font-bold text-text-primary text-sm">{c.name}</p>
                            <p className="text-xs text-text-secondary">{getPseTeamOptionLabel(c.team)}</p>
                          </div>
                        </div>
                        {c.isPresent ? (
                          <Badge variant="success">Presente</Badge>
                        ) : (
                          <Badge variant="danger">Falta</Badge>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* LISTA 2: CHAMADA DA BANCA / AVALIADORES */}
                {attendanceSubTab === "evaluators" && (
                  <div className="space-y-3">
                    <div className="rounded-xl bg-slate-100 p-3 border border-slate-200 text-xs text-slate-700">
                      <strong>Importante:</strong> Se algum avaliador faltar, marque <strong>Falta</strong>. O sistema removerá automaticamente as notas pendentes dele para que a dinâmica não fique travada.
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                      {[...evaluators]
                        .sort((a, b) => {
                          if (a.id === sessionLeader?.id) return -1;
                          if (b.id === sessionLeader?.id) return 1;
                          if (a.id === currentUserId) return -1;
                          if (b.id === currentUserId) return 1;
                          return 0;
                        })
                        .map((e) => (
                        <div
                          key={e.id}
                          onClick={() => toggleEvaluatorPresence(e.id)}
                          className={`
                        flex items-center justify-between p-4 rounded-2xl border cursor-pointer transition-all duration-200
                        ${e.isPresent ? 'border-emerald-500 bg-emerald-50/60 shadow-xs' : 'border-danger/40 bg-danger-light/20 opacity-70'}
                        ${e.id === sessionLeader?.id ? 'ring-2 ring-primary/50 !border-primary bg-primary-light/20' : ''}
                      `}
                        >
                          <div className="flex items-center gap-3">
                            <Avatar initials={e.initials} size="sm" />
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="font-bold text-text-primary text-sm">{e.name}</p>
                                {e.id === sessionLeader?.id && (
                                  <Badge variant="primary">
                                    {e.id === currentUserId ? "Líder (Você)" : "Líder"}
                                  </Badge>
                                )}
                                {e.id !== sessionLeader?.id && e.id === currentUserId && (
                                  <Badge variant="info">Você</Badge>
                                )}
                              </div>
                              <p className="text-xs text-text-secondary">Banca • {e.team}</p>
                            </div>
                          </div>
                          {e.isPresent ? (
                            <Badge variant="success" className="bg-emerald-100 text-emerald-800 border-emerald-300">Presente</Badge>
                          ) : (
                            <Badge variant="danger">Falta</Badge>
                          )}
                        </div>
                      ))}
                    </div>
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

              {/* Barra de Controles Gerais dos Grupos */}
              <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 py-4">
                <div>
                  <h3 className="text-lg font-bold text-text-primary">Passo 2: Formação e Avaliação dos Grupos</h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Trainees presentes: {candidates.filter((c) => c.isPresent).length} • Avaliadores presentes: {evaluators.filter((e) => e.isPresent).length}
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
                        {isFinalized && (
                          <Button
                            variant="secondary"
                            onClick={() => setEvaluatingGroupId(isEvaluatingThisGroup ? null : group.id)}
                            className="text-xs"
                          >
                            {isEvaluatingThisGroup ? "Fechar Notas" : "Ver / Editar Notas"}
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
                              const evalData = evaluations[member.id];
                              const isBeingDragged = draggedCandidateId === member.id;

                              return (
                                <div
                                  key={member.id}
                                  className={`
                                  flex items-center justify-between rounded-xl border border-border/60 bg-background/50 p-3
                                  transition-all duration-200
                                  ${isBeingDragged ? 'opacity-40 scale-95' : ''}
                                `}
                                >
                                  <div className="flex items-center gap-3">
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
                                      <div className="flex items-center gap-2">
                                        <p className="font-bold text-text-primary text-sm">{member.name}</p>
                                        {evalData ? (
                                          <Badge variant="success">Nota: {evalData.notaFinal ?? evalData.finalScore}</Badge>
                                        ) : null}
                                      </div>
                                      <p className="text-xs text-text-secondary">{getPseTeamOptionLabel(member.team)}</p>
                                    </div>
                                  </div>

                                  {/* Botão de avaliar individual (aparece no modo avaliação) */}
                                  {isEvaluatingThisGroup && (
                                    <Button
                                      variant={evalData ? "secondary" : "primary"}
                                      onClick={() => setEvaluatingCandidate(member)}
                                      className="shrink-0 text-xs"
                                    >
                                      {evalData ? "Editar Nota" : "Avaliar Candidato"}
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

                          {/* Footer do grupo: Avaliar + Finalizar */}
                          {!isFinalized && (
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-3 border-t border-border/60 mt-1">
                              <Button
                                variant={isEvaluatingThisGroup ? "secondary" : "primary"}
                                onClick={() => setEvaluatingGroupId(isEvaluatingThisGroup ? null : group.id)}
                                className="text-xs flex-1"
                              >
                                {isEvaluatingThisGroup ? "Fechar Painel" : `Avaliar ${group.name}`}
                              </Button>

                              <Button
                                variant="success"
                                disabled={!isFullyEvaluated}
                                onClick={() => handleFinalizeGroup(group.id)}
                                className="text-xs flex-1"
                              >
                                Finalizar {group.name}
                              </Button>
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
                    As notas e presenças de toda a banca avaliadora estão prontas para serem consolidadas no sistema.
                  </p>
                  <Button variant="primary" className="mx-auto text-base px-6 py-3" onClick={handleFinalizeMasterDynamic}>
                    Encerrar e Salvar Dinâmica do Dia
                  </Button>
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

        {/* Modal de Avaliação do Candidato */}
        <EvaluateCandidateModal
          isOpen={Boolean(evaluatingCandidate)}
          onClose={() => setEvaluatingCandidate(null)}
          candidate={
            evaluatingCandidate
              ? {
                ...evaluatingCandidate,
                evaluation: evaluations[evaluatingCandidate.id] || null,
              }
              : null
          }
          key={evaluatingCandidate?.id || 'none'}
          onSave={handleSaveEvaluation}
        />

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
