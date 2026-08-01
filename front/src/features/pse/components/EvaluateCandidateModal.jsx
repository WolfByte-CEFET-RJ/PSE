import { useState } from "react";
import { Button } from "../../../components/ui/Button/Button";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { Badge } from "../../../components/ui/Badge/Badge";

export function EvaluateCandidateModal({ isOpen, onClose, candidate, onSave }) {
  const [communication, setCommunication] = useState(candidate?.evaluation?.communication || 8);
  const [leadership, setLeadership] = useState(candidate?.evaluation?.leadership || 7);
  const [teamwork, setTeamwork] = useState(candidate?.evaluation?.teamwork || 9);
  const [problemSolving, setProblemSolving] = useState(candidate?.evaluation?.problemSolving || 8);
  const [comments, setComments] = useState(candidate?.evaluation?.comments || "");

  if (!isOpen || !candidate) return null;

  const handleSubmit = (e) => {
    e.preventDefault();

    // Média simples das notas dos critérios
    const finalScore = (
      (Number(communication) + Number(leadership) + Number(teamwork) + Number(problemSolving)) / 4
    ).toFixed(1);

    onSave({
      candidateId: candidate.id,
      evaluation: {
        communication: Number(communication),
        leadership: Number(leadership),
        teamwork: Number(teamwork),
        problemSolving: Number(problemSolving),
        finalScore,
        comments,
        evaluatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-white/80 bg-white p-6 shadow-2xl">
        
        {/* Cabeçalho do Modal */}
        <div className="flex items-center justify-between border-b border-border/60 pb-4">
          <div className="flex items-center gap-3">
            <Avatar initials={candidate.initials} size="md" />
            <div>
              <h2 className="text-lg font-bold text-text-primary">{candidate.name}</h2>
              <p className="text-xs text-text-secondary">{candidate.team} • Matrícula: {candidate.matricula}</p>
            </div>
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
          
          <div className="flex items-center justify-between bg-primary-light/30 p-3 rounded-xl">
            <span className="text-xs font-bold uppercase text-primary">Ficha de Avaliação Individual</span>
            <Badge variant="primary">Banca Avaliadora</Badge>
          </div>

          {/* Critério 1: Comunicação */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 p-3">
            <div>
              <p className="text-sm font-bold text-text-primary">Comunicação e Oratória</p>
              <p className="text-xs text-text-secondary">Clareza ao expressar ideias e ouvir outros.</p>
            </div>
            <input
              type="number"
              min="0"
              max="10"
              value={communication}
              onChange={(e) => setCommunication(e.target.value)}
              className="w-16 rounded-lg border border-border bg-background p-2 text-center font-bold text-primary focus:outline-none"
            />
          </div>

          {/* Critério 2: Liderança */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 p-3">
            <div>
              <p className="text-sm font-bold text-text-primary">Liderança e Proatividade</p>
              <p className="text-xs text-text-secondary">Iniciativa para conduzir tarefas no grupo.</p>
            </div>
            <input
              type="number"
              min="0"
              max="10"
              value={leadership}
              onChange={(e) => setLeadership(e.target.value)}
              className="w-16 rounded-lg border border-border bg-background p-2 text-center font-bold text-primary focus:outline-none"
            />
          </div>

          {/* Critério 3: Trabalho em Equipe */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 p-3">
            <div>
              <p className="text-sm font-bold text-text-primary">Trabalho em Equipe</p>
              <p className="text-xs text-text-secondary">Colaboração e empatia com os colegas.</p>
            </div>
            <input
              type="number"
              min="0"
              max="10"
              value={teamwork}
              onChange={(e) => setTeamwork(e.target.value)}
              className="w-16 rounded-lg border border-border bg-background p-2 text-center font-bold text-primary focus:outline-none"
            />
          </div>

          {/* Critério 4: Resolução de Problemas */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 p-3">
            <div>
              <p className="text-sm font-bold text-text-primary">Resolução de Problemas</p>
              <p className="text-xs text-text-secondary">Raciocínio lógico e criatividade técnica.</p>
            </div>
            <input
              type="number"
              min="0"
              max="10"
              value={problemSolving}
              onChange={(e) => setProblemSolving(e.target.value)}
              className="w-16 rounded-lg border border-border bg-background p-2 text-center font-bold text-primary focus:outline-none"
            />
          </div>

          {/* Comentários / Observações */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
              Observações da Banca / Parecer *
            </label>
            <textarea
              rows={2}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Digite comentários relevantes sobre o desempenho do candidato..."
              className="w-full rounded-xl border border-border bg-background p-3 text-xs text-text-primary focus:outline-none"
            />
          </div>

          {/* Rodapé */}
          <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary">
              💾 Salvar Avaliação
            </Button>
          </div>

        </form>

      </div>
    </div>
  );
}
