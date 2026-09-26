import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, getDocs, doc, updateDoc, addDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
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
  const [pendingReschedule, setPendingReschedule] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Buscar slots de entrevista reais do Firestore
  useEffect(() => {
    async function fetchSlots() {
      if (!activePse || !user) {
        setLoading(false);
        return;
      }
      try {
        const q = query(
          collection(db, 'interview_slots'),
          where('edition', '==', activePse.edition)
        );
        const snap = await getDocs(q);
        const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setSlots(data);
        
        const mySlot = data.find(s => s.candidateId === user.id);
        
        // Query com múltiplos filtros — pode exigir índice composto no Firestore
        let activeReschedules = [];
        try {
          const resqQ = query(
            collection(db, 'reschedule_requests'),
            where('edition', '==', activePse.edition),
            where('candidateId', '==', user.id),
            where('stageType', '==', 'interview')
          );
          const resqSnap = await getDocs(resqQ);
          activeReschedules = resqSnap.docs.map(d => ({ id: d.id, ...d.data() })).filter(r => r.status === 'pendente');
        } catch (indexErr) {
          // console.warn('[TraineeInterview] Query de remarcações falhou (pode precisar de índice no Firestore):', indexErr.message);
        }
        
        if (activeReschedules.length > 0) {
           setBookingStatus("aguardando_gestor");
           setPendingReschedule({ newSlot: data.find(s => s.id === activeReschedules[0].requestedSlotId), justification: activeReschedules[0].justificativa });
           if (mySlot) setConfirmedSlotId(mySlot.id);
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
      await updateDoc(slotRef, { candidateId: user.id });
      setConfirmedSlotId(slotId);
      setBookingStatus("confirmado");
    } catch(e) {
      // console.error(e);
      alert("Erro ao agendar horário.");
    }
  };

  const handleRescheduleSubmit = async ({ newSlot, justification }) => {
    try {
      await addDoc(collection(db, 'reschedule_requests'), {
        edition: activePse.edition,
        candidateId: user.id,
        stageType: "interview",
        currentSlotId: confirmedSlotId,
        requestedSlotId: newSlot.id,
        justificativa: justification,
        status: "pendente",
        criadoEm: serverTimestamp()
      });
      setPendingReschedule({ newSlot, justification });
      setBookingStatus("aguardando_gestor");
    } catch(e) {
      // console.error(e);
      alert("Erro ao solicitar remarcação.");
    }
  };

  const activeSlot = slots.find((s) => s.id === confirmedSlotId);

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
            <DashboardHeader title="Entrevista Individual" initials="RF" />
          </div>
        </div>

        {/* Card do Status Atual do Agendamento */}
        {bookingStatus === "nao_agendado" && (
          <Card className="border-info/30 bg-info-light/30 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-text-primary text-base">Agende Sua Entrevista</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Escolha um dos horários individuais disponíveis abaixo para realizar sua entrevista no PSE.
                </p>
              </div>
              <Badge variant="info">Agendamento Pendente</Badge>
            </div>
          </Card>
        )}

        {bookingStatus === "confirmado" && (
          <Card className="border-success/30 bg-success-light/30 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-text-primary text-base">Entrevista Agendada 🎉</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Sua entrevista será em <strong className="text-text-primary">{activeSlot?.data} às {activeSlot?.horaInicio} - {activeSlot?.horaFim}</strong> no <strong className="text-text-primary">{activeSlot?.local}</strong>.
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

        {/* Lista de Horários Disponíveis */}
        <div className="flex flex-col gap-3 mt-2">
          <h2 className="text-xl font-bold text-text-primary">Horários Individuais Disponíveis</h2>

          {slots.length === 0 && (
            <Card className="p-6">
              <p className="text-sm text-text-secondary text-center">Nenhum horário de entrevista agendado para esta edição.</p>
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            {slots.map((slot) => {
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
                        <span className="font-bold text-text-primary text-sm">{slot.data ?? 'Data TBD'}</span>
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

                    <div className="text-xs text-text-secondary">
                      <span>Status: {slot.status ?? 'agendada'}</span>
                    </div>
                  </div>

                  <div>
                    {bookingStatus === "nao_agendado" && (
                      <Button
                        fullWidth
                        variant="primary"
                        onClick={() => handleConfirmBooking(slot.id)}
                      >
                        Confirmar Horário
                      </Button>
                    )}

                    {isCurrentConfirmed && (
                      <Button
                        fullWidth
                        variant="secondary"
                        onClick={() => setIsModalOpen(true)}
                      >
                        ✏️ Solicitar Remarcação
                      </Button>
                    )}

                    {bookingStatus === "confirmado" && !isCurrentConfirmed && (
                      <Button fullWidth variant="ghost" disabled className="opacity-50">
                        Ocupado
                      </Button>
                    )}

                    {bookingStatus === "aguardando_gestor" && (
                      <Button fullWidth variant="ghost" disabled className="text-warning-dark font-semibold">
                        Em Análise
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
          availableSlots={slots}
          currentSlotId={confirmedSlotId}
        />

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
