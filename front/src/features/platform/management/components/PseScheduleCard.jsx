import { useState, useEffect } from "react";
import { Card } from "../../../../components/ui/Card/Card";
import { Badge } from "../../../../components/ui/Badge/Badge";
import { Button } from "../../../../components/ui/Button/Button";
import { Input } from "../../../../components/ui/Input/Input";
import { useAuth } from "../../../../app/auth/AuthContext";

const defaultSchedule = [
  { id: "application", title: "Inscrição", deadlineDate: "2026-08-10", deadlineTime: "23:59" },
  { id: "group-dynamic", title: "Dinâmica em grupo", deadlineDate: "2026-08-17", deadlineTime: "23:59" },
  { id: "interview", title: "Entrevista", deadlineDate: "2026-08-24", deadlineTime: "23:59" },
  { id: "case", title: "Case", deadlineDate: "2026-08-31", deadlineTime: "23:59" },
];

export function PseScheduleCard() {
  const { activeStageId, setActiveStageId } = useAuth();

  // Modos: 'automatico' | 'manual'
  const [controlMode, setControlMode] = useState("automatico");
  const [schedule, setSchedule] = useState(defaultSchedule);
  const [showEditSchedule, setShowEditSchedule] = useState(false);
  const [toast, setToast] = useState("");

  // Estados do Modal de Confirmação
  const [pendingStageId, setPendingStageId] = useState(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const showFeedback = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  // Atualiza data/hora de uma etapa no modo automático
  const handleUpdateDeadline = (id, field, value) => {
    setSchedule((prev) =>
      prev.map((s) => (s.id === id ? { ...s, [field]: value } : s))
    );
  };

  // Determina a etapa ativa no modo automático baseado na data/hora atual
  useEffect(() => {
    if (controlMode !== "automatico") return;

    const now = new Date();
    for (let i = 0; i < schedule.length; i++) {
      const stage = schedule[i];
      const deadline = new Date(`${stage.deadlineDate}T${stage.deadlineTime}:00`);
      if (now <= deadline) {
        setActiveStageId(stage.id);
        return;
      }
    }
    setActiveStageId(schedule[schedule.length - 1].id);
  }, [controlMode, schedule, setActiveStageId]);

  // Solicitou alteração de etapa no modo manual -> Abre Modal de Confirmação
  const handleRequestStageChange = (stageId) => {
    if (stageId === activeStageId) return;
    setPendingStageId(stageId);
    setIsConfirmOpen(true);
  };

  // Confirmou alteração no modal
  const handleConfirmStageChange = () => {
    if (pendingStageId) {
      setActiveStageId(pendingStageId);
      const targetStage = schedule.find((s) => s.id === pendingStageId);
      showFeedback(`✅ Fase alterada com sucesso para: "${targetStage?.title}"!`);
    }
    setIsConfirmOpen(false);
    setPendingStageId(null);
  };

  const pendingStage = schedule.find((s) => s.id === pendingStageId);

  return (
    <Card className="rounded-[28px] border-primary/30 bg-linear-to-r from-primary-light/40 via-white to-slate-50/90 p-6 shadow-md flex flex-col gap-5">
      
      {/* Cabeçalho do Card com Seletor de Modo */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border/60 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="primary">Controle Oficial do PSE 2026</Badge>
            <span className="text-xs font-bold text-text-secondary">Painel Admin</span>
          </div>
          <h2 className="font-headline text-2xl font-bold text-text-primary mt-1">
            {controlMode === "automatico"
              ? `Fase Ativa (Automática): ${schedule.find((s) => s.id === activeStageId)?.title}`
              : `Fase Ativa (Manual): ${schedule.find((s) => s.id === activeStageId)?.title}`}
          </h2>
          <p className="text-xs text-text-secondary mt-0.5">
            {controlMode === "automatico"
              ? "O sistema avança as fases automaticamente com base na Data e Hora limite configuradas."
              : "Você está no controle manual. Clique no botão de cada etapa para virar a chave."}
          </p>
        </div>

        {/* Chave de Modo Automático vs Manual */}
        <div className="flex items-center gap-1 rounded-full bg-surface-muted p-1 border border-border/80 shrink-0">
          <button
            type="button"
            onClick={() => {
              setControlMode("automatico");
              showFeedback("🤖 Modo Automático Ativado! As fases mudarão com base nas datas limites.");
            }}
            className={`
              rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-200 flex items-center gap-1.5
              ${controlMode === "automatico"
                ? "bg-primary text-white shadow-xs"
                : "text-text-secondary hover:text-text-primary"}
            `}
          >
            <span>🤖 Automático (Data/Hora)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setControlMode("manual");
              showFeedback("🎮 Modo Manual Ativado! Selecione a etapa e confirme a virada.");
            }}
            className={`
              rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-200 flex items-center gap-1.5
              ${controlMode === "manual"
                ? "bg-primary text-white shadow-xs"
                : "text-text-secondary hover:text-text-primary"}
            `}
          >
            <span>🎮 Manual (Gestor)</span>
          </button>
        </div>
      </div>

      {/* Toast Feedback */}
      {toast ? (
        <div className="rounded-xl border border-primary bg-primary-light p-3 text-xs font-bold text-primary animate-fade-in">
          {toast}
        </div>
      ) : null}

      {/* PAINEL NO MODO MANUAL */}
      {controlMode === "manual" && (
        <div className="flex flex-col gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
            Selecione a etapa que deseja ativar para todos os candidatos:
          </span>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {schedule.map((stage, idx) => {
              const isSelected = stage.id === activeStageId;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => handleRequestStageChange(stage.id)}
                  className={`
                    p-3 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between h-20
                    ${isSelected
                      ? "border-primary bg-primary-light/50 ring-2 ring-primary/30 shadow-xs"
                      : "border-border bg-white hover:border-primary/40"}
                  `}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-primary">Etapa {idx + 1}</span>
                    {isSelected && <Badge variant="primary">Ativa</Badge>}
                  </div>
                  <span className="font-bold text-text-primary text-sm">{stage.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* PAINEL NO MODO AUTOMÁTICO (CRONOGRAMA DE DATAS LIMITES) */}
      {controlMode === "automatico" && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
              Cronograma Programado por Data e Hora Limite:
            </span>
            <Button
              variant="secondary"
              className="text-xs py-1 px-3"
              onClick={() => setShowEditSchedule(!showEditSchedule)}
            >
              {showEditSchedule ? "Fechar Edição" : "⚙️ Editar Datas Limites"}
            </Button>
          </div>

          {!showEditSchedule ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {schedule.map((stage, idx) => {
                const deadline = new Date(`${stage.deadlineDate}T${stage.deadlineTime}:00`);
                const isPassed = new Date() > deadline;

                return (
                  <div key={stage.id} className="rounded-2xl border border-border/80 bg-white p-3.5 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase text-primary">Etapa {idx + 1}</span>
                        {isPassed ? (
                          <Badge variant="success">Concluída ✅</Badge>
                        ) : (
                          <Badge variant="info">Em Breve ⏳</Badge>
                        )}
                      </div>
                      <h4 className="font-bold text-text-primary text-sm mt-1">{stage.title}</h4>
                    </div>

                    <div className="text-[11px] text-text-secondary border-t border-border/50 pt-2 mt-1">
                      <span>Prazo final: </span>
                      <strong className="text-text-primary">{stage.deadlineDate.split('-').reverse().join('/')} às {stage.deadlineTime}</strong>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-background/70 p-4 rounded-2xl border border-primary/20">
              {schedule.map((stage) => (
                <div key={stage.id} className="p-3 bg-white rounded-xl border border-border/70 flex flex-col gap-2">
                  <span className="font-bold text-sm text-primary">{stage.title}</span>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-text-secondary uppercase">Data Limite</label>
                      <Input
                        type="date"
                        value={stage.deadlineDate}
                        onChange={(e) => handleUpdateDeadline(stage.id, "deadlineDate", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-text-secondary uppercase">Hora Limite</label>
                      <Input
                        type="time"
                        value={stage.deadlineTime}
                        onChange={(e) => handleUpdateDeadline(stage.id, "deadlineTime", e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO DE VIRADA DE FASE */}
      {isConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-2xl flex flex-col gap-4 text-center">
            
            <span className="text-4xl">⚠️</span>
            <h3 className="text-xl font-bold text-text-primary">Confirmar Alteração de Fase?</h3>
            
            <p className="text-sm text-text-secondary">
              Você tem certeza de que deseja alterar a fase ativa oficial do PSE para <strong className="text-primary">"{pendingStage?.title}"</strong>?
            </p>

            <div className="rounded-xl border border-warning/40 bg-warning-light/30 p-3 text-xs text-warning-dark text-left">
              <strong>Atenção:</strong> Esta ação alterará instantaneamente a visualização da timeline e o acesso de todos os candidatos no sistema.
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
              <Button type="button" variant="ghost" onClick={() => setIsConfirmOpen(false)}>
                Cancelar
              </Button>
              <Button type="button" variant="primary" onClick={handleConfirmStageChange}>
                ✅ Sim, Alterar Fase
              </Button>
            </div>

          </div>
        </div>
      )}

    </Card>
  );
}
