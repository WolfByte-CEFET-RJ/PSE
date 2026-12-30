import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, getDocs, writeBatch, doc, deleteField } from "firebase/firestore";
import { db } from "../../../../app/services/firebase";
import { Card } from "../../../../components/ui/Card/Card";
import { Badge } from "../../../../components/ui/Badge/Badge";
import { Button } from "../../../../components/ui/Button/Button";
import { useAuth } from "../../../../app/auth/AuthContext";
import { ROLES } from "../../../../app/auth/roles";
import { startPse, updatePseConfig, closePse, formatPseEdition, checkPseAvailability } from "../../../../app/services/pseService";
import { notifyEligibleEvaluatorsInterviewOpen } from "../../../../app/services/notificationService";

// DIDÁTICO: Mapeamento da rota da sub-área de avaliação de cada etapa do PSE
const STAGE_EVALUATION_ROUTES = {
  inscricao: '/pse/inscritos',
  dinamica: '/admin/dinamicas',
  entrevista: '/admin/entrevistas',
  case: '/admin/case',
};

export function PseScheduleCard() {
  const { activePse, reloadPse, activeSemester, currentRole } = useAuth();
  const isAdmin = currentRole === ROLES.ADMIN;
  const navigate = useNavigate();

  // Estado de feedback visual
  const [toast, setToast] = useState("");
  // Flag que indica que a trava de segurança está consultando o banco
  const [isCheckingGate, setIsCheckingGate] = useState(false);

  // Estados de Início de Novo PSE (padronizado e vinculado ao activeSemester)
  const [isStartModalOpen, setIsStartModalOpen] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isCheckingStart, setIsCheckingStart] = useState(false);
  const [startError, setStartError] = useState(null); // { edition, message } | null

  // Estados do Modal de Confirmação de Mudança de Fase Manual
  const [pendingStageId, setPendingStageId] = useState(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  // Estados da Trava de Segurança (Gate)
  const [isBlockedOpen, setIsBlockedOpen] = useState(false);
  const [pendentesCount, setPendentesCount] = useState(0);

  // Estados para o Encerramento do PSE
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [closeSummary, setCloseSummary] = useState({ promoted: 0, blocked: 0 });
  // DIDÁTICO: Trava de segurança (Gate) do encerramento do PSE
  const [closeBlockReason, setCloseBlockReason] = useState(null); // { type: 'not_case' | 'pending_candidates', title, message, count? }
  const [isCheckingCloseGate, setIsCheckingCloseGate] = useState(false);



  const showFeedback = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  const getStandardPseIdentity = () => {
    const today = new Date();
    const fallbackSemester = `${today.getFullYear()}.${today.getMonth() + 1 >= 7 ? "2" : "1"}`;
    const edition = formatPseEdition(activeSemester || fallbackSemester);
    return {
      edition,
      name: `PSE IEEE CEFET ${edition}`,
    };
  };

  const handleOpenStartModal = async () => {
    if (!isAdmin) return;
    const { edition, name } = getStandardPseIdentity();
    setStartError(null);
    setIsCheckingStart(true);

    try {
      const availability = await checkPseAvailability(name, edition);
      if (!availability.available) {
        setStartError({ edition, message: availability.reason });
        setIsStartModalOpen(false);
        return;
      }
      setIsStartModalOpen(true);
    } catch {
      setStartError({ edition, message: "Não foi possível verificar as edições existentes no banco. Tente novamente." });
    } finally {
      setIsCheckingStart(false);
    }
  };

  const handleStartPse = async () => {
    if (!isAdmin) return;
    const { edition, name } = getStandardPseIdentity();
    setStartError(null);
    setIsStarting(true);

    try {
      const novoPse = await startPse(name, edition);
      await reloadPse();
      showFeedback(`PSE ${novoPse.edition} iniciado com sucesso!`);
      setIsStartModalOpen(false);
    } catch (err) {
      setStartError({ edition, message: err?.message || "Erro ao iniciar PSE." });
    } finally {
      setIsStarting(false);
    }
  };

  // Solicitou alteração de etapa no modo manual -> Abre Modal de Confirmação
  const handleRequestStageChange = (stageId) => {
    if (!isAdmin) return;
    if (stageId === activePse?.activeStageId) return;
    setPendingStageId(stageId);
    setIsConfirmOpen(true);
  };

  // Confirmou alteração no modal — com Trava de Segurança (Gate) + Batch Update
  const handleConfirmStageChange = async () => {
    if (!isAdmin || !pendingStageId || !activePse) return;

    setIsCheckingGate(true);
    setIsConfirmOpen(false);

    try {
      const currentStageId = activePse.activeStageId;

      // 1. Verificar se há candidatos PENDENTES na etapa atual
      //    Se houver, a mudança de fase é BLOQUEADA.
      const pendentesQ = query(
        collection(db, 'applications'),
        where('edition', '==', activePse.edition),
        where('etapaAtual', '==', currentStageId),
        where('status', '==', 'pendente')
      );
      const pendentesSnap = await getDocs(pendentesQ);

      if (!pendentesSnap.empty) {
        // BLOQUEADO: ainda há candidatos sem avaliação
        setPendentesCount(pendentesSnap.size);
        setIsBlockedOpen(true);
        setPendingStageId(null);
        return;
      }

      // 2. TUDO LIMPO: avança a fase global do PSE no banco.
      // DIDÁTICO: Quando entra em 'entrevista', iniciamos no modo 'coleta' para os avaliadores
      // declararem suas intenções antes de liberar o agendamento para os trainees.
      const pseUpdates =
        pendingStageId === "entrevista"
          ? { activeStageId: pendingStageId, interviewPhase: "coleta" }
          : { activeStageId: pendingStageId };
      await updatePseConfig(activePse.id, pseUpdates);

      // 3. BATCH UPDATE ATÔMICO: 
      //    A) Move candidatos APROVADOS para a nova etapa e limpa qualquer bloqueio residual em users (deleteField)
      //    B) Oficializa os candidatos REPROVADOS / DESISTENTES no banco (users.pseStatus) com a virada de fase
      const aprovadosQ = query(
        collection(db, 'applications'),
        where('edition', '==', activePse.edition),
        where('etapaAtual', '==', currentStageId),
        where('status', '==', 'aprovado')
      );
      const aprovadosSnap = await getDocs(aprovadosQ);

      const reprovadosQ = query(
        collection(db, 'applications'),
        where('edition', '==', activePse.edition),
        where('etapaAtual', '==', currentStageId),
        where('status', 'in', ['reprovado', 'desistiu'])
      );
      const reprovadosSnap = await getDocs(reprovadosQ);

      const batch = writeBatch(db);

      // A) Candidatos Aprovados avançam e têm acesso garantido:
      aprovadosSnap.forEach((docSnap) => {
        const appData = docSnap.data();
        batch.update(docSnap.ref, {
          etapaAtual: pendingStageId,
          status: 'pendente',
          [`historicoEtapas.${currentStageId}`]: {
            status: 'aprovado',
            avancouEm: new Date(),
          }
        });

        if (appData.userId) {
          batch.update(doc(db, 'users', appData.userId), {
            pseStatus: deleteField() // Remove qualquer bloqueio anterior
          });
        }
      });

      // B) Candidatos Reprovados/Desistentes têm seu resultado oficializado no usuário na virada da fase:
      reprovadosSnap.forEach((docSnap) => {
        const appData = docSnap.data();
        batch.update(docSnap.ref, {
          [`historicoEtapas.${currentStageId}.encerradoEm`]: new Date(),
        });

        if (appData.userId) {
          batch.update(doc(db, 'users', appData.userId), {
            pseStatus: appData.status // 'reprovado' ou 'desistiu'
          });
        }
      });

      await batch.commit();

      // DIDÁTICO: Ao entrar em 'entrevista', notifica todos os avaliadores aptos em segundo plano
      if (pendingStageId === "entrevista") {
        notifyEligibleEvaluatorsInterviewOpen(activePse.edition, activeSemester).catch(() => null);
      }

      await reloadPse();
      const targetStage = activePse.schedule.find((s) => s.id === pendingStageId);
      showFeedback(`Fase avancada para "${targetStage?.title}" — ${aprovadosSnap.size} candidato(s) movido(s)!`);
    } catch (err) {
      // console.error('[PseScheduleCard] Erro ao confirmar mudança de fase:', err);
      showFeedback('Erro ao mudar de fase. Tente novamente.');
    } finally {
      setIsCheckingGate(false);
      setPendingStageId(null);
    }
  };

  // DIDÁTICO: Trava de Segurança (Gate) para o Encerramento do PSE
  // Regra de Negócio: Só habilita o encerramento se:
  // 1. A etapa ativa for a última do processo seletivo ('case')
  // 2. Todos os candidatos do Case estiverem avaliados (0 com status 'pendente')
  const handleRequestClosePse = async () => {
    if (!isAdmin || !activePse) return;

    // REGRA 1: Verificar se a etapa ativa é o Case (a última do cronograma)
    const lastStageId = activePse.schedule?.[activePse.schedule.length - 1]?.id || 'case';
    const isAtLastStage = activePse.activeStageId === 'case' || activePse.activeStageId === lastStageId;

    if (!isAtLastStage) {
      const currentStageObj = activePse.schedule?.find((s) => s.id === activePse.activeStageId);
      const currentStageTitle = currentStageObj?.title || activePse.activeStageId;
      setCloseBlockReason({
        type: 'not_case',
        title: 'Encerramento Bloqueado: Etapa Incorreta!',
        message: `O PSE ainda está na etapa "${currentStageTitle}". O encerramento oficial só pode ser executado na etapa final (Case Prático & Capacitações), após a conclusão de todas as etapas anteriores e decisão sobre todos os membros.`,
      });
      return;
    }

    // REGRA 2: Verificar no Firestore se ainda existem candidatos pendentes na etapa de Case
    setIsCheckingCloseGate(true);
    try {
      const pendentesQ = query(
        collection(db, 'applications'),
        where('edition', '==', activePse.edition),
        where('etapaAtual', '==', 'case'),
        where('status', '==', 'pendente')
      );
      const pendentesSnap = await getDocs(pendentesQ);

      if (!pendentesSnap.empty) {
        // Bloqueia! Ainda há candidatos que não foram aprovados nem reprovados
        setCloseBlockReason({
          type: 'pending_candidates',
          title: 'Candidatos do Case Sem Avaliação!',
          count: pendentesSnap.size,
          message: `Ainda existem ${pendentesSnap.size} candidato(s) com decisão "Pendente" na etapa de Case. Todos os trainees precisam ser marcados como Aprovados ou Reprovados para finalizar a edição.`,
        });
        return;
      }

      // Tudo certo! Calcula a prévia exata da posse e abre o modal de confirmação
      const allAppsSnap = await getDocs(
        query(collection(db, 'applications'), where('edition', '==', activePse.edition))
      );
      let promoted = 0;
      let blocked = 0;
      allAppsSnap.forEach((d) => {
        const app = d.data();
        if (app.etapaAtual === 'case' && app.status === 'aprovado') promoted += 1;
        else blocked += 1;
      });
      setCloseSummary({ promoted, blocked });
      setIsCloseModalOpen(true);
    } catch (err) {
      // console.error('[PseScheduleCard] Erro ao validar trava de encerramento:', err);
      showFeedback('Erro ao verificar candidatos do Case. Tente novamente.');
    } finally {
      setIsCheckingCloseGate(false);
    }
  };

  const handleClosePse = async () => {
    if (!isAdmin) return;
    setIsClosing(true);
    try {
      // 1. Roda primeiro a posse dos novos membros, preservação do PCH e limpeza LGPD (Etapa 07)
      //    Se houver falha de rede/permissão aqui, o PSE permanece aberto para nova tentativa segura.
      const { fecharPSE } = await import('../../../../app/services/applicationService');
      const result = await fecharPSE(activePse.edition, { activeSemester });

      // 2. Marca a edição como fechada e arquiva o resumo consolidado em pse_editions após concluir a limpeza
      await closePse(activePse.id, result.summary);

      await reloadPse();
      showFeedback(
        `✅ PSE ${activePse.edition} encerrado! ${result.promotedCount} novo(s) membro(s) empossado(s) no semestre ${result.semestreIngresso} e ${result.cleanedCount} registros temporários limpos.`
      );
      setIsCloseModalOpen(false);
    } catch (err) {
      // console.error(err);
      alert("Erro ao encerrar PSE");
    } finally {
      setIsClosing(false);
    }
  };

  // ----------------------------------------------------
  // VISÃO GESTOR (NÃO-ADMIN): APENAS MARCADOR DE STATUS
  // Oculta todo o painel administrativo e exibe somente
  // se o PSE está em andamento e em qual etapa se encontra.
  // ----------------------------------------------------
  if (!isAdmin) {
    if (!activePse) {
      return (
        <div className="flex items-center gap-2.5 rounded-2xl border border-border/80 bg-white px-4 py-3 shadow-xs">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-400 shrink-0" />
          <span className="text-sm font-semibold text-text-secondary">
            Nenhum PSE em andamento no momento
          </span>
        </div>
      );
    }

    const activeStageObj = activePse.schedule?.find((s) => s.id === activePse.activeStageId);
    const activeStageTitle = activeStageObj?.title ?? activePse.activeStageId;

    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          <span className="text-sm font-bold text-text-primary">
            PSE {formatPseEdition(activePse.edition)} em andamento
          </span>
        </div>

        <Badge variant="primary">
          Etapa atual: {activeStageTitle}
        </Badge>
      </div>
    );
  }

  // ----------------------------------------------------
  // ESTADO VAZIO (ADMIN): NENHUM PSE ATIVO
  // ----------------------------------------------------
  if (!activePse) {
    const standardPse = getStandardPseIdentity();

    return (
      <Card className="rounded-[28px] border-primary/30 bg-linear-to-r from-primary-light/40 via-white to-slate-50/90 p-6 shadow-md flex flex-col items-center justify-center gap-5 text-center min-h-[250px]">
        <h2 className="font-headline text-2xl font-bold text-text-primary">Nenhum Processo Seletivo Ativo</h2>
        <p className="text-sm text-text-secondary max-w-lg">
          No momento, não há nenhum processo seletivo em andamento na base de dados. Inicie um novo processo para disponibilizar a plataforma aos Trainees.
        </p>

        {startError && startError.edition === standardPse.edition && (
          <div className="w-full max-w-md rounded-xl border border-error/40 bg-error-light/30 px-4 py-3 text-xs font-bold text-error text-left">
            {startError.message}
          </div>
        )}

        {!isStartModalOpen ? (
          <Button onClick={handleOpenStartModal} disabled={isCheckingStart}>
            {isCheckingStart ? "Verificando semestre..." : "Iniciar Novo PSE"}
          </Button>
        ) : (
          <div className="flex flex-col gap-3 items-center bg-white p-6 rounded-xl border border-border/80 shadow-xs w-full max-w-sm text-left">
            <span className="text-sm font-bold text-text-primary uppercase w-full">Padrão do Novo PSE</span>

            <div className="w-full flex flex-col gap-1">
              <label className="text-[10px] font-bold text-text-secondary uppercase">Nome do Processo</label>
              <input
                className="w-full rounded-xl border border-border/60 bg-surface-muted px-3 py-2 text-sm font-bold text-text-secondary cursor-not-allowed"
                value={standardPse.name}
                readOnly
                disabled
              />
            </div>

            <div className="w-full flex flex-col gap-1 mb-2">
              <label className="text-[10px] font-bold text-text-secondary uppercase">Edição (Semestre Global)</label>
              <input
                className="w-full rounded-xl border border-border/60 bg-surface-muted px-3 py-2 text-sm font-bold text-text-secondary cursor-not-allowed"
                value={standardPse.edition}
                readOnly
                disabled
              />
            </div>

            <div className="flex gap-2 w-full justify-end mt-2">
              <Button variant="ghost" onClick={() => { setIsStartModalOpen(false); setStartError(null); }}>Cancelar</Button>
              <Button onClick={handleStartPse} disabled={isStarting}>
                {isStarting ? "Iniciando..." : "Confirmar Início"}
              </Button>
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

  // DIDÁTICO: Verifica se a etapa ativa no momento é a última etapa (Case)
  const lastStageId = activePse.schedule?.[activePse.schedule.length - 1]?.id || 'case';
  const isAtLastStage = activePse.activeStageId === 'case' || activePse.activeStageId === lastStageId;

  return (
    <Card className="rounded-[28px] border-primary/30 bg-linear-to-r from-primary-light/40 via-white to-slate-50/90 p-6 shadow-md flex flex-col gap-5">
      {/* Cabeçalho do Card */}
      <div className="border-b border-border/60 pb-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex flex-col gap-1">
            <div className="flex gap-2">
              <Badge variant="primary">Controle Oficial do PSE</Badge>
              <span className="text-xs font-bold text-text-secondary mt-0.5">Painel Admin</span>
            </div>
            <div className="flex items-center gap-2 mt-2">
              <h3 className="font-headline text-lg font-bold text-text-primary">
                {activePse.nome ?? `PSE IEEE CEFET ${formatPseEdition(activePse.edition)}`} <span className="text-primary">• Edição {formatPseEdition(activePse.edition)}</span>
              </h3>
            </div>
          </div>
        </div>
        <h2 className="font-headline text-2xl font-bold text-text-primary mt-1">
          Fase Ativa: {activePse.schedule.find((s) => s.id === activePse.activeStageId)?.title}
        </h2>
        <p className="text-xs text-text-secondary mt-0.5">
          Clique em uma das etapas abaixo para avançar o processo. O sistema verifica automaticamente se todos os candidatos foram avaliados antes de prosseguir.
        </p>
      </div>

      {/* Toast Feedback */}
      {toast ? (
        <div className="rounded-xl border border-primary bg-primary-light p-3 text-xs font-bold text-primary animate-fade-in">
          {toast}
        </div>
      ) : null}

      {/* SELETOR DE ETAPAS */}
      <div className="flex flex-col gap-3">
        <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
          Selecione a etapa que deseja ativar para todos os candidatos:
        </span>

        {/* Indicador de verificação em andamento */}
        {isCheckingGate && (
          <div className="rounded-xl border border-primary/30 bg-primary-light/20 p-3 text-xs font-bold text-primary animate-pulse">
            Verificando candidatos pendentes...
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {activePse.schedule.map((stage, idx) => {
            const currentStageIdx = activePse.schedule.findIndex(s => s.id === activePse.activeStageId);
            const isSelected = stage.id === activePse.activeStageId;
            const isNext = idx === currentStageIdx + 1;
            const isPast = idx < currentStageIdx;

            // Só permite clicar se for a EXATA PRÓXIMA etapa e não estiver carregando
            const disabled = !isNext || isCheckingGate;

            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => handleRequestStageChange(stage.id)}
                disabled={disabled}
                className={`
                  p-3 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between h-20
                  ${isSelected
                    ? "border-primary bg-primary-light/50 ring-2 ring-primary/30 shadow-xs"
                    : isNext
                      ? "border-border bg-white hover:border-primary/40 shadow-sm cursor-pointer"
                      : "border-border/50 bg-surface-muted opacity-50 cursor-not-allowed"}
                `}
                title={!isNext && !isSelected ? "Você só pode avançar para a próxima etapa em sequência." : ""}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[10px] font-bold uppercase ${isSelected || isNext ? "text-primary" : "text-text-muted"}`}>Etapa {idx + 1}</span>
                  {isSelected && <Badge variant="primary">Ativa</Badge>}
                  {isPast && <span className="text-[10px] text-text-muted">✓</span>}
                </div>
                <span className={`font-bold text-sm ${isSelected || isNext ? "text-text-primary" : "text-text-secondary"}`}>{stage.title}</span>
              </button>
            );
          })}
        </div>
      </div>


      {/* RODAPÉ DO CARD: AÇÕES DE ENCERRAMENTO COM TRAVA DE SEGURANÇA */}
      <div className="mt-4 border-t border-border/60 pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-bold text-text-primary">Ações Perigosas</h4>
            {!isAtLastStage ? (
              <Badge variant="warning" className="text-[10px]">
                🔒 Bloqueado até o Case
              </Badge>
            ) : (
              <Badge variant="primary" className="text-[10px]">
                Etapa Final (Case)
              </Badge>
            )}
          </div>
          <p className="text-[10px] text-text-secondary mt-0.5">
            O encerramento é definitivo, arquiva os dados para o Histórico e encerra a edição atual.
          </p>
        </div>
        <Button
          variant={isAtLastStage ? "danger" : "ghost"}
          onClick={handleRequestClosePse}
          disabled={isCheckingCloseGate}
          className={!isAtLastStage ? "border border-border/80 text-text-muted opacity-70" : ""}
          title={!isAtLastStage ? "O encerramento só é liberado na etapa de Case após avaliar todos os candidatos." : "Encerrar Processo Seletivo"}
        >
          {isCheckingCloseGate ? "Verificando..." : "Encerrar PSE"}
        </Button>
      </div>

      {/* MODAL DE CONFIRMAÇÃO DE VIRADA DE FASE */}
      {isConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-2xl flex flex-col gap-4 text-center">
            <span className="text-4xl">⚠️</span>
            <h3 className="text-xl font-bold text-text-primary">Confirmar Avanço de Fase?</h3>
            <p className="text-sm text-text-secondary">
              Você deseja avançar a fase ativa do PSE para <strong className="text-primary">"{pendingStage?.title}"</strong>?
            </p>
            <div className="rounded-xl border border-warning/40 bg-warning-light/30 p-3 text-xs text-warning-dark text-left">
              <strong>Atenção:</strong> O sistema vai verificar se todos os candidatos foram avaliados. Candidatos aprovados serao movidos automaticamente para a nova fase.
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
              <Button type="button" variant="ghost" onClick={() => setIsConfirmOpen(false)}>Cancelar</Button>
              <Button type="button" variant="primary" onClick={handleConfirmStageChange} disabled={isCheckingGate}>
                {isCheckingGate ? "Verificando..." : "Sim, Avancar Fase"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE BLOQUEIO: HÁ CANDIDATOS PENDENTES */}
      {isBlockedOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-2xl flex flex-col gap-4 text-center">
            <span className="text-4xl">🔒</span>
            <h3 className="text-xl font-bold text-text-primary">Candidatos Pendentes!</h3>
            <p className="text-sm text-text-secondary">
              Ainda há <strong className="text-error">{pendentesCount} candidato(s)</strong> sem avaliação na etapa atual. Avalie todos antes de avançar o processo.
            </p>
            <div className="rounded-xl border border-error/30 bg-error-light/20 p-3 text-xs text-error-dark text-left">
              <strong>Dica:</strong> Na tela de Candidatos, use o filtro "Pendente" para encontrar quem ainda não foi avaliado.
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
              <Button type="button" variant="ghost" onClick={() => setIsBlockedOpen(false)}>Fechar</Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  setIsBlockedOpen(false);
                  const targetRoute = STAGE_EVALUATION_ROUTES[activePse?.activeStageId] || '/pse/inscritos';
                  navigate(targetRoute, { state: { tab: 'aprovacao' } });
                }}
              >
                Avaliar Candidatos Pendentes
              </Button>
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
              Você tem certeza de que deseja encerrar o <strong className="text-red-500">PSE {formatPseEdition(activePse.edition)}</strong>?
            </p>
            <div className="rounded-xl border border-primary/25 bg-primary-light/30 p-3.5 text-xs text-text-primary text-left flex flex-col gap-1.5">
              <span className="font-bold text-primary">
                📋 Prévia da Posse e Limpeza ({activeSemester || formatPseEdition(activePse.edition)}):
              </span>
              <ul className="list-disc pl-4 space-y-1 text-text-secondary">
                <li>
                  <strong className="text-success">{closeSummary.promoted}</strong> aprovado(s) no Case tomarão posse como{' '}
                  <strong>Membro Ativo</strong> (ingresso <strong>{activeSemester || formatPseEdition(activePse.edition)}</strong> e PCH preservado).
                </li>
                <li>
                  <strong>{closeSummary.blocked}</strong> candidato(s) não aprovado(s) terão o acesso encerrado (histórico salvo em <code>pseHistory</code>).
                </li>
                <li>
                  Inscrições, sessões, slots e avaliações individuais desta edição serão limpos.
                </li>
              </ul>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 text-left">
              <strong>Atenção:</strong> Esta ação encerra definitivamente a edição atual e não pode ser desfeita.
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

      {/* MODAL DE BLOQUEIO DO ENCERRAMENTO (GATE DE SEGURANÇA) */}
      {closeBlockReason && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-2xl flex flex-col gap-4 text-center">
            <span className="text-4xl">🔒</span>
            <h3 className="text-xl font-bold text-text-primary">{closeBlockReason.title}</h3>
            <p className="text-sm text-text-secondary">
              {closeBlockReason.message}
            </p>
            <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
              <Button type="button" variant="ghost" onClick={() => setCloseBlockReason(null)}>Fechar</Button>
              {closeBlockReason.type === 'pending_candidates' && (
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    setCloseBlockReason(null);
                    navigate(STAGE_EVALUATION_ROUTES.case);
                  }}
                >
                  Avaliar Candidatos Pendentes
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
