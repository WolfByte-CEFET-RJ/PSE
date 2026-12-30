import { useState, useEffect, useMemo } from "react";
import { Button } from "../../../components/ui/Button/Button";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { Badge } from "../../../components/ui/Badge/Badge";
import { getPseTeamOptionLabel } from "../../../app/config/pseTeams";
import { DEFAULT_DYNAMIC_CRITERIA } from "../../../app/services/dynamicService";

function clampNumericScore(value, fallback = 0) {
  const num = Number(value);
  if (Number.isNaN(num)) return fallback;
  return Math.min(5, Math.max(0, num));
}

// DIDÁTICO: Constrói o mapa inicial de notas { [criterionId]: valor } reaproveitando notas já
// salvas no novo formato (`criteriaScores`) ou nos campos legados (`comunicacao`, `lideranca`, etc.).
function buildInitialScoresMap(activeCriteria = [], evaluation = null) {
  const map = {};
  const savedList = Array.isArray(evaluation?.criteriaScores)
    ? evaluation.criteriaScores
    : [];

  activeCriteria.forEach((crit) => {
    const matchedSaved = savedList.find(
      (item) =>
        (item.id && item.id === crit.id) ||
        (item.title &&
          String(item.title).trim().toLowerCase() ===
            String(crit.title).trim().toLowerCase())
    );

    if (matchedSaved && matchedSaved.score !== undefined) {
      map[crit.id] = clampNumericScore(matchedSaved.score, crit.defaultScore ?? 4);
      return;
    }

    const legacyField = crit.legacyKey || crit.id;
    if (evaluation && legacyField && evaluation[legacyField] !== undefined) {
      map[crit.id] = clampNumericScore(evaluation[legacyField], crit.defaultScore ?? 4);
      return;
    }

    map[crit.id] = clampNumericScore(crit.defaultScore ?? 4, 4);
  });

  return map;
}

export function EvaluateCandidateModal({
  isOpen,
  onClose,
  candidate,
  onSave,
  criteria = null,
}) {
  const activeCriteria = useMemo(() => {
    if (Array.isArray(criteria) && criteria.length > 0) {
      return criteria;
    }
    return DEFAULT_DYNAMIC_CRITERIA;
  }, [criteria]);

  const [scoresById, setScoresById] = useState(() =>
    buildInitialScoresMap(activeCriteria, candidate?.evaluation)
  );
  const [parecer, setParecer] = useState(candidate?.evaluation?.parecer ?? "");

  // Sempre que abrir para outro candidato ou a lista de critérios mudar, sincroniza os campos
  useEffect(() => {
    if (candidate) {
      setScoresById(buildInitialScoresMap(activeCriteria, candidate.evaluation));
      setParecer(candidate.evaluation?.parecer ?? "");
    }
  }, [candidate, activeCriteria]);

  if (!isOpen || !candidate) return null;

  const liveAverage =
    activeCriteria.length > 0
      ? (
          activeCriteria.reduce(
            (sum, crit) => sum + clampNumericScore(scoresById[crit.id], 0),
            0
          ) / activeCriteria.length
        ).toFixed(1)
      : "0.0";

  const handleScoreChange = (criterionId, rawValue) => {
    if (rawValue === "") {
      setScoresById((prev) => ({ ...prev, [criterionId]: "" }));
      return;
    }
    const clamped = clampNumericScore(rawValue, 0);
    setScoresById((prev) => ({ ...prev, [criterionId]: clamped }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const criteriaScores = activeCriteria.map((crit) => ({
      id: crit.id,
      title: crit.title,
      score: clampNumericScore(scoresById[crit.id], 0),
    }));

    const sum = criteriaScores.reduce((acc, item) => acc + item.score, 0);
    const notaFinal =
      criteriaScores.length > 0
        ? Number((sum / criteriaScores.length).toFixed(1))
        : 0;

    // DIDÁTICO: Espelha também os 4 campos clássicos caso esses critérios ainda existam,
    // mantendo compatibilidade com relatórios e registros anteriores.
    const legacyMirror = {};
    activeCriteria.forEach((crit) => {
      const key = crit.legacyKey || crit.id;
      if (
        ["comunicacao", "lideranca", "trabalhoEquipe", "resolucaoProblemas"].includes(
          key
        )
      ) {
        legacyMirror[key] = clampNumericScore(scoresById[crit.id], 0);
      }
    });

    onSave({
      candidateId: candidate.id,
      evaluation: {
        ...legacyMirror,
        criteriaScores,
        notaFinal,
        finalScore: notaFinal,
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
                  <Badge
                    variant="info"
                    className="!px-2 !py-0.5 text-[10px]"
                    title="Pessoa com Deficiência (PCD)"
                  >
                    ♿ PCD
                  </Badge>
                )}
                {candidate.neurodivergente &&
                  !["nao", "não", ""].includes(
                    String(candidate.neurodivergente).trim().toLowerCase()
                  ) && (
                    <Badge
                      variant="warning"
                      className="!px-2 !py-0.5 text-[10px]"
                      title={`Neurodivergência: ${candidate.neurodivergente}`}
                    >
                      🧠 {candidate.neurodivergente}
                    </Badge>
                  )}
              </div>
              <p className="text-xs text-text-secondary">
                {getPseTeamOptionLabel(candidate.team)} • Matrícula: {candidate.matricula}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-text-secondary hover:bg-surface-muted hover:text-text-primary cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          <div className="flex items-center justify-between bg-primary-light/30 p-3 rounded-xl">
            <span className="text-xs font-bold uppercase text-primary">
              Ficha de Avaliação Individual
            </span>
            <div className="flex items-center gap-1.5">
              <Badge variant="info">Média: {liveAverage} / 5.0</Badge>
              <Badge variant="primary">Banca Avaliadora</Badge>
            </div>
          </div>

          {/* Lista dinâmica de critérios numéricos (0 a 5) vindos do CRUD */}
          {activeCriteria.map((crit) => (
            <div
              key={crit.id}
              className="flex items-center justify-between gap-4 rounded-xl border border-border/60 p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-text-primary">{crit.title}</p>
                {crit.description ? (
                  <p className="text-xs text-text-secondary">{crit.description}</p>
                ) : null}
              </div>
              <input
                type="number"
                min="0"
                max="5"
                step="1"
                required
                value={scoresById[crit.id] ?? ""}
                onChange={(e) => handleScoreChange(crit.id, e.target.value)}
                className="w-16 shrink-0 rounded-lg border border-border bg-background p-2 text-center font-bold text-primary focus:outline-none focus:border-primary"
              />
            </div>
          ))}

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
