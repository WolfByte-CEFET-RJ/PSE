import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, getDocs, doc, setDoc, updateDoc, addDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Modal } from "../../../components/ui/Modal/Modal";
import { navigationItems } from "../../../app/config/navigation";
import { RescheduleModal } from "../components/RescheduleModal";
import { useAuth } from "../../../app/auth/AuthContext";

function formatDynamicDate(dateStr) {
  if (!dateStr) return 'Data TBD';
  const parts = dateStr.split('/');
  if (parts.length !== 3) return dateStr;
  const [day, month, year] = parts;
  const dateObj = new Date(year, month - 1, day);
  const weekday = dateObj.toLocaleDateString('pt-BR', { weekday: 'long' });
  const capitalizedWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${capitalizedWeekday} (${day}/${month})`;
}

function BackArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 text-primary" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function LocationIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 text-primary" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

export function TraineeDynamicPage() {
  const navigate = useNavigate();
  const { user, activePse } = useAuth();

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  // Estados: 'nao_agendado' | 'confirmado' | 'aguardando_gestor' | 'rejeitado'
  const [bookingStatus, setBookingStatus] = useState("nao_agendado");
  const [confirmedSlotId, setConfirmedSlotId] = useState("");
  const [userAttendance, setUserAttendance] = useState(null);
  const [rejectedReschedule, setRejectedReschedule] = useState(null);
  const [pendingReschedule, setPendingReschedule] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [slotToConfirm, setSlotToConfirm] = useState(null);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [candidateStatus, setCandidateStatus] = useState(null);
  const [pastAbsences, setPastAbsences] = useState([]);

  // Buscar sessões de dinâmica reais do Firestore
  useEffect(() => {
    async function fetchSessions() {
      if (!activePse || !user) {
        setLoading(false);
        return;
      }
      try {
        // Verificar status do candidato na aplicação da edição atual
        try {
          const appQ = query(
            collection(db, 'applications'),
            where('edition', '==', String(activePse.edition)),
            where('userId', '==', user.id)
          );
          const appSnap = await getDocs(appQ);
          if (!appSnap.empty) {
            const appData = appSnap.docs[0].data();
            setCandidateStatus(appData.status);
            if (Array.isArray(appData.faltasDinamica)) {
              setPastAbsences(appData.faltasDinamica);
            }
          }
        } catch (e) {
          // ignore
        }

        const q = query(
          collection(db, 'dynamic_sessions'),
          where('edition', '==', String(activePse.edition))
        );
        const snap = await getDocs(q);
        const rawSessions = snap.docs.map(d => ({ id: d.id, ...d.data() }));

        let mySession = null;
        let myAttendance = null;

        // DIDÁTICO: Para cada dinâmica, buscamos a lista de presença real na subcoleção attendance.
        // Isso nos permite:
        // 1. Identificar se o candidato atual já confirmou presença em alguma sessão.
        // 2. Contar com precisão quantos trainees estão inscritos para calcular as vagas restantes em tempo real.
        const enrichedSessions = await Promise.all(
          rawSessions.map(async (session) => {
            let enrolledCount = session.inscritosCount || 0;
            try {
              const attQ = query(
                collection(db, `dynamic_sessions/${session.id}/attendance`),
                where('tipo', '==', 'trainee')
              );
              const attSnap = await getDocs(attQ);
              // DIDÁTICO: Ignora registros antigos já remarcados para não travar o candidato na sessão que faltou
              const activeAttDocs = attSnap.docs.filter((d) => d.data().statusRemarcacao !== 'remarcado');
              enrolledCount = activeAttDocs.length;

              // Identifica se o usuário logado está nesta sessão
              const userAttDoc = activeAttDocs.find((d) => {
                const attData = d.data();
                return (attData.userId || d.id) === user.id;
              });
              if (userAttDoc) {
                mySession = session;
                myAttendance = userAttDoc.data();
              }
            } catch (attErr) {
              // Em caso de falha de conexão, mantém fallback
            }

            const maxLimit = Number(session.maxLimit ?? session.maxVagas ?? session.availableSeats ?? 10);
            const vagasRestantes = Math.max(0, maxLimit - enrolledCount);
            const isEsgotado = enrolledCount >= maxLimit;

            return {
              ...session,
              maxLimit,
              maxVagas: maxLimit,
              enrolledCount,
              vagasRestantes,
              isEsgotado,
            };
          })
        );

        setSessions(enrichedSessions);
        setUserAttendance(myAttendance);

        // Query com múltiplos campos -- pode exigir índice composto no Firestore
        // Se falhar, cai no catch e o loading é liberado
        let allReschedules = [];
        try {
          const resqQ = query(
            collection(db, 'reschedule_requests'),
            where('edition', '==', String(activePse.edition)),
            where('candidateId', '==', user.id),
            where('stageType', '==', 'dynamic')
          );
          const resqSnap = await getDocs(resqQ);
          allReschedules = resqSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (indexErr) {
          console.warn('[TraineeDynamic] Query de remarcações falhou:', indexErr.message);
        }

        const pendingReq = allReschedules.find(r => r.status === 'pendente');
        const rejectedReq = allReschedules.find(r => r.status === 'recusado' && !r.ciente);

        if (rejectedReq) {
          setRejectedReschedule(rejectedReq);
        } else {
          setRejectedReschedule(null);
        }

        if (pendingReq) {
          setBookingStatus("aguardando_gestor");
          setPendingReschedule({ newSlot: enrichedSessions.find(s => s.id === pendingReq.requestedSlotId), justification: pendingReq.justificativa });
          if (mySession) setConfirmedSlotId(mySession.id);
        } else if (mySession) {
          // Mantém o userAttendance carregado do banco (myAttendance)
        setBookingStatus("confirmado");
          setConfirmedSlotId(mySession.id);
        } else {
          setBookingStatus("nao_agendado");
        }
      } catch (err) {
        console.error('[TraineeDynamic] Erro ao buscar sessões:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchSessions();
  }, [activePse, user]);

  const openConfirmModal = (slot) => {
    setSlotToConfirm(slot);
    setConfirmModalOpen(true);
  };

  const handleConfirmBooking = async () => {
    if (!slotToConfirm || bookingLoading) return;

    // DIDÁTICO: Trava de segurança para impedir confirmação se as vagas acabaram
    if (slotToConfirm.isEsgotado) {
      alert("Desculpe, as vagas para esta dinâmica foram preenchidas.");
      setConfirmModalOpen(false);
      setSlotToConfirm(null);
      return;
    }

    setBookingLoading(true);
    try {
      // DIDÁTICO: Verifica no banco em tempo real se ainda há vagas na sessão antes de confirmar
      const attQ = query(
        collection(db, `dynamic_sessions/${slotToConfirm.id}/attendance`),
        where('tipo', '==', 'trainee')
      );
      const attSnap = await getDocs(attQ);
      const activeDocs = attSnap.docs.filter((d) => d.data().statusRemarcacao !== 'remarcado');

      // Se o trainee já possui inscrição ativa neste horário, apenas sincroniza a tela
      // (evita chamar setDoc de novo, o que viraria UPDATE e daria permission-denied nas regras)
      const myExistingActiveDoc = activeDocs.find((d) => (d.data().userId || d.id) === user.id);
      if (myExistingActiveDoc) {
        setConfirmedSlotId(slotToConfirm.id);
        setUserAttendance(myExistingActiveDoc.data());
        setBookingStatus("confirmado");
        setSessions((prev) =>
          prev.map((s) => {
            if (s.id !== slotToConfirm.id) return s;
            const maxLimit = s.maxVagas || s.availableSeats || 10;
            const enrolledCount = activeDocs.length;
            const vagasRestantes = Math.max(0, maxLimit - enrolledCount);
            return { ...s, enrolledCount, vagasRestantes, isEsgotado: vagasRestantes === 0 };
          })
        );
        return;
      }

      const currentEnrolled = activeDocs.length;
      const maxLimit = Number(slotToConfirm.maxLimit ?? slotToConfirm.maxVagas ?? slotToConfirm.availableSeats ?? 10);

      if (currentEnrolled >= maxLimit) {
        alert("As vagas desta sessão acabaram de ser preenchidas por outros candidatos! Escolha outro horário.");
        setSessions((prev) =>
          prev.map((s) =>
            s.id === slotToConfirm.id
              ? { ...s, enrolledCount: currentEnrolled, vagasRestantes: 0, isEsgotado: true }
              : s
          )
        );
        return;
      }

      const attRef = doc(db, `dynamic_sessions/${slotToConfirm.id}/attendance`, user.id);
      await setDoc(attRef, {
        userId: user.id,
        tipo: "trainee",
        presente: false,
        registradoEm: serverTimestamp()
      });

      // Também incrementa inscritosCount (wrapped em try/catch para evitar FirebaseError de permission)
      try {
        const sessionRef = doc(db, 'dynamic_sessions', slotToConfirm.id);
        const newCount = (slotToConfirm.inscritosCount || 0) + 1;
        await updateDoc(sessionRef, { inscritosCount: newCount });
      } catch (_updateErr) {
        // Sem permissão para atualizar inscritosCount; o gestor recalcula pela subcoleção attendance.
      }

      // DIDÁTICO: Atualiza o estado local imediatamente com o novo número de vagas
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id === slotToConfirm.id) {
            const newEnrolled = currentEnrolled + 1;
            const sMax = Number(s.maxLimit ?? s.maxVagas ?? s.availableSeats ?? 10);
            const newVagasRestantes = Math.max(0, sMax - newEnrolled);
            return {
              ...s,
              enrolledCount: newEnrolled,
              vagasRestantes: newVagasRestantes,
              isEsgotado: newVagasRestantes === 0,
            };
          }
          return s;
        })
      );

      setConfirmedSlotId(slotToConfirm.id);
      setUserAttendance({ userId: user.id, tipo: "trainee", presente: false });
      setBookingStatus("confirmado");
    } catch (e) {
      console.error("[TraineeDynamic] Erro ao confirmar presença:", e);
      const detalhe = e?.code === "permission-denied"
        ? "Sem permissão para registrar sua presença nesta sessão. Atualize a página e tente novamente."
        : "Erro ao confirmar presença. Verifique sua conexão e tente novamente.";
      alert(detalhe);
    } finally {
      setBookingLoading(false);
      setConfirmModalOpen(false);
      setSlotToConfirm(null);
    }
  };

  const handleDismissRejection = async () => {
    if (!rejectedReschedule) return;
    try {
      await updateDoc(doc(db, 'reschedule_requests', rejectedReschedule.id), {
        ciente: true
      });
    } catch (e) {
      // console.warn("Erro ao atualizar recusa no banco.", e);
    } finally {
      setRejectedReschedule(null);
    }
  };

  const activeSlot = sessions.find((s) => s.id === confirmedSlotId);
  const isSessionFinalized = activeSlot?.status === 'concluida' || activeSlot?.currentStep === 'concluido';
  const isUserPresent = userAttendance ? userAttendance.presente === true : false;
  const isUserAbsent = userAttendance ? userAttendance.presente === false : false;

  // Alunos presentes na sessão finalizada perdem o direito de remarcação
  const hasCompletedDynamic = isSessionFinalized && isUserPresent;
  // Alunos faltantes continuam podendo solicitar remarcação
  const hasMissedDynamic = isSessionFinalized && isUserAbsent;

  const handleRescheduleSubmit = async ({ newSlot, justification }) => {
    if (hasCompletedDynamic) {
      alert("Sua presença já foi confirmada e sua dinâmica foi realizada. Não é possível solicitar remarcação.");
      return;
    }
    try {
      // DIDÁTICO: Verifica no banco em tempo real se a sessão solicitada ainda possui vagas antes de enviar o pedido
      const targetAttSnap = await getDocs(
        query(collection(db, `dynamic_sessions/${newSlot.id}/attendance`), where('tipo', '==', 'trainee'))
      );
      const targetEnrolled = targetAttSnap.docs.filter(
        (d) => d.data().statusRemarcacao !== 'remarcado' && (d.data().userId || d.id) !== user.id
      ).length;
      const targetMax = Number(newSlot.maxLimit ?? newSlot.maxVagas ?? newSlot.availableSeats ?? 10);

      if (targetEnrolled >= targetMax) {
        alert("As vagas do horário selecionado acabaram de ser preenchidas por outros candidatos. Por favor, escolha outro horário.");
        setSessions((prev) =>
          prev.map((s) =>
            s.id === newSlot.id
              ? { ...s, enrolledCount: targetEnrolled, vagasRestantes: 0, isEsgotado: true }
              : s
          )
        );
        return;
      }

      await addDoc(collection(db, 'reschedule_requests'), {
        edition: String(activePse.edition),
        candidateId: user.id,
        candidateName: user.name,
        stageType: "dynamic",
        currentSlotId: confirmedSlotId,
        currentSlot: activeSlot?.date || "",
        requestedSlotId: newSlot.id,
        requestedSlot: newSlot.date,
        justificativa: justification,
        motivoFalta: Boolean(hasMissedDynamic),
        status: "pendente",
        criadoEm: serverTimestamp()
      });
      setPendingReschedule({ newSlot, justification });
      setBookingStatus("aguardando_gestor");
    } catch (e) {
      // console.error(e);
      alert("Erro ao solicitar remarcação.");
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-text-secondary animate-pulse">Carregando sessões...</p>
      </main>
    );
  }

  // DIDÁTICO: O encerramento oficial só ocorre quando user.pseStatus foi consolidado na virada de etapa
  const effectiveStatus = user?.pseStatus;
  if (effectiveStatus === 'reprovado' || effectiveStatus === 'desistiu') {
    return (
      <main className="min-h-screen bg-background pb-28 flex items-center justify-center p-4">
        <Card className="max-w-md text-center p-8 flex flex-col items-center gap-4 border-warning/40 bg-warning-light/20 shadow-md">
          <span className="text-5xl">{effectiveStatus === 'desistiu' ? '👋' : '💪'}</span>
          <h2 className="text-xl font-bold text-text-primary">
            {effectiveStatus === 'desistiu' ? 'Desistência Registrada' : 'Acesso Encerrado'}
          </h2>
          <p className="text-xs text-text-secondary leading-relaxed">
            {effectiveStatus === 'desistiu'
              ? 'Você registrou desistência desta edição do PSE e não possui mais acesso aos agendamentos de dinâmica.'
              : 'Você não avançou nesta etapa do Processo Seletivo. Agradecemos imensamente sua dedicação e participação!'}
          </p>
          <Button variant="primary" onClick={() => navigate('/home')}>
            Voltar para a Página Inicial
          </Button>
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">

        {/* Cabeçalho com botão de Voltar */}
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
            <DashboardHeader title="Dinâmica em Grupo" initials="RF" />
          </div>
        </div>

        {/* Card de Remarcação Recusada */}
        {rejectedReschedule && (
          <Card className="border-danger/40 bg-danger-light/20 py-4 mb-2">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-danger text-base flex items-center gap-2">
                  ❌ Remarcação Recusada
                </h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Sua solicitação de mudança para o dia <strong className="text-text-primary">{rejectedReschedule.requestedSlot}</strong> não foi aprovada pela gestão. Seu horário original foi mantido.
                </p>
              </div>
              <Button
                variant="secondary"
                onClick={handleDismissRejection}
                className="shrink-0 text-xs px-4"
              >
                Ok, entendi
              </Button>
            </div>
          </Card>
        )}

        {/* Card do Status Atual do Agendamento */}
        {bookingStatus === "nao_agendado" && (
          <Card className="border-info/30 bg-info-light/30 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-text-primary text-base">Escolha seu Horário</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Selecione um dos horários disponíveis abaixo para agendar sua participação na Dinâmica.
                </p>
              </div>
              <Badge variant="info">Agendamento Pendente</Badge>
            </div>
          </Card>
        )}

        {bookingStatus === "confirmado" && hasCompletedDynamic && (
          <Card className="border-success/40 bg-success-light/30 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-text-primary text-base">Dinâmica Encerrada — Presença Confirmada</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Sua participação na dinâmica de <strong className="text-text-primary">{formatDynamicDate(activeSlot?.date)}</strong> foi registrada com sucesso pela banca avaliadora. Agora, aguarde até o final desta etapa para a divulgação do resultado oficial.
                </p>
              </div>
              <Badge variant="success">Participação Concluída</Badge>
            </div>
          </Card>
        )}

        {bookingStatus === "confirmado" && hasMissedDynamic && (
          <Card className="border-2 !border-warning bg-warning-light/40 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-text-primary text-base">Falta Registrada na Dinâmica</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Você constou como ausente na sessão de <strong className="text-text-primary">{formatDynamicDate(activeSlot?.date)}</strong>. Solicite uma remarcação abaixo para continuar no processo seletivo.
                </p>
              </div>
              <Badge variant="warning">Ausente</Badge>
            </div>
          </Card>
        )}

        {bookingStatus === "confirmado" && !isSessionFinalized && (
          <Card className="border-success/30 bg-success-light/30 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-text-primary text-base">Presença Confirmada 🎉</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Seu agendamento foi garantido para <strong className="text-text-primary">{formatDynamicDate(activeSlot?.date)} às {activeSlot?.horaInicio} - {activeSlot?.horaFim}</strong> na <strong className="text-text-primary">{activeSlot?.local}</strong>.
                </p>
              </div>
              <Badge variant="success">Confirmado</Badge>
            </div>
          </Card>
        )}

        {bookingStatus === "aguardando_gestor" && (
          <Card className="border-warning/40 bg-warning-light/40 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-text-primary text-base">Aguardando Confirmação do Gestor ⏳</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Você solicitou a mudança para <strong className="text-text-primary">{formatDynamicDate(pendingReschedule?.newSlot?.date)}</strong>. O gestor analisará sua justificativa.
                </p>
                <div className="mt-2 rounded-lg bg-white/70 p-2.5 text-xs text-text-primary border border-warning/30">
                  <span className="font-bold text-warning-dark">Justificativa enviada:</span> "{pendingReschedule?.justification}"
                </div>
              </div>
              <Badge variant="warning">Em Análise</Badge>
            </div>
          </Card>
        )}

        {/* DIDÁTICO: Histórico de falta computada após encerramento da sessão anterior */}
        {pastAbsences.length > 0 && !hasMissedDynamic && (
          <Card className="border-2 !border-warning bg-warning-light/30 py-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-text-secondary">
                <strong className="text-danger">Registro de ausência anterior:</strong> Você teve falta computada na dinâmica de{" "}
                <strong className="text-text-primary">
                  {pastAbsences.map((f) => formatDynamicDate(f.sessionDate) || f.sessionTitle).join(", ")}
                </strong>.
              </p>
              <Badge variant="danger">Falta Computada</Badge>
            </div>
          </Card>
        )}

        {/* Lista de Cards de Horários Disponíveis */}
        <div className="flex flex-col gap-3 mt-2">
          <h2 className="text-xl font-bold text-text-primary">Horários da Dinâmica em Grupo</h2>

          {sessions.length === 0 && (
            <Card className="p-6">
              <p className="text-sm text-text-secondary text-center">Nenhuma sessão de dinâmica agendada para esta edição.</p>
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            {sessions.map((slot) => {
              const isCurrentConfirmed = confirmedSlotId === slot.id && bookingStatus === "confirmado";
              const isRequestedReschedule = pendingReschedule?.newSlot?.id === slot.id && bookingStatus === "aguardando_gestor";

              return (
                <Card
                  key={slot.id}
                  className={`
                    flex flex-col justify-between gap-5 p-5 transition-all duration-200
                    ${isCurrentConfirmed ? (hasMissedDynamic ? "border-2 !border-warning bg-warning-light/30 ring-2 ring-warning/40" : "border-success bg-success-light/20 ring-2 ring-success/30") : ""}
                    ${isRequestedReschedule ? "border-warning bg-warning-light/20 ring-2 ring-warning/30" : ""}
                  `}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CalendarIcon />
                        <span className="font-bold text-text-primary text-sm">{formatDynamicDate(slot.date)}</span>
                      </div>
                      {isCurrentConfirmed && (
                        <Badge variant={hasMissedDynamic ? "warning" : "success"}>
                          {hasMissedDynamic ? "Falta Registrada" : hasCompletedDynamic ? "Concluída" : "Seu Horário"}
                        </Badge>
                      )}
                      {isRequestedReschedule && <Badge variant="warning">Solicitado</Badge>}
                    </div>

                    <div className="rounded-xl border border-border/60 bg-background/60 p-3">
                      <p className="text-lg font-bold font-headline text-primary">{slot.horaInicio ?? '??:??'} - {slot.horaFim ?? '??:??'}</p>
                      <div className="flex items-center gap-1.5 text-xs text-text-secondary mt-1">
                        <LocationIcon />
                        <span>{slot.local ?? 'Local TBD'}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-text-secondary">
                      {/* DIDÁTICO: Exibe a quantidade exata de vagas restantes ou aviso de esgotado */}
                      {slot.isEsgotado ? (
                        <span className="font-semibold text-danger">
                          Vagas esgotadas (0 de {slot.maxVagas} disponíveis)
                        </span>
                      ) : (
                        <span>
                          Restam <strong className="text-primary font-bold">{slot.vagasRestantes}</strong> de {slot.maxVagas} vagas
                        </span>
                      )}
                      <span className="text-[11px] italic">{slot.status ?? 'agendada'}</span>
                    </div>
                  </div>

                  {/* Ações do Card */}
                  <div>
                    {bookingStatus === "nao_agendado" && (
                      (slot.status === "concluida" || slot.currentStep === "concluido") ? (
                        <Button
                          fullWidth
                          variant="ghost"
                          disabled
                          className="bg-surface-muted border border-border/60 text-text-muted cursor-not-allowed opacity-80"
                        >
                          Sessão Encerrada
                        </Button>
                      ) : slot.isEsgotado ? (
                        <Button
                          fullWidth
                          variant="ghost"
                          disabled
                          className="bg-surface-muted border border-border/60 text-text-muted cursor-not-allowed opacity-80"
                        >
                          Vagas Esgotadas
                        </Button>
                      ) : (
                        <Button
                          fullWidth
                          variant="primary"
                          onClick={() => openConfirmModal(slot)}
                        >
                          Confirmar Presença
                        </Button>
                      )
                    )}

                    {isCurrentConfirmed && (
                      hasCompletedDynamic ? (
                        <div className="flex flex-col gap-1">
                          <Button
                            fullWidth
                            variant="ghost"
                            disabled
                            className="bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold opacity-100 cursor-not-allowed text-xs"
                          >
                            ✓ Dinâmica Realizada
                          </Button>
                          <span className="text-[10px] text-center text-text-secondary">
                            Presença confirmada. Remarcação encerrada.
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <Button
                            fullWidth
                            variant="secondary"
                            onClick={() => setIsModalOpen(true)}
                          >
                            ✏️ Solicitar Remarcação
                          </Button>
                          {hasMissedDynamic && (
                            <span className="text-[10px] text-center text-warning-dark font-semibold">
                              Ausente na sessão. Solicite nova data.
                            </span>
                          )}
                        </div>
                      )
                    )}

                    {bookingStatus === "confirmado" && !isCurrentConfirmed && (
                      hasMissedDynamic && slot.status !== "concluida" && slot.currentStep !== "concluido" && !slot.isEsgotado ? (
                        <Button
                          fullWidth
                          variant="primary"
                          onClick={() => setIsModalOpen(true)}
                        >
                          Escolher Nova Data
                        </Button>
                      ) : (
                        <Button fullWidth variant="ghost" disabled className="opacity-50">
                          Indisponível
                        </Button>
                      )
                    )}
                    {false && (
                      <Button fullWidth variant="ghost" disabled className="opacity-50">
                        Indisponível
                      </Button>
                    )}

                    {bookingStatus === "aguardando_gestor" && (
                      <Button fullWidth variant="ghost" disabled className="text-warning-dark font-semibold">
                        Aguardando Aprovação
                      </Button>
                    )}
                  </div>

                </Card>
              );
            })}
          </div>
        </div>

        {/* Modal de Remarcação */}
        <RescheduleModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleRescheduleSubmit}
          availableSlots={sessions.filter(s => s.status !== 'concluida' && s.id !== confirmedSlotId)}
          currentSlotId={confirmedSlotId}
        />

        {/* Modal de Confirmação Inicial */}
        <Modal
          open={confirmModalOpen}
          title="Confirmar Presença?"
          onClose={() => setConfirmModalOpen(false)}
          position="bottom"
          footer={
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                variant="ghost"
                className="flex-1"
                disabled={bookingLoading}
                onClick={() => setConfirmModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                disabled={bookingLoading}
                onClick={handleConfirmBooking}
              >
                {bookingLoading ? "Confirmando..." : "Sim, confirmar"}
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-4 text-text-primary">
            <p>
              Você está confirmando presença para <strong className="text-primary">{formatDynamicDate(slotToConfirm?.date)} às {slotToConfirm?.horaInicio}</strong>.
            </p>
            <div className="rounded-xl border border-warning/30 bg-warning-light/30 p-4">
              <p className="text-sm font-medium text-warning-dark">
                <strong>Atenção:</strong> Após confirmar, você não poderá mudar o dia livremente.
                Caso seja necessário alterar a data depois de aceitar, você deverá escrever
                uma justificativa solicitando a remarcação para a gestão analisar.
              </p>
            </div>
          </div>
        </Modal>

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
