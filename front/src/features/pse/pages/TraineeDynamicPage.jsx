import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Modal } from "../../../components/ui/Modal/Modal";
import { navigationItems } from "../../platform/home/mocks/home.data";
import { RescheduleModal } from "../components/RescheduleModal";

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

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 text-primary"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function LocationIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 text-primary"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

const mockDynamicSlots = [
  {
    id: "slot-1",
    date: "Quinta-feira, 12/08",
    time: "14:00 - 17:00",
    location: "Sala 02 (Bloco A)",
    availableSeats: 4,
    instructor: "Profa. Helena & Equipe WolfByte",
  },
  {
    id: "slot-2",
    date: "Sexta-feira, 13/08",
    time: "09:00 - 12:00",
    location: "Sala 04 (Bloco B)",
    availableSeats: 2,
    instructor: "Prof. Ricardo & Equipe WolfBotz",
  },
  {
    id: "slot-3",
    date: "Sexta-feira, 13/08",
    time: "14:00 - 17:00",
    location: "Auditório Principal",
    availableSeats: 6,
    instructor: "Banca Geral do PSE",
  },
];

export function TraineeDynamicPage() {
  const navigate = useNavigate();

  // Estados: 'nao_agendado' | 'confirmado' | 'aguardando_gestor'
  const [bookingStatus, setBookingStatus] = useState("nao_agendado");
  const [confirmedSlotId, setConfirmedSlotId] = useState("");
  const [pendingReschedule, setPendingReschedule] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [slotToConfirm, setSlotToConfirm] = useState(null);

  const openConfirmModal = (slot) => {
    setSlotToConfirm(slot);
    setConfirmModalOpen(true);
  };

  // Confirmação final após o popup
  const handleConfirmBooking = () => {
    if (slotToConfirm) {
      setConfirmedSlotId(slotToConfirm.id);
      setBookingStatus("confirmado");
    }
    setConfirmModalOpen(false);
    setSlotToConfirm(null);
  };

  // Submissão do modal de remarcação
  const handleRescheduleSubmit = ({ newSlot, justification }) => {
    setPendingReschedule({ newSlot, justification });
    setBookingStatus("aguardando_gestor");
  };

  const activeSlot = mockDynamicSlots.find((s) => s.id === confirmedSlotId);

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

        {bookingStatus === "confirmado" && (
          <Card className="border-success/30 bg-success-light/30 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-text-primary text-base">Presença Confirmada 🎉</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Seu agendamento foi garantido para <strong className="text-text-primary">{activeSlot?.date} às {activeSlot?.time}</strong> na <strong className="text-text-primary">{activeSlot?.location}</strong>.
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
                  Você solicitou a mudança para <strong className="text-text-primary">{pendingReschedule?.newSlot?.date} às {pendingReschedule?.newSlot?.time}</strong>. O gestor analisará sua justificativa.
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

          <div className="grid gap-4 md:grid-cols-3">
            {mockDynamicSlots.map((slot) => {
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
                        <span className="font-bold text-text-primary text-sm">{slot.date}</span>
                      </div>
                      {isCurrentConfirmed && <Badge variant="success">Seu Horário</Badge>}
                      {isRequestedReschedule && <Badge variant="warning">Solicitado</Badge>}
                    </div>

                    <div className="rounded-xl border border-border/60 bg-background/60 p-3">
                      <p className="text-lg font-bold font-headline text-primary">{slot.time}</p>
                      <div className="flex items-center gap-1.5 text-xs text-text-secondary mt-1">
                        <LocationIcon />
                        <span>{slot.location}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-text-secondary">
                      <span>Vagas restantes: <strong className="text-text-primary">{slot.availableSeats}</strong></span>
                      <span className="text-[11px] italic">{slot.instructor}</span>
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
          availableSlots={mockDynamicSlots}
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
              Você está confirmando presença para <strong className="text-primary">{slotToConfirm?.date} às {slotToConfirm?.time}</strong>.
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
