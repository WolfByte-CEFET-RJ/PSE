import { useState } from "react";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";

export function CreateInterviewModal({ isOpen, onClose, onCreate }) {
  const [candidateName, setCandidateName] = useState("");
  const [team, setTeam] = useState("WolfByte (IA & Web)");
  const [date, setDate] = useState("Segunda-feira, 22/08");
  const [time, setTime] = useState("14:00 - 14:30");
  const [location, setLocation] = useState("Sala 02 (Bloco A)");
  const [interviewer, setInterviewer] = useState("Prof. Ricardo");

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!candidateName.trim()) return;

    onCreate({
      id: `int-${Date.now()}`,
      candidateName,
      team,
      date,
      time,
      location,
      interviewer,
      status: "agendada",
    });

    // Reset
    setCandidateName("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
      <div className="w-full max-w-lg rounded-3xl border border-white/80 bg-white p-6 shadow-2xl">
        
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-border/60 pb-4">
          <div>
            <h2 className="text-lg font-bold text-text-primary">Cadastrar Nova Entrevista Individual</h2>
            <p className="text-xs text-text-secondary">Crie um slot de entrevista e atribua o entrevistador responsável.</p>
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
          
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
              Nome do Candidato *
            </label>
            <Input
              value={candidateName}
              onChange={(e) => setCandidateName(e.target.value)}
              placeholder="Ex: Lucas Ferreira"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
                Equipe Desejada
              </label>
              <Input
                value={team}
                onChange={(e) => setTeam(e.target.value)}
                placeholder="Ex: WolfByte"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
                Data da Entrevista
              </label>
              <Input
                value={date}
                onChange={(e) => setDate(e.target.value)}
                placeholder="Ex: Segunda-feira, 22/08"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
                Horário da Sessão
              </label>
              <Input
                value={time}
                onChange={(e) => setTime(e.target.value)}
                placeholder="Ex: 14:00 - 14:30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
                Local / Sala / Link
              </label>
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ex: Sala 02 ou Google Meet"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
              Entrevistador Responsável
            </label>
            <Input
              value={interviewer}
              onChange={(e) => setInterviewer(e.target.value)}
              placeholder="Ex: Profa. Helena"
            />
          </div>

          {/* Rodapé */}
          <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary">
              ✨ Criar Entrevista
            </Button>
          </div>

        </form>

      </div>
    </div>
  );
}
