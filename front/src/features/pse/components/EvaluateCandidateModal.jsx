import { useState, useEffect } from "react";
import { Button } from "../../../components/ui/Button/Button";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { Badge } from "../../../components/ui/Badge/Badge";
import { getPseTeamOptionLabel } from "../../../app/config/pseTeams";

export function EvaluateCandidateModal({ isOpen, onClose, candidate, onSave }) {
  const [comunicacao, setComunicacao] = useState(candidate?.evaluation?.comunicacao ?? 4);
  const [lideranca, setLideranca] = useState(candidate?.evaluation?.lideranca ?? 3);
  const [trabalhoEquipe, setTrabalhoEquipe] = useState(candidate?.evaluation?.trabalhoEquipe ?? 5);
  const [resolucaoProblemas, setResolucaoProblemas] = useState(candidate?.evaluation?.resolucaoProblemas ?? 4);
  const [parecer, setParecer] = useState(candidate?.evaluation?.parecer ?? "");

  // Sempre que abrir para outro candidato (ou o candidato mudar), reseta para a avaliação dele ou valores padrão
  useEffect(() => {
    if (candidate) {
      setComunicacao(candidate.evaluation?.comunicacao ?? 4);
      setLideranca(candidate.evaluation?.lideranca ?? 3);
      setTrabalhoEquipe(candidate.evaluation?.trabalhoEquipe ?? 5);
      setResolucaoProblemas(candidate.evaluation?.resolucaoProblemas ?? 4);
      setParecer(candidate.evaluation?.parecer ?? "");
    }
  }, [candidate]);

  if (!isOpen || !candidate) return null;

  const handleSubmit = (e) => {
    e.preventDefault();

    // Média simples das notas dos critérios
    const notaFinal = (
      (Number(comunicacao) + Number(lideranca) + Number(trabalhoEquipe) + Number(resolucaoProblemas)) / 4
    ).toFixed(1);

    onSave({
      candidateId: candidate.id,
      evaluation: {
        comunicacao: Number(comunicacao),
        lideranca: Number(lideranca),
        trabalhoEquipe: Number(trabalhoEquipe),
        resolucaoProblemas: Number(resolucaoProblemas),
        notaFinal: Number(notaFinal),
        finalScore: Number(notaFinal),
        parecer,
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
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-lg font-bold text-text-primary">{candidate.name}</h2>
                {candidate.pcd && (
                  <Badge variant="info" className="!px-2 !py-0.5 text-[10px]" title="Pessoa com Deficiência (PCD)">
                    ♿ PCD
                  </Badge>
                )}
                {candidate.neurodivergente &&
                  !['nao', 'não', ''].includes(String(candidate.neurodivergente).trim().toLowerCase()) && (
                    <Badge
                      variant="warning"
                      className="!px-2 !py-0.5 text-[10px]"
                      title={`Neurodivergência: ${candidate.neurodivergente}`}
                    >
                      🧠 {candidate.neurodivergente}
                    </Badge>
                  )}
              </div>
              <p className="text-xs text-text-secondary">{getPseTeamOptionLabel(candidate.team)} • Matrícula: {candidate.matricula}</p>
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
              max="5"
              value={comunicacao}
              onChange={(e) => setComunicacao(e.target.value)}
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
              max="5"
              value={lideranca}
              onChange={(e) => setLideranca(e.target.value)}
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
              max="5"
              value={trabalhoEquipe}
              onChange={(e) => setTrabalhoEquipe(e.target.value)}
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
              max="5"
              value={resolucaoProblemas}
              onChange={(e) => setResolucaoProblemas(e.target.value)}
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
              value={parecer}
              onChange={(e) => setParecer(e.target.value)}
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
