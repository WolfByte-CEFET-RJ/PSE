import { useState } from "react";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";

export function CreateDynamicModal({ isOpen, onClose, onCreate }) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("");
  const [availableSeats, setAvailableSeats] = useState("10");
  const [instructor, setInstructor] = useState("");
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!date || !time || !location || !instructor) {
      setError("Por favor, preencha todos os campos obrigatórios.");
      return;
    }

    setError("");
    onCreate({
      id: `slot-${Date.now()}`,
      date,
      time,
      location,
      availableSeats: Number(availableSeats) || 10,
      instructor,
      bookedCount: 0,
      status: "agendada",
    });

    // Limpa o formulário
    setDate("");
    setTime("");
    setLocation("");
    setInstructor("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
      <div className="w-full max-w-lg rounded-3xl border border-white/80 bg-white p-6 shadow-2xl">
        
        {/* Cabeçalho do Modal */}
        <div className="flex items-center justify-between border-b border-border/60 pb-4">
          <div>
            <h2 className="text-xl font-bold text-text-primary">Criar Nova Dinâmica</h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Cadastre um novo dia e horário de avaliação para o PSE.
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

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          
          {error ? (
            <div className="rounded-xl border border-danger/40 bg-danger-light p-3 text-xs font-bold text-danger">
              ⚠️ {error}
            </div>
          ) : null}

          {/* Data */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Data da Dinâmica *
            </label>
            <Input
              placeholder="Ex: Segunda-feira, 15/08"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          {/* Horário */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Horário *
            </label>
            <Input
              placeholder="Ex: 14:00 - 17:00"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              required
            />
          </div>

          {/* Local / Sala */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Local / Sala *
            </label>
            <Input
              placeholder="Ex: Sala 02 (Bloco A) ou Link Virtual"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
            />
          </div>

          {/* Limite de Vagas e Responsáveis */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                Limite de Vagas *
              </label>
              <Input
                type="number"
                value={availableSeats}
                onChange={(e) => setAvailableSeats(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                Avaliadores / Banca *
              </label>
              <Input
                placeholder="Ex: Prof. Ricardo & Banca"
                value={instructor}
                onChange={(e) => setInstructor(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Botões */}
          <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary">
              ✨ Criar Sessão de Dinâmica
            </Button>
          </div>

        </form>

      </div>
    </div>
  );
}
