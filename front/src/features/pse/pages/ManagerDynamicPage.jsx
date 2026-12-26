import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { collection, query, where, getDocs, doc, getDoc, updateDoc, deleteDoc, setDoc, serverTimestamp, arrayUnion, deleteField } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { getSessionsByEdition, createSession, updateSession } from "../../../app/services/dynamicService";
import { formatPseEdition } from "../../../app/services/pseService";
import { getManagerNotes, saveManagerNote } from "../../../app/services/applicationService";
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
import { getPseTeamOptionLabel } from "../../../app/config/pseTeams";
import { useAuth } from "../../../app/auth/AuthContext";
import { Can } from "../../../app/auth/Can";
import { PERMISSIONS } from "../../../app/auth/permissions";
import { ROLES } from "../../../app/auth/roles";
import { CreateDynamicModal } from "../components/CreateDynamicModal";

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
  const { hasPermission, activePse, user } = useAuth();
  // isManager: Admin/Gestor cria sessões e gerencia remarcações
  const isManager = hasPermission(PERMISSIONS.MANAGE_DYNAMIC);
  // canApprove: Gestor, Líder e Admin podem aprovar/reprovar trainees na etapa de Dinâmica
  const canApprove = hasPermission(PERMISSIONS.APPROVE_PSE_STAGE);
  // canManage: alias para uso no JSX (botão Nova Dinâmica)
  const canManage = isManager;

  const [activeTab, setActiveTab] = useState(location.state?.tab || "sessoes");
  const [sessions, setSessions] = useState([]);
  const [reschedules, setReschedules] = useState([]);
  const [loading, setLoading] = useState(true);

  // Estado do gerenciamento de aprovação dos candidatos na Etapa de Dinâmica
  const [dynamicApplicants, setDynamicApplicants] = useState([]);
  const [applicantSearch, setApplicantSearch] = useState("");
  const [applicantStatusFilter, setApplicantStatusFilter] = useState("Todos");
  const [applicantTeamFilter, setApplicantTeamFilter] = useState("Todos");

  const [selectedApplicantForDetails, setSelectedApplicantForDetails] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState(null);
  const [toastMessage, setToastMessage] = useState("");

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
        const sessionsData = await getSessionsByEdition(String(activePse.edition));
        const enrichedSessions = await Promise.all(
          sessionsData.map(async (sess) => {
            let count = sess.inscritosCount || 0;
            try {
              const attQ = query(collection(db, `dynamic_sessions/${sess.id}/attendance`), where('tipo', '==', 'trainee'));
              const attSnap = await getDocs(attQ);
              const activeAttDocs = attSnap.docs.filter((d) => d.data().statusRemarcacao !== 'remarcado');
              count = activeAttDocs.length;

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
            };
          })
        );
        setSessions(enrichedSessions);
      } catch (err) {
        console.error('[ManagerDynamic] Erro ao carregar sessões de dinâmica:', err);
      }

      // 2. Buscar solicitações de remarcação (isolado - falhas de permissão não travam a tela)
      try {
        const reschedQ = query(
          collection(db, 'reschedule_requests'),
          where('edition', '==', String(activePse.edition))
        );
        const reschedSnap = await getDocs(reschedQ);
        setReschedules(reschedSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error('[ManagerDynamic] Aviso ao buscar remarcações (verifique firestore.rules):', err);
      }

      // 3. Buscar candidatos na etapa de dinâmica e suas avaliações
      try {
        // Buscar todas as avaliações da dinâmica desta edição
        let evalsSnap;
        try {
          const evalsQ = query(
            collection(db, 'dynamic_evaluations'),
            where('edition', '==', String(activePse.edition))
          );
          evalsSnap = await getDocs(evalsQ);
        } catch (e) {
          evalsSnap = await getDocs(collection(db, 'dynamic_evaluations'));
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

            const mediaCalc = (
              (Number(evData.comunicacao || 0) +
                Number(evData.lideranca || 0) +
                Number(evData.trabalhoEquipe || 0) +
                Number(evData.resolucaoProblemas || 0)) /
              4
            );
            const notaFinalVal = Number(evData.notaFinal ?? evData.finalScore ?? mediaCalc);

            if (!evalsByCandidate[cId]) {
              evalsByCandidate[cId] = [];
            }
            evalsByCandidate[cId].push({
              id: evDoc.id,
              ...evData,
              evaluator: evaluatorName,
              comunicacao: Number(evData.comunicacao ?? 0),
              lideranca: Number(evData.lideranca ?? 0),
              trabalhoEquipe: Number(evData.trabalhoEquipe ?? 0),
              resolucaoProblemas: Number(evData.resolucaoProblemas ?? 0),
              notaFinal: Number(notaFinalVal.toFixed(1)),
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
            // DIDÁTICO: Anotação interna lida da subcoleção privada (fallback para os campos legados)
            const privateNotes = await getManagerNotes(appDoc.id);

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
  }, [activePse]);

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

      setSessions((prev) => [{ id: docRef.id, ...sessionData }, ...prev]);
      showToast(`✨ Dinâmica "${newSession.date}" criada com sucesso!`);
    } catch (err) {
      // console.error("Erro ao criar dinâmica", err);
      showToast("❌ Erro ao salvar dinâmica no banco de dados.");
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

  const handleAcceptReschedule = async (req) => {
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
        ? (targetSessionSnap.data().maxVagas || targetSessionSnap.data().availableSeats || 10)
        : 10;

      if (activeEnrolled >= maxLimit) {
        alert(
          "Conflito de vagas: a sessão solicitada já atingiu o limite máximo de vagas. Recuse a solicitação para que o candidato escolha outro dia com vagas."
        );
        return;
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

      showToast("✅ Solicitação de remarcação APROVADA com sucesso!");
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
      showToast("❌ Solicitação de remarcação recusada.");
    } catch (error) {
      showToast("❌ Erro ao atualizar o banco de dados.");
    }
    return;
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
        ? (targetSessionSnap.data().maxVagas || targetSessionSnap.data().availableSeats || 10)
        : 10;

      if (activeEnrolled >= maxLimit) {
        alert(
          "Conflito de vagas: a sessão solicitada já atingiu o limite máximo de vagas. Recuse a solicitação para que o candidato escolha outro dia com vagas."
        );
        return;
      }

      // 1. Atualiza a solicitação no Firestore
      await updateDoc(doc(db, 'reschedule_requests', req.id), {
        status: "recusado"
      });

      // 2. Atualiza a tela
      setReschedules((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: "recusado" } : r))
      );

      showToast("❌ Solicitação de remarcação recusada.");
    } catch (error) {
      // console.error("Erro ao recusar:", error);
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
          )}
        </Card>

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
        {activeTab === "sessoes" && (
          <div className="grid gap-4 md:grid-cols-3">
            {sessions.map((session) => (
              <Card
                key={session.id}
                className="flex flex-col justify-between gap-5 p-5 border-border/80 hover:border-primary/40 transition-all duration-200"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge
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
                    <span className="text-xs font-bold text-text-secondary">#Sessão {session.id}</span>
                  </div>

                  <div>
                    <h3 className="font-bold text-text-primary text-base">{session.title}</h3>
                    <p className="text-xs text-text-secondary mt-1">{session.date} • {session.time}</p>
                    <p className="text-xs text-text-secondary mt-0.5">📍 {session.location}</p>
                  </div>

                  <div className="rounded-xl bg-background p-3 border border-border/60 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Candidatos inscritos:</span>
                      <span className="font-bold text-text-primary">
                        {session.totalCandidates ?? 0}/{session.maxLimit ?? session.maxVagas ?? session.availableSeats ?? 10}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Líder da Banca:</span>
                      <span className="font-bold text-text-primary">
                        {session.liderBancaName || (session.evaluators ? session.evaluators.join(", ") : session.instructor || "Não definido")}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
                  {canManage && (
                    <Button
                      variant="secondary"
                      disabled={session.status === "concluida"}
                      title={
                        session.status === "concluida"
                          ? "Sessões concluídas não podem ser editadas"
                          : "Editar informações da sessão"
                      }
                      className="text-xs py-2 px-3 shrink-0"
                      onClick={() => {
                        setEditingSession(session);
                        setIsModalOpen(true);
                      }}
                    >
                      Editar
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    className="w-full text-xs py-2"
                    onClick={() => navigate(`/admin/dinamicas/${session.id}/execucao`)}
                  >
                    {session.status === "em_andamento" ? "Acessar Sessão Ao Vivo ➔" : "Iniciar / Ver Sessão ➔"}
                  </Button>
                </div>
              </Card>
            ))}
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
                {reschedules.filter((req) => req.status === "pendente").map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-4 rounded-2xl border border-border/70 bg-background/50"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-text-primary text-base">{req.candidateName}</span>
                        {req.motivoFalta && <Badge variant="danger">Falta na Dinâmica</Badge>}
                        {sessions.find((s) => s.id === req.requestedSlotId)?.status === "concluida" && (
                          <Badge variant="warning">Sessão Solicitada já Encerrada</Badge>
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
                          disabled={sessions.find((s) => s.id === req.requestedSlotId)?.status === "concluida"}
                          title={
                            sessions.find((s) => s.id === req.requestedSlotId)?.status === "concluida"
                              ? "A sessão solicitada já foi encerrada. Recuse o pedido."
                              : ""
                          }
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
                      flex flex-col justify-between gap-4 p-5 transition-all duration-200
                      ${applicant.status === "aprovado" ? "hover:border-success/50" : ""}
                      ${applicant.status === "reprovado" ? "opacity-80 hover:border-error/40" : ""}
                      ${applicant.status === "desistiu" ? "opacity-60 bg-surface-muted/50" : ""}
                      ${applicant.status === "pendente" ? "border-warning/40 hover:border-warning" : ""}
                      ${applicant.hasMissed && applicant.status === "pendente" ? "border-2 !border-warning bg-warning-light/15 ring-2 ring-warning/30" : ""}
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
                          {getPseTeamOptionLabel(applicant.team)}
                        </div>
                      </div>
                    </div>

                    {/* DIDÁTICO: Observação Exclusiva da Gestão/Admin */}
                    <div className="rounded-xl border border-border/70 bg-background/80 p-3">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-text-secondary mb-1">
                        Observação Interna da Gestão (Visível apenas para Gestores/Admins):
                      </label>
                      <Input
                        placeholder="Ex: Candidato forte para a WolfByte. Acompanhar no Case."
                        value={applicant.managerNote || ""}
                        onChange={(e) => handleManagerNoteChange(applicant.id, e.target.value)}
                        className="bg-white text-xs"
                      />
                    </div>

                    {/* Botões de Ação de Aprovação + Ver Pareceres da Banca */}
                    <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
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
                        <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Button
                            variant="ghost"
                            className="text-xs py-1 px-2 min-h-0 text-primary font-bold hover:underline"
                            onClick={() => setSelectedApplicantForDetails(applicant)}
                          >
                            🔍 Ver Pareceres da Banca ({applicant.evaluations?.length || 0})
                          </Button>
                          {applicant.evaluations && applicant.evaluations.length > 0 && (
                            <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">
                              Média: {(
                                applicant.evaluations.reduce((acc, ev) => acc + (ev.notaFinal || 0), 0) /
                                applicant.evaluations.length
                              ).toFixed(1)}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          {/* DIDÁTICO: Aviso discreto se a dinâmica ainda não foi concluída */}
                          {!applicant.canBeEvaluated && !applicant.hasMissed && !applicant.hasAdvanced && (
                            <span className="text-[11px] font-semibold text-text-muted bg-surface-muted px-2.5 py-1 rounded-lg border border-border/60">
                              {applicant.sessionInfo ? `Agendado (${applicant.sessionInfo.sessionDate || applicant.sessionInfo.sessionTitle})` : "Sem dinâmica agendada"}
                            </span>
                          )}

                          {/* DIDÁTICO: Aviso se o candidato constou como ausente */}
                          {applicant.hasMissed && applicant.status === "pendente" && (
                            <span className="text-[11px] font-semibold text-danger bg-danger-light px-2.5 py-1 rounded-lg border border-danger/40">
                              Ausente na sessão
                            </span>
                          )}

                          {/* Botão Aprovar: liberado apenas após conclusão da dinâmica com presença */}
                          {applicant.status !== "aprovado" && (
                            <Button
                              variant="ghost"
                              disabled={!applicant.canBeEvaluated}
                              className={`text-xs py-1 px-2 min-h-0 font-bold ${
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
                              className={`text-xs py-1 px-2 min-h-0 font-bold ${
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
                              className="text-xs py-1 px-2 min-h-0 text-text-secondary font-bold hover:bg-surface-muted"
                              onClick={() => handleApplicantStatusChange(applicant.id, "desistiu")}
                            >
                              Desistiu
                            </Button>
                          )}

                          {/* Botão Desfazer */}
                          {applicant.status !== "pendente" && (
                            <Button
                              variant="ghost"
                              className="text-xs py-1 px-2 min-h-0 text-text-muted font-bold hover:bg-surface-muted"
                              onClick={() => handleApplicantStatusChange(applicant.id, "pendente")}
                            >
                              Desfazer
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
                selectedApplicantForDetails.evaluations.map((ev, index) => (
                  <Card key={index} className="flex flex-col gap-2 p-3 bg-background border-border/80">
                    <div className="flex items-center justify-between border-b border-border/50 pb-2">
                      <span className="font-bold text-text-primary">👤 Avaliador: {ev.evaluator}</span>
                      <span className="text-[11px] font-bold text-primary bg-primary-light px-2 py-0.5 rounded-full">
                        Média: {Number(ev.notaFinal || (((ev.comunicacao + ev.lideranca + ev.trabalhoEquipe + ev.resolucaoProblemas) / 4))).toFixed(1)} / 5.0
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-white p-2 rounded-lg border border-border/50">
                      <span>Comunicação: <strong className="text-primary">{ev.comunicacao}/5</strong></span>
                      <span>Liderança: <strong className="text-primary">{ev.lideranca}/5</strong></span>
                      <span>Trabalho em Equipe: <strong className="text-primary">{ev.trabalhoEquipe}/5</strong></span>
                      <span>Resolução de Problemas: <strong className="text-primary">{ev.resolucaoProblemas}/5</strong></span>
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
                ))
              ) : (
                <Card className="py-6 text-center text-text-secondary">
                  <p className="text-sm font-semibold">Nenhum parecer preenchido para este candidato ainda.</p>
                </Card>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Botão Flutuante (FAB) para Mobile / Acesso Rápido */}
      <Can permission={PERMISSIONS.MANAGE_DYNAMIC}>
        <button
          type="button"
          onClick={() => {
            setEditingSession(null);
            setIsModalOpen(true);
          }}
          className="fixed bottom-20 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white shadow-xl hover:scale-105 active:scale-95 transition-all duration-200 sm:hidden"
          aria-label="Criar nova dinâmica"
        >
          <PlusIcon />
        </button>
      </Can>

      {/* Modal de Criação de Dinâmica */}
      <CreateDynamicModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingSession(null);
        }}
        editingSession={editingSession}
        onCreate={handleCreateSession}
        onUpdate={handleUpdateSession}
        heatmapCandidates={dynamicApplicants.filter(
          (a) =>
            a.etapaAtual === 'dinamica' &&
            !['reprovado', 'desistiu'].includes(a.status)
        )}
        pseEdition={activePse?.edition ? String(activePse.edition) : ''}
      />


      <BottomNavigation items={navigationItems} />
    </main>
  );
}
