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
  const [candidateStatus, setCandidateStatus] = useState(null);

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
            setCandidateStatus(appSnap.docs[0].data().status);
          }
        } catch (e) {
          // ignore
        }

        const q = query(
          collection(db, 'dynamic_sessions'),
          where('edition', '==', String(activePse.edition))
        );
        const snap = await getDocs(q);
        const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setSessions(data);

        let mySession = null;
        let myAttendance = null;
        for (const session of data) {
          const attQ = query(collection(db, `dynamic_sessions/${session.id}/attendance`), where('userId', '==', user.id));
          const attSnap = await getDocs(attQ);
          if (!attSnap.empty) {
            mySession = session;
            myAttendance = attSnap.docs[0].data();
            break;
          }
        }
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
          setPendingReschedule({ newSlot: data.find(s => s.id === pendingReq.requestedSlotId), justification: pendingReq.justificativa });
          if (mySession) setConfirmedSlotId(mySession.id);
        } else if (mySession) {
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
    if (slotToConfirm) {
      try {
        const attRef = doc(db, `dynamic_sessions/${slotToConfirm.id}/attendance`, user.id);
        await setDoc(attRef, {
          userId: user.id,
          tipo: "trainee",
          presente: false,
          registradoEm: serverTimestamp()
        });

        // Também incrementa inscritosCount (wrapped em try/catch para evitar FirebaseError de permission, já que trainees podem não ter write)
        try {
          const sessionRef = doc(db, 'dynamic_sessions', slotToConfirm.id);
          const newCount = (slotToConfirm.inscritosCount || 0) + 1;
          await updateDoc(sessionRef, { inscritosCount: newCount });
        } catch (updateErr) {
          // console.warn("Sem permissão para atualizar inscritosCount. O gestor poderá recalcular se necessário.", updateErr);
        }

        setConfirmedSlotId(slotToConfirm.id);
        setBookingStatus("confirmado");
      } catch (e) {
        // console.error(e);
        alert("Erro ao confirmar presença.");
      }
    }
    setConfirmModalOpen(false);
    setSlotToConfirm(null);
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

  // Se o candidato foi reprovado ou desistiu, perde o acesso às dinâmicas do PSE
  const effectiveStatus = user?.pseStatus || candidateStatus;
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
                <h3 className="font-bold text-text-primary text-base">Dinâmica Concluída 🎉</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Sua participação na dinâmica de <strong className="text-text-primary">{formatDynamicDate(activeSlot?.date)}</strong> foi concluída e sua presença foi confirmada pela banca avaliadora.
                </p>
              </div>
              <Badge variant="success">Presença Confirmada</Badge>
            </div>
          </Card>
        )}

        {bookingStatus === "confirmado" && hasMissedDynamic && (
          <Card className="border-danger/40 bg-danger-light/30 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-danger text-base">Falta Registrada na Dinâmica ⚠️</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Você constou como ausente na sessão de <strong className="text-text-primary">{formatDynamicDate(activeSlot?.date)}</strong>. Solicite uma remarcação abaixo para continuar no processo seletivo.
                </p>
              </div>
              <Badge variant="danger">Ausente</Badge>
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
                    ${isCurrentConfirmed ? "border-success bg-success-light/20 ring-2 ring-success/30" : ""}
                    ${isRequestedReschedule ? "border-warning bg-warning-light/20 ring-2 ring-warning/30" : ""}
                  `}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CalendarIcon />
                        <span className="font-bold text-text-primary text-sm">{formatDynamicDate(slot.date)}</span>
                      </div>
                      {isCurrentConfirmed && <Badge variant="success">Seu Horário</Badge>}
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
                      <span>Vagas: <strong className="text-text-primary">{slot.maxVagas ?? '?'}</strong></span>
                      <span className="text-[11px] italic">{slot.status ?? 'agendada'}</span>
                    </div>
                  </div>

                  {/* Ações do Card */}
                  <div>
                    {bookingStatus === "nao_agendado" && (
                      <Button
                        fullWidth
                        variant="primary"
                        onClick={() => openConfirmModal(slot)}
                      >
                        Confirmar Presença
                      </Button>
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
                            <span className="text-[10px] text-center text-danger font-semibold">
                              Ausente na sessão. Solicite nova data.
                            </span>
                          )}
                        </div>
                      )
                    )}

                    {bookingStatus === "confirmado" && !isCurrentConfirmed && (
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
                onClick={() => setConfirmModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                onClick={handleConfirmBooking}
              >
                Sim, confirmar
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
