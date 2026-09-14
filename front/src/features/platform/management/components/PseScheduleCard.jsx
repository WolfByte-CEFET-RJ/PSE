import { useState, useEffect } from "react";
import { Card } from "../../../../components/ui/Card/Card";
import { Badge } from "../../../../components/ui/Badge/Badge";
import { Button } from "../../../../components/ui/Button/Button";
import { Input } from "../../../../components/ui/Input/Input";
import { useAuth } from "../../../../app/auth/AuthContext";
import { startPse, updatePseConfig, closePse } from "../../../../app/services/pseService";

export function PseScheduleCard() {
  const { activePse, reloadPse } = useAuth();

  // Estados locais para edição
  const [localSchedule, setLocalSchedule] = useState([]);
  const [showEditSchedule, setShowEditSchedule] = useState(false);
  const [toast, setToast] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Estados de Início de Novo PSE
  const [isStartModalOpen, setIsStartModalOpen] = useState(false);
  const [newEditionName, setNewEditionName] = useState("");
  const [isStarting, setIsStarting] = useState(false);

  // Estados do Modal de Confirmação de Mudança de Fase Manual
  const [pendingStageId, setPendingStageId] = useState(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  // Estados para o Encerramento do PSE
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  // Sincroniza o state local com os dados da nuvem quando habilitar edição
  useEffect(() => {
    if (activePse && activePse.schedule) {
      setLocalSchedule(activePse.schedule);
    }
  }, [activePse, showEditSchedule]);

  const showFeedback = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  const handleStartPse = async () => {
    setIsStarting(true);
    try {
      const novoPse = await startPse(); // Sem argumentos, edição calculada automaticamente
      await reloadPse();
      showFeedback(`PSE ${novoPse.edition} iniciado com sucesso!`);
      setIsStartModalOpen(false);
    } catch (err) {
      console.error(err);
      alert("Erro ao iniciar PSE");
    } finally {
      setIsStarting(false);
    }
  };

  // Alternar entre Automático e Manual
  const handleControlModeChange = async (mode) => {
    if (activePse.controlMode === mode) return;
    try {
      await updatePseConfig(activePse.id, { controlMode: mode });
      await reloadPse();
      showFeedback(`Modo ${mode === "automatico" ? "Automático" : "Manual"} Ativado!`);
    } catch (err) {
      console.error(err);
    }
  };

  // Salvar a edição das datas limites
  const handleSaveSchedule = async () => {
    setIsSaving(true);
    try {
      await updatePseConfig(activePse.id, { schedule: localSchedule });
      await reloadPse();
      showFeedback("Datas salvas com sucesso!");
      setShowEditSchedule(false);
    } catch (err) {
      console.error(err);
      alert("Erro ao salvar o cronograma.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateLocalDeadline = (id, field, value) => {
    setLocalSchedule((prev) =>
      prev.map((s) => (s.id === id ? { ...s, [field]: value } : s))
    );
  };

  // Determina a etapa ativa no modo automático baseado na data/hora atual (apenas lógica de leitura)
  // No mundo ideal o backend (cloud function) viraria a chave, mas podemos fazer a checagem lazy aqui.
  useEffect(() => {
    if (!activePse || activePse.controlMode !== "automatico") return;

    const now = new Date();
    let expectedStageId = activePse.schedule[activePse.schedule.length - 1].id;

    for (let i = 0; i < activePse.schedule.length; i++) {
      const stage = activePse.schedule[i];
      const deadline = new Date(`${stage.deadlineDate}T${stage.deadlineTime}:00`);
      if (now <= deadline) {
        expectedStageId = stage.id;
        break;
      }
    }

    if (expectedStageId !== activePse.activeStageId) {
      // Avança a etapa no banco porque o relógio ultrapassou
      updatePseConfig(activePse.id, { activeStageId: expectedStageId }).then(() => reloadPse());
    }
  }, [activePse]);

  // Solicitou alteração de etapa no modo manual -> Abre Modal de Confirmação
  const handleRequestStageChange = (stageId) => {
    if (stageId === activePse?.activeStageId) return;
    setPendingStageId(stageId);
    setIsConfirmOpen(true);
  };

  // Confirmou alteração no modal
  const handleConfirmStageChange = async () => {
    if (pendingStageId && activePse) {
      try {
        await updatePseConfig(activePse.id, { activeStageId: pendingStageId });
        await reloadPse();
        const targetStage = activePse.schedule.find((s) => s.id === pendingStageId);
        showFeedback(` Fase alterada com sucesso para: "${targetStage?.title}"!`);
      } catch (err) {
        console.error(err);
      }
    }
    setIsConfirmOpen(false);
    setPendingStageId(null);
  };

  const handleClosePse = async () => {
    setIsClosing(true);
    try {
      await closePse(activePse.id);
      await reloadPse();
      showFeedback(`PSE ${activePse.edition} encerrado com sucesso!`);
      setIsCloseModalOpen(false);
    } catch (err) {
      console.error(err);
      alert("Erro ao encerrar PSE");
    } finally {
      setIsClosing(false);
    }
  };

  // ----------------------------------------------------
  // ESTADO VAZIO: NENHUM PSE ATIVO
  // ----------------------------------------------------
  if (!activePse) {
    return (
      <Card className="rounded-[28px] border-primary/30 bg-linear-to-r from-primary-light/40 via-white to-slate-50/90 p-6 shadow-md flex flex-col items-center justify-center gap-5 text-center min-h-[250px]">
        <h2 className="font-headline text-2xl font-bold text-text-primary">Nenhum Processo Seletivo Ativo</h2>
        <p className="text-sm text-text-secondary max-w-lg">
          No momento, não há nenhum processo seletivo em andamento na base de dados. Inicie um novo processo para disponibilizar a plataforma aos Trainees.
        </p>
        
        {!isStartModalOpen ? (
          <Button onClick={() => setIsStartModalOpen(true)}>🚀 Iniciar Novo PSE</Button>
        ) : (
          <div className="flex flex-col gap-3 items-center bg-white p-4 rounded-xl border border-border/80 shadow-xs">
            <span className="text-xs font-bold text-text-secondary uppercase">Confirmar início de um novo PSE?</span>
            <div className="flex gap-2">
              <Button onClick={handleStartPse} disabled={isStarting}>
                {isStarting ? "Iniciando..." : "Sim, Iniciar"}
              </Button>
              <Button variant="ghost" onClick={() => setIsStartModalOpen(false)}>Cancelar</Button>
            </div>
          </div>
        )}
      </Card>
    );
  }

  // ----------------------------------------------------
  // ESTADO ATIVO: EXISTE UM PSE ROLANDO
  // ----------------------------------------------------
  const pendingStage = activePse.schedule.find((s) => s.id === pendingStageId);

  return (
    <Card className="rounded-[28px] border-primary/30 bg-linear-to-r from-primary-light/40 via-white to-slate-50/90 p-6 shadow-md flex flex-col gap-5">
      {/* Cabeçalho do Card com Seletor de Modo */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border/60 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="primary">Controle Oficial do PSE {activePse.edition}</Badge>
            <span className="text-xs font-bold text-text-secondary">Painel Admin</span>
          </div>
          <h2 className="font-headline text-2xl font-bold text-text-primary mt-1">
            {activePse.controlMode === "automatico"
              ? `Fase Ativa (Automática): ${activePse.schedule.find((s) => s.id === activePse.activeStageId)?.title}`
              : `Fase Ativa (Manual): ${activePse.schedule.find((s) => s.id === activePse.activeStageId)?.title}`}
          </h2>
          <p className="text-xs text-text-secondary mt-0.5">
            {activePse.controlMode === "automatico"
              ? "O sistema avança as fases automaticamente com base na Data e Hora limite configuradas."
              : "Você está no controle manual. Clique no botão de cada etapa para virar a chave."}
          </p>
        </div>

        {/* Chave de Modo Automático vs Manual */}
        <div className="flex items-center gap-1 rounded-full bg-surface-muted p-1 border border-border/80 shrink-0">
          <button
            type="button"
            onClick={() => handleControlModeChange("automatico")}
            className={`
              rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-200 flex items-center gap-1.5
              ${activePse.controlMode === "automatico"
                ? "bg-primary text-white shadow-xs"
                : "text-text-secondary hover:text-text-primary"}
            `}
          >
            <span> Automático (Data/Hora)</span>
          </button>

          <button
            type="button"
            onClick={() => handleControlModeChange("manual")}
            className={`
              rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-200 flex items-center gap-1.5
              ${activePse.controlMode === "manual"
                ? "bg-primary text-white shadow-xs"
                : "text-text-secondary hover:text-text-primary"}
            `}
          >
            <span> Manual (Gestor)</span>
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
      {activePse.controlMode === "manual" && (
        <div className="flex flex-col gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
            Selecione a etapa que deseja ativar para todos os candidatos:
          </span>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {activePse.schedule.map((stage, idx) => {
              const isSelected = stage.id === activePse.activeStageId;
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
      {activePse.controlMode === "automatico" && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
              Cronograma Programado por Data e Hora Limite:
            </span>
            <div className="flex gap-2">
              {showEditSchedule && (
                <Button
                  variant="primary"
                  className="text-xs py-1 px-3"
                  onClick={handleSaveSchedule}
                  disabled={isSaving}
                >
                  {isSaving ? "Salvando..." : "Salvar Alterações"}
                </Button>
              )}
              <Button
                variant="secondary"
                className="text-xs py-1 px-3"
                onClick={() => {
                  setShowEditSchedule(!showEditSchedule);
                  // Reseta edições não salvas
                  if (showEditSchedule) setLocalSchedule(activePse.schedule);
                }}
              >
                {showEditSchedule ? "Cancelar" : "Editar Datas Limites"}
              </Button>
            </div>
          </div>

          {!showEditSchedule ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {activePse.schedule.map((stage, idx) => {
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
              {localSchedule.map((stage) => (
                <div key={stage.id} className="p-3 bg-white rounded-xl border border-border/70 flex flex-col gap-2">
                  <span className="font-bold text-sm text-primary">{stage.title}</span>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-text-secondary uppercase">Data Limite</label>
                      <Input
                        type="date"
                        value={stage.deadlineDate}
                        onChange={(e) => handleUpdateLocalDeadline(stage.id, "deadlineDate", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-text-secondary uppercase">Hora Limite</label>
                      <Input
                        type="time"
                        value={stage.deadlineTime}
                        onChange={(e) => handleUpdateLocalDeadline(stage.id, "deadlineTime", e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* RODAPÉ DO CARD: AÇÕES DE ENCERRAMENTO */}
      <div className="mt-4 border-t border-border/60 pt-4 flex items-center justify-between">
        <div>
          <h4 className="text-sm font-bold text-text-primary">Ações Perigosas</h4>
          <p className="text-[10px] text-text-secondary">O encerramento do processo é definitivo e fecha o acesso dos trainees atuais.</p>
        </div>
        <Button 
          variant="danger" 
          onClick={() => setIsCloseModalOpen(true)}
        >
          Encerrar PSE
        </Button>
      </div>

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
              <Button type="button" variant="ghost" onClick={() => setIsConfirmOpen(false)}>Cancelar</Button>
              <Button type="button" variant="primary" onClick={handleConfirmStageChange}>Sim, Alterar Fase</Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO DE ENCERRAMENTO DO PSE */}
      {isCloseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-2xl flex flex-col gap-4 text-center">
            <h3 className="text-xl font-bold text-text-primary">Encerrar Definitivamente?</h3>
            <p className="text-sm text-text-secondary">
              Você tem certeza de que deseja encerrar o <strong className="text-red-500">PSE {activePse.edition}</strong>?
            </p>
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 text-left">
              <strong>Atenção:</strong> Isso removerá a visualização do processo da tela de todos os candidatos e moverá os dados para o Histórico. Esta ação não pode ser desfeita.
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
              <Button type="button" variant="ghost" onClick={() => setIsCloseModalOpen(false)}>Cancelar</Button>
              <Button 
                type="button" 
                className="bg-red-600 hover:bg-red-700 text-white font-bold border-none" 
                onClick={handleClosePse}
                disabled={isClosing}
              >
                {isClosing ? "Encerrando..." : "Sim, Encerrar PSE"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
