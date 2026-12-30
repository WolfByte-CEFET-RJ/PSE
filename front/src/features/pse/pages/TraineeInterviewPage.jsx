import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, getDocs, doc, getDoc, updateDoc, addDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import {
  DEFAULT_INTERVIEW_ROOM,
  isDefaultInterviewRoom,
  isOnlineInterviewSlot,
  getSlotPrivateAccess,
} from "../../../app/services/interviewService";
import { normalizeTeamRoot } from "../../../app/services/cargosService";
import { notifyUser } from "../../../app/services/notificationService";
import { Modal } from "../../../components/ui/Modal/Modal";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { navigationItems } from "../../../app/config/navigation";
import { RescheduleModal } from "../components/RescheduleModal";
import { useAuth } from "../../../app/auth/AuthContext";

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

export function TraineeInterviewPage() {
  const navigate = useNavigate();
  const { user, activePse } = useAuth();

  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);

  // Estados: 'nao_agendado' | 'confirmado' | 'aguardando_gestor'
  const [bookingStatus, setBookingStatus] = useState("nao_agendado");
  const [confirmedSlotId, setConfirmedSlotId] = useState("");
  const [hasCompletedInterview, setHasCompletedInterview] = useState(false);
  const [pendingReschedule, setPendingReschedule] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [candidateStatus, setCandidateStatus] = useState(null);
  const [myMeetingLink, setMyMeetingLink] = useState(null);
  const [dayFilter, setDayFilter] = useState("todos");
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [isUnavailableModalOpen, setIsUnavailableModalOpen] = useState(false);
  const [unavailableReason, setUnavailableReason] = useState("");
  const [sendingUnavailable, setSendingUnavailable] = useState(false);
  const [hasSentUnavailable, setHasSentUnavailable] = useState(false);

  // Buscar slots de entrevista reais do Firestore
  useEffect(() => {
    async function fetchSlots() {
      if (!activePse || !user) {
        setLoading(false);
        return;
      }
      try {
        // Verificar status e equipe do candidato na aplicação da edição atual
        let myTeamRoot = '';
        try {
          const appQ = query(
            collection(db, 'applications'),
            where('edition', '==', activePse.edition),
            where('userId', '==', user.id)
          );
          const appSnap = await getDocs(appQ);
          if (!appSnap.empty) {
            const appData = appSnap.docs[0].data();
            setCandidateStatus(appData.status);
            myTeamRoot = normalizeTeamRoot(appData.equipeDesejada);
          }
        } catch (e) {
          // ignore
        }

        const q = query(
          collection(db, 'interview_slots'),
          where('edition', '==', activePse.edition)
        );
        const snap = await getDocs(q);
        const allSlots = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        // Trainee só enxerga horários da própria equipe (ou legados "Geral" / seu próprio já agendado)
        const data = allSlots.filter((s) => {
          if (s.candidateId === user.id) return true;
          const rawTeam = s.equipe || s.team || '';
          if (!rawTeam || String(rawTeam).toLowerCase() === 'geral') return true;
          if (!myTeamRoot) return true;
          return normalizeTeamRoot(rawTeam) === myTeamRoot;
        });
        setSlots(data);
        
        const mySlot = data.find(s => s.candidateId === user.id);
        if (mySlot && (mySlot.hasPrivateLink || isOnlineInterviewSlot(mySlot.local || mySlot.location, mySlot.mode))) {
          const privateLink = await getSlotPrivateAccess(mySlot.id);
          setMyMeetingLink(privateLink);
        } else {
          setMyMeetingLink(null);
        }
        
        // Verificar se este candidato já teve a entrevista concluída ou avaliada pela banca
        let isEvaluated = false;
        try {
          const evalsQ = query(
            collection(db, 'interview_evaluations'),
            where('candidateId', '==', user.id)
          );
          const evalsSnap = await getDocs(evalsQ);
          if (!evalsSnap.empty) {
            isEvaluated = true;
          }
        } catch (e) {
          // ignore
        }

        const isSlotFinished = mySlot?.status === 'concluida';
        const interviewFinished = isEvaluated || isSlotFinished;
        setHasCompletedInterview(interviewFinished);

        // Query com múltiplos filtros — pode exigir índice composto no Firestore
        let activeReschedules = [];
        try {
          const resqQ = query(
            collection(db, 'reschedule_requests'),
            where('edition', '==', String(activePse.edition)),
            where('candidateId', '==', user.id)
          );
          const resqSnap = await getDocs(resqQ);
          activeReschedules = resqSnap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .filter(r => r.stageType === 'interview' && r.status === 'pendente');
        } catch (indexErr) {
          // console.warn('[TraineeInterview] Query de remarcações falhou:', indexErr.message);
        }
        
        if (activeReschedules.length > 0 && !interviewFinished) {
           const unavailableReq = activeReschedules.find(r => r.tipo === 'sem_disponibilidade');
           if (unavailableReq) {
             setHasSentUnavailable(true);
             setPendingReschedule({ justification: unavailableReq.justificativa, isUnavailable: true });
             setBookingStatus(mySlot ? "confirmado" : "nao_agendado");
             if (mySlot) setConfirmedSlotId(mySlot.id);
           } else {
             setBookingStatus("aguardando_gestor");
             setPendingReschedule({ newSlot: data.find(s => s.id === activeReschedules[0].requestedSlotId), justification: activeReschedules[0].justificativa });
             if (mySlot) setConfirmedSlotId(mySlot.id);
           }
        } else if (mySlot) {
           setBookingStatus("confirmado");
           setConfirmedSlotId(mySlot.id);
        } else {
           setBookingStatus("nao_agendado");
        }
      } catch (err) {
        // console.error('[TraineeInterview] Erro ao buscar slots:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchSlots();
  }, [activePse, user]);

  const handleConfirmBooking = async (slotId) => {
    try {
      const slotRef = doc(db, 'interview_slots', slotId);

      // DIDÁTICO: Checa no banco em tempo real se outro candidato agendou este horário sem que a tela tenha sido recarregada
      const freshSnap = await getDoc(slotRef);
      if (freshSnap.exists() && freshSnap.data().candidateId && freshSnap.data().candidateId !== user.id) {
        alert("Este horário acabou de ser preenchido por outro candidato! Escolha outro horário disponível.");
        setSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, ...freshSnap.data() } : s)));
        return;
      }
      // DIDÁTICO: Gravamos APENAS candidateId e status no documento público do slot.
      // Nome e e-mail nunca são salvos aqui para impedir vazamento de dados pessoais a outros candidatos.
      await updateDoc(slotRef, {
        candidateId: user.id,
        status: "agendada"
      });
      setConfirmedSlotId(slotId);
      setBookingStatus("confirmado");
      setSlots(prev =>
        prev.map(s =>
          s.id === slotId
            ? { ...s, candidateId: user.id, status: "agendada" }
            : s
        )
      );

      // DIDÁTICO: Após gravar o agendamento no banco, o candidato passa a ser o titular do slot
      // e ganha permissão nas Security Rules para buscar o link privado da videochamada (se online).
      const bookedData = freshSnap.exists() ? freshSnap.data() : slots.find((s) => s.id === slotId);
      if (bookedData?.hasPrivateLink || isOnlineInterviewSlot(bookedData?.local || bookedData?.location, bookedData?.mode)) {
        const privateLink = await getSlotPrivateAccess(slotId);
        setMyMeetingLink(privateLink);
      }
    } catch(e) {
      console.error(e);
      alert("Erro ao agendar horário.");
    }
  };

  const handleRescheduleSubmit = async ({ newSlot, justification }) => {
    if (hasCompletedInterview) {
      alert("Sua entrevista já foi concluída e avaliada pela banca. Não é permitido solicitar remarcações.");
      return;
    }
    try {
      const curSlot = slots.find((s) => s.id === confirmedSlotId);

      // DIDÁTICO: Verifica se o novo horário escolhido ainda está livre antes de enviar o pedido
      const targetSnap = await getDoc(doc(db, 'interview_slots', newSlot.id));
      if (targetSnap.exists() && targetSnap.data().candidateId && targetSnap.data().candidateId !== user.id) {
        alert("O horário selecionado acabou de ser ocupado por outro candidato. Por favor, escolha outro horário.");
        setSlots((prev) => prev.map((s) => (s.id === newSlot.id ? { ...s, ...targetSnap.data() } : s)));
        return;
      }
      const curDate = curSlot?.data || curSlot?.date || "Data atual";
      const curTime = curSlot?.time || (curSlot?.horaInicio ? `${curSlot.horaInicio} - ${curSlot.horaFim}` : "");
      const newDate = newSlot?.data || newSlot?.date || "Nova data";
      const newTime = newSlot?.time || (newSlot?.horaInicio ? `${newSlot.horaInicio} - ${newSlot.horaFim}` : "");

      await addDoc(collection(db, 'reschedule_requests'), {
        edition: String(activePse.edition),
        candidateId: user.id,
        candidateName: user.nome || user.name || "Candidato",
        candidateEmail: user.email || "",
        stageType: "interview",
        currentSlotId: confirmedSlotId,
        requestedSlotId: newSlot.id,
        currentSlot: `${curDate} às ${curTime}`,
        requestedSlot: `${newDate} às ${newTime}`,
        justificativa: justification,
        status: "pendente",
        criadoEm: serverTimestamp()
      });
      setPendingReschedule({ newSlot, justification });
      setBookingStatus("aguardando_gestor");
    } catch(e) {
      console.error('[TraineeInterview] Erro ao solicitar remarcação:', e);
      alert("Erro ao solicitar remarcação.");
    }
  };

  const handleSubmitUnavailable = async (e) => {
    e.preventDefault();
    if (!unavailableReason.trim() || sendingUnavailable || !activePse) return;
    setSendingUnavailable(true);
    try {
      await addDoc(collection(db, 'reschedule_requests'), {
        edition: String(activePse.edition),
        candidateId: user.id,
        candidateName: user.nome || user.name || "Candidato",
        candidateEmail: user.email || "",
        stageType: "interview",
        tipo: "sem_disponibilidade",
        justificativa: unavailableReason.trim(),
        status: "pendente",
        criadoEm: serverTimestamp(),
      });

      // Notifica gestores/admins ativos sobre a solicitação (não bloqueia em caso de restrição)
      try {
        const staffSnap = await getDocs(
          query(collection(db, 'users'), where('cargo', 'in', ['gestor', 'admin']))
        );
        await Promise.allSettled(
          staffSnap.docs.map((d) =>
            notifyUser(d.id, {
              title: "Trainee sem horário compatível (Entrevista)",
              description: `${user.nome || user.name || "Um candidato"} informou não poder comparecer nos horários disponíveis. Justificativa: ${unavailableReason.trim()}`,
              statusBadgeText: "Ação necessária",
              statusBadgeVariant: "warning",
              avatarInitials: "EN",
            })
          )
        );
      } catch (_notifErr) {
        // ignora caso rules restrinja listagem de users para trainee
      }

      setHasSentUnavailable(true);
      setPendingReschedule({ justification: unavailableReason.trim(), isUnavailable: true });
      setIsUnavailableModalOpen(false);
      setUnavailableReason("");
    } catch (_err) {
      alert("Não foi possível enviar sua solicitação. Tente novamente.");
    } finally {
      setSendingUnavailable(false);
    }
  };

  const uniqueDays = Array.from(
    new Set(slots.map((s) => s.data || s.date || "").filter(Boolean))
  );
  const filteredSlots = dayFilter === "todos"
    ? slots
    : slots.filter((s) => (s.data || s.date || "") === dayFilter);

  const activeSlot = slots.find((s) => s.id === confirmedSlotId);
  const myConfirmedLocation = myMeetingLink || activeSlot?.local || activeSlot?.location || DEFAULT_INTERVIEW_ROOM;
  const isMyLocationUrl = /^https?:\/\//i.test(String(myConfirmedLocation || "").trim());
  const isMyRoomDifferent = !isMyLocationUrl && !isDefaultInterviewRoom(myConfirmedLocation);

  if (loading) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-text-secondary animate-pulse">Carregando entrevistas...</p>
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
              ? 'Você registrou desistência desta edição do PSE e não possui mais acesso aos agendamentos de entrevista.'
              : 'Você não avançou para esta etapa do Processo Seletivo. Agradecemos imensamente sua dedicação e participação!'}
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
            <DashboardHeader title="Entrevista Individual" initials="RF" />
          </div>
        </div>

        {/* Card do Status Atual do Agendamento */}
        {bookingStatus === "nao_agendado" && (
          <Card className="border-info/30 bg-info-light/30 py-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-text-primary text-base">Agende Sua Entrevista</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Filtre por dia e escolha um horário (e a sala desejada). Se nenhum servir, avise a gestão.
                </p>
                {hasSentUnavailable && (
                  <p className="mt-1.5 text-[11px] font-bold text-warning">
                    ⏳ Você já avisou a gestão que não tem disponibilidade nos horários atuais.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Badge variant="info">Agendamento Pendente</Badge>
                {!hasSentUnavailable && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="!min-h-[36px] !py-1.5 !px-3 text-xs border border-warning/40"
                    onClick={() => setIsUnavailableModalOpen(true)}
                  >
                    Não tenho possibilidade nesses horários
                  </Button>
                )}
              </div>
            </div>
          </Card>
        )}

        {bookingStatus === "confirmado" && hasCompletedInterview && (
          <Card className="border-success/40 bg-success-light/30 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-text-primary text-base">Entrevista Concluída 🎉</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Sua entrevista individual em <strong className="text-text-primary">{activeSlot?.data || activeSlot?.date} às {activeSlot?.horaInicio} - {activeSlot?.horaFim}</strong> foi realizada e sua avaliação foi registrada pela banca avaliadora.
                </p>
              </div>
              <Badge variant="success">Entrevista Concluída</Badge>
            </div>
          </Card>
        )}

        {bookingStatus === "confirmado" && !hasCompletedInterview && (
          <Card className="border-success/30 bg-success-light/30 py-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-text-primary text-base">Entrevista Agendada 🎉</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Sua entrevista será em <strong className="text-text-primary">{activeSlot?.data || activeSlot?.date} às {activeSlot?.horaInicio} - {activeSlot?.horaFim}</strong>{" "}
                  {isMyLocationUrl ? (
                    <>
                      online:{" "}
                      <a
                        href={myConfirmedLocation}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-primary underline break-all"
                      >
                        Acessar sala da videochamada ↗
                      </a>
                    </>
                  ) : (
                    <>
                      no <strong className="text-text-primary">{myConfirmedLocation}</strong>.
                    </>
                  )}
                </p>
                {isMyRoomDifferent && (
                  <p className="mt-1 text-[11px] font-bold text-warning">
                    ⚠️ Atenção: esta entrevista não é na {DEFAULT_INTERVIEW_ROOM}. Confira o local: {myConfirmedLocation}.
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant="success">Confirmado</Badge>
                <Button
                  type="button"
                  variant="secondary"
                  className="!min-h-[36px] !py-1.5 !px-3 text-xs"
                  onClick={() => setIsDetailsModalOpen(true)}
                >
                  Ver detalhes
                </Button>
              </div>
            </div>
          </Card>
        )}

        {bookingStatus === "aguardando_gestor" && (
          <Card className="border-warning/40 bg-warning-light/40 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-text-primary text-base">Solicitação de Remarcação Enviada ⏳</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Pedido para <strong className="text-text-primary">{pendingReschedule?.newSlot?.data}</strong> enviado ao Gestor.
                </p>
                <div className="mt-2 rounded-lg bg-white/70 p-2.5 text-xs text-text-primary border border-warning/30">
                  <span className="font-bold text-warning-dark">Justificativa enviada:</span> "{pendingReschedule?.justification}"
                </div>
              </div>
              <Badge variant="warning">Em Análise</Badge>
            </div>
          </Card>
        )}

        {/* Lista de Horários Disponíveis + Filtro de Dias */}
        <div className="flex flex-col gap-3 mt-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-text-primary">Horários Individuais Disponíveis</h2>
            {uniqueDays.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDayFilter("todos")}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                    dayFilter === "todos"
                      ? "bg-primary text-white shadow-xs"
                      : "bg-surface-muted text-text-secondary hover:bg-border/60"
                  }`}
                >
                  Todos os dias
                </button>
                {uniqueDays.map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setDayFilter(day)}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                      dayFilter === day
                        ? "bg-primary text-white shadow-xs"
                        : "bg-surface-muted text-text-secondary hover:bg-border/60"
                    }`}
                  >
                    {day}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredSlots.length === 0 && (
            <Card className="p-6">
              <p className="text-sm text-text-secondary text-center">Nenhum horário de entrevista disponível para o filtro selecionado.</p>
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            {filteredSlots.map((slot) => {
              const isCurrentConfirmed = confirmedSlotId === slot.id && bookingStatus === "confirmado";
              const isRequestedReschedule = pendingReschedule?.newSlot?.id === slot.id && bookingStatus === "aguardando_gestor";
              const isOccupiedByOther = Boolean(slot.candidateId && slot.candidateId !== user.id);

              const slotDate = slot.data || slot.date || "Data a definir";
              const slotTime = slot.time || (slot.horaInicio ? `${slot.horaInicio} - ${slot.horaFim}` : "Horário a definir");
              const rawSlotLoc = slot.local || slot.location || "Local a definir";
              const isSlotOnline = Boolean(slot.hasPrivateLink || isOnlineInterviewSlot(rawSlotLoc, slot.mode));

              // DIDÁTICO: Oculta sala/link e entrevistador de horários ocupados por outros candidatos,
              // e mascara links de videochamada em horários vagos até o candidato confirmar o seu.
              const slotLoc = isOccupiedByOther
                ? "Horário reservado"
                : isCurrentConfirmed
                  ? (myMeetingLink || rawSlotLoc)
                  : isSlotOnline
                    ? "Sala Virtual (Link liberado ao agendar)"
                    : rawSlotLoc;
              const isCardLocUrl = isCurrentConfirmed && !hasCompletedInterview && /^https?:\/\//i.test(String(slotLoc || "").trim());
              const slotInterviewer = isOccupiedByOther ? null : (slot.entrevistador || slot.interviewer);

              return (
                <Card
                  key={slot.id}
                  className={`
                    flex flex-col justify-between gap-5 p-5 transition-all duration-200
                    ${isCurrentConfirmed ? "border-success bg-success-light/20 ring-2 ring-success/30" : ""}
                    ${isRequestedReschedule ? "border-warning bg-warning-light/20 ring-2 ring-warning/30" : ""}
                    ${isOccupiedByOther ? "opacity-60 bg-surface-muted/50 border-border/60" : ""}
                  `}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CalendarIcon />
                        <span className="font-bold text-text-primary text-sm">{slotDate}</span>
                      </div>
                      {isCurrentConfirmed && (
                        <Badge variant="success">
                          {hasCompletedInterview ? "Concluída" : "Seu Horário"}
                        </Badge>
                      )}
                      {isRequestedReschedule && <Badge variant="warning">Solicitado</Badge>}
                      {isOccupiedByOther && <Badge variant="secondary">Ocupado 🔒</Badge>}
                      {!isOccupiedByOther && !isCurrentConfirmed && !isRequestedReschedule && (
                        <Badge variant="info">Disponível</Badge>
                      )}
                    </div>

                    <div className="rounded-xl border border-border/60 bg-background/60 p-3">
                      <p className="text-lg font-bold font-headline text-primary">{slotTime}</p>
                      <div className="flex items-center gap-1.5 text-xs text-text-secondary mt-1">
                        <LocationIcon />
                        {isCardLocUrl ? (
                          <a
                            href={slotLoc}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-primary underline break-all"
                          >
                            Acessar sala virtual ↗
                          </a>
                        ) : (
                          <span>{slotLoc}</span>
                        )}
                      </div>
                      {!isOccupiedByOther && !isSlotOnline && !isDefaultInterviewRoom(slotLoc) && (
                        <p className="mt-1.5 text-[11px] font-bold text-warning">
                          ⚠️ Outra sala (diferente da {DEFAULT_INTERVIEW_ROOM})
                        </p>
                      )}
                    </div>

                    <div className="text-xs text-text-secondary">
                      <span>
                        {isOccupiedByOther
                          ? "Indisponível para agendamento"
                          : slotInterviewer
                            ? `Entrevistador: ${slotInterviewer}`
                            : "Entrevista Individual"}
                      </span>
                    </div>
                  </div>

                  <div>
                    {isOccupiedByOther ? (
                      <Button fullWidth variant="ghost" disabled className="opacity-60 font-semibold cursor-not-allowed">
                        Ocupado 🔒
                      </Button>
                    ) : bookingStatus === "nao_agendado" ? (
                      <Button
                        fullWidth
                        variant="primary"
                        onClick={() => handleConfirmBooking(slot.id)}
                      >
                        Confirmar Horário
                      </Button>
                    ) : isCurrentConfirmed ? (
                      hasCompletedInterview ? (
                        <div className="flex flex-col gap-1">
                          <Button
                            fullWidth
                            variant="secondary"
                            disabled
                            className="bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold opacity-100 cursor-not-allowed text-xs"
                          >
                            ✓ Entrevista Concluída
                          </Button>
                          <span className="text-[10px] text-center text-text-secondary">
                            Avaliação registrada. Remarcação encerrada.
                          </span>
                        </div>
                      ) : (
                        <Button
                          fullWidth
                          variant="secondary"
                          onClick={() => setIsModalOpen(true)}
                        >
                          ✏️ Solicitar Remarcação
                        </Button>
                      )
                    ) : isRequestedReschedule ? (
                      <Button fullWidth variant="ghost" disabled className="text-warning-dark font-semibold">
                        Em Análise (Solicitado)
                      </Button>
                    ) : (
                      <Button fullWidth variant="ghost" disabled className="opacity-50">
                        Disponível
                      </Button>
                    )}
                  </div>

                </Card>
              );
            })}
          </div>
        </div>

        {/* Modal Ver Detalhes da Entrevista Agendada */}
        <Modal
          isOpen={isDetailsModalOpen}
          onClose={() => setIsDetailsModalOpen(false)}
          title="Detalhes da Sua Entrevista"
        >
          {activeSlot ? (
            <div className="flex flex-col gap-3 text-sm">
              <div className="rounded-xl border border-border/70 bg-background p-3.5 space-y-1.5">
                <p><strong>📅 Data:</strong> {activeSlot.data || activeSlot.date}</p>
                <p><strong>🕒 Horário:</strong> {activeSlot.time || `${activeSlot.horaInicio} - ${activeSlot.horaFim}`}</p>
                <p><strong>🎯 Modalidade:</strong> {activeSlot.mode || (isMyLocationUrl ? "Online (Remoto)" : "Presencial")}</p>
                <p>
                  <strong>📍 Sala / Link:</strong>{" "}
                  {isMyLocationUrl ? (
                    <a
                      href={myConfirmedLocation}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-primary underline break-all"
                    >
                      Abrir sala virtual ↗
                    </a>
                  ) : (
                    myConfirmedLocation
                  )}
                </p>
                {(activeSlot.entrevistador || activeSlot.interviewer) && (
                  <p><strong>🏛️ Avaliador(es):</strong> {activeSlot.entrevistador || activeSlot.interviewer}</p>
                )}
              </div>
              {isMyRoomDifferent && (
                <div className="rounded-xl border border-warning/50 bg-warning-light/30 p-3 text-xs font-bold text-text-primary">
                  ⚠️ Atenção: esta entrevista será em uma sala diferente da padrão ({DEFAULT_INTERVIEW_ROOM}).
                </div>
              )}
              <div className="flex justify-end pt-2">
                <Button variant="primary" onClick={() => setIsDetailsModalOpen(false)}>
                  Fechar
                </Button>
              </div>
            </div>
          ) : null}
        </Modal>

        {/* Modal "Não tenho possibilidade nesses horários" */}
        <Modal
          isOpen={isUnavailableModalOpen}
          onClose={() => {
            if (!sendingUnavailable) setIsUnavailableModalOpen(false);
          }}
          title="Avisar Indisponibilidade de Horário"
        >
          <form onSubmit={handleSubmitUnavailable} className="flex flex-col gap-4">
            <p className="text-xs text-text-secondary leading-relaxed">
              Informe por que não consegue comparecer nos horários disponíveis e sugira dias/turnos em que você pode realizar sua entrevista. A gestão será notificada.
            </p>
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                Justificativa e melhores dias/horários *
              </label>
              <textarea
                rows={4}
                required
                value={unavailableReason}
                onChange={(e) => setUnavailableReason(e.target.value)}
                placeholder="Ex: Tenho aula/estágio em todos os horários exibidos. Consigo terça ou quinta à tarde (14h–17h)."
                className="w-full rounded-xl border border-border bg-background p-3 text-xs text-text-primary focus:outline-none focus:border-primary"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
              <Button
                type="button"
                variant="ghost"
                disabled={sendingUnavailable}
                onClick={() => setIsUnavailableModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={sendingUnavailable}>
                {sendingUnavailable ? "Enviando..." : "Enviar aviso à gestão"}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Modal de Remarcação */}
        <RescheduleModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleRescheduleSubmit}
          availableSlots={slots.filter((s) => !s.candidateId && s.id !== confirmedSlotId)}
          currentSlotId={confirmedSlotId}
        />

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
