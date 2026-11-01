import { useState } from "react";
import { Button } from "../../../components/ui/Button/Button";

export function RescheduleModal({
  isOpen,
  onClose,
  onSubmit,
  availableSlots = [],
  currentSlotId,
}) {
  const [selectedSlotId, setSelectedSlotId] = useState("");
  const [justification, setJustification] = useState("");
  const [error, setError] = useState("");

  if (!isOpen) return null;

  // DIDÁTICO: Filtrar apenas slots que:
  // 1. Não são o horário atual já agendado
  // 2. Não estão ocupados por outro candidato (se for entrevista individual)
  // 3. Têm vagas restantes se for dinâmica com controle de lotação
  const eligibleSlots = availableSlots.filter((slot) => {
    if (slot.id === currentSlotId) return false;
    if (slot.status === "concluida" || slot.currentStep === "concluido") return false;
    if (slot.candidateId) return false;
    if (slot.isEsgotado) return false;
    if (slot.vagasRestantes !== undefined && slot.vagasRestantes <= 0) return false;
    return true;
  });

  const handleSubmit = (e) => {
    e.preventDefault();

    if (eligibleSlots.length === 0) {
      setError("Não há outros horários livres disponíveis para remarcação no momento.");
      return;
    }

    if (!selectedSlotId) {
      setError("Por favor, selecione um novo horário para a remarcação.");
      return;
    }

    if (!justification.trim()) {
      setError("A justificativa é obrigatória para o gestor avaliar seu pedido.");
      return;
    }

    setError("");
    const newSlot = eligibleSlots.find((s) => s.id === selectedSlotId);
    onSubmit({ newSlot, justification });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
      <div className="w-full max-w-lg rounded-3xl border border-white/80 bg-white p-6 shadow-2xl">
        
        {/* Cabeçalho do Modal */}
        <div className="flex items-center justify-between border-b border-border/60 pb-4">
          <div>
            <h2 className="text-xl font-bold text-text-primary">Solicitar Remarcação</h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Escolha um novo horário e envie a justificativa para o Gestor.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-text-secondary hover:bg-surface-muted hover:text-text-primary"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-5">
          
          {/* Mensagem de Erro se houver */}
          {error && (
            <div className="rounded-xl border border-danger/40 bg-danger-light p-3 text-xs font-bold text-danger">
              {error}
            </div>
          )}

          {/* Escolha do Novo Horário */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-2">
              Selecione o Novo Horário Desejado
            </label>

            {eligibleSlots.length > 0 ? (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {eligibleSlots.map((slot) => {
                  const slotDate = slot.data || slot.date || "Data a definir";
                  const slotTime = slot.time || (slot.horaInicio ? `${slot.horaInicio} - ${slot.horaFim}` : "Horário a definir");
                  const rawSlotLoc = slot.local || slot.location || "Local a definir";
                  // DIDÁTICO: Mascara links de videochamada em horários livres no modal de remarcação
                  const isOnlineSlot =
                    slot.hasPrivateLink ||
                    slot.mode === "Online (Remoto)" ||
                    /^https?:\/\//i.test(String(rawSlotLoc).trim()) ||
                    /meet\.google\.com|zoom\.us|teams\.microsoft\.com/i.test(String(rawSlotLoc));
                  const slotLoc = isOnlineSlot ? "Sala Virtual (Link liberado após aprovação)" : rawSlotLoc;
                  const slotDetail = slot.vagasRestantes !== undefined
                    ? `${slot.vagasRestantes} vaga(s) restante(s)`
                    : (slot.availableSeats !== undefined
                      ? `${slot.availableSeats} vaga(s) restante(s)`
                      : (slot.interviewer ? `Entrevistador: ${slot.interviewer}` : "Horário livre disponível"));

                  return (
                    <label
                      key={slot.id}
                      className={`
                        flex items-center justify-between rounded-xl border p-3.5 cursor-pointer transition-all duration-200
                        ${selectedSlotId === slot.id
                          ? "border-primary bg-primary-light/40 shadow-xs"
                          : "border-border/70 hover:border-primary/40 bg-background/50"}
                      `}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="slotOption"
                          value={slot.id}
                          checked={selectedSlotId === slot.id}
                          onChange={() => setSelectedSlotId(slot.id)}
                          className="h-4 w-4 text-primary accent-primary"
                        />
                        <div>
                          <p className="font-bold text-text-primary text-sm">
                            {slotDate} • {slotTime}
                          </p>
                          <p className="text-xs text-text-secondary">
                            {slotLoc} • {slotDetail}
                          </p>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-warning/40 bg-warning-light/30 p-4 text-center">
                <span className="text-2xl">⏳</span>
                <p className="text-xs font-bold text-text-primary mt-1">
                  Nenhum outro horário disponível no momento.
                </p>
                <p className="text-[11px] text-text-secondary mt-1">
                  Todos os outros horários cadastrados já estão ocupados por outros candidatos, ou a organização ainda não disponibilizou novas vagas.
                </p>
              </div>
            )}
          </div>

          {/* Campo de Justificativa */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Motivo / Justificativa da Remarcação *
            </label>
            <textarea
              rows={3}
              className="w-full rounded-xl border border-border bg-background p-3 text-sm text-text-primary placeholder:text-text-secondary focus:border-primary focus:outline-none"
              placeholder="Explique ao gestor o motivo de não poder comparecer no horário atual..."
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              required
            />
          </div>

          {/* Botões do Rodapé */}
          <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={eligibleSlots.length === 0}
            >
              Enviar ao Gestor ➔
            </Button>
          </div>

        </form>

      </div>
    </div>
  );
}
