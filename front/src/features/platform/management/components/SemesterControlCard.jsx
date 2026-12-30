// ============================================================================
// SemesterControlCard.jsx
// Painel institucional de controle do Semestre Global (/config/system).
//
// O que este componente faz:
//   1. Exibe o Semestre Global Ativo do Ramo IEEE CEFET/RJ (ex: "2026.1").
//   2. Para contas 'admin': permite oficializar ou virar o semestre com modal
//      de confirmação e validação de formato.
//   3. Para contas 'gestor': exibe o semestre em visualização limpa (apenas a
//      badge "Calendário Institucional", sem botões administrativos).
//   Nota: Os controles visuais de coleta semestral do PCH entrarão na Etapa 06.
// ============================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../../../components/ui/Card/Card';
import { Badge } from '../../../../components/ui/Badge/Badge';
import { Button } from '../../../../components/ui/Button/Button';
import { Input } from '../../../../components/ui/Input/Input';
import { Modal } from '../../../../components/ui/Modal/Modal';
import { useAuth } from '../../../../app/auth/AuthContext';
import { ROLES } from '../../../../app/auth/roles';
import { formatPseEdition } from '../../../../app/services/pseService';
import { listAllUsers } from '../../../../app/services/userService';
import {
  GLOBAL_SCOPE,
  formatEquipeDisplayName,
  matchesTeamScope,
} from '../../../../app/services/cargosService';
import {
  getNextSemesterString,
  getPreviousSemesterString,
  parseSemesterString,
  updateSystemConfig,
} from '../../../../app/services/systemService';
import { notifyActiveMembersSemesterRollover } from '../../../../app/services/notificationService';

export function SemesterControlCard() {
  const navigate = useNavigate();
  const {
    user,
    currentRole,
    systemConfig,
    activeSemester,
    activePse,
    activeTeamScope,
    reloadSystemConfig,
  } = useAuth();

  // Apenas o Administrador Geral ('admin') possui permissão de escrita em /config/system
  const isAdmin = currentRole === ROLES.ADMIN;

  // Estado de feedback visual
  const [toast, setToast] = useState('');

  // Estados do Modal de Virada / Definição de Semestre
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [draftSemester, setDraftSemester] = useState('');
  const [modalError, setModalError] = useState('');
  const [isSavingSemester, setIsSavingSemester] = useState(false);

  // Lista de usuários para calcular em tempo real quantos membros ainda não enviaram o PCH
  const [allUsers, setAllUsers] = useState([]);
  const [loadingUsersCount, setLoadingUsersCount] = useState(true);

  useEffect(() => {
    let active = true;
    listAllUsers()
      .then((list) => {
        if (active) setAllUsers(list);
      })
      .catch(() => {
        // Mantém contagem segura caso haja falha de rede
      })
      .finally(() => {
        if (active) setLoadingUsersCount(false);
      });
    return () => {
      active = false;
    };
  }, [activeSemester, user?.ultimoPchSemestre]);

  // Calcula os membros ativos (cargo !== 'trainee' e status === 'ativo') dentro do escopo ativo
  const pchMetrics = useMemo(() => {
    const activeMembers = allUsers.filter(
      (u) =>
        u.cargo !== ROLES.TRAINEE &&
        u.status === 'ativo' &&
        matchesTeamScope(u, activeTeamScope)
    );

    const submittedCount = activeMembers.filter(
      (u) => String(u.ultimoPchSemestre ?? '') === String(activeSemester)
    ).length;

    const pendingCount = activeMembers.length - submittedCount;

    return {
      totalMembers: activeMembers.length,
      submittedCount,
      pendingCount,
    };
  }, [allUsers, activeSemester, activeTeamScope]);

  // Estado do balão de informações (botão "i" no canto superior direito do card)
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const infoPopoverRef = useRef(null);

  // Fecha o balão de informações automaticamente ao clicar fora dele (especialmente útil no celular)
  useEffect(() => {
    if (!isInfoOpen) return;

    const handlePointerDownOutside = (event) => {
      if (infoPopoverRef.current && !infoPopoverRef.current.contains(event.target)) {
        setIsInfoOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDownOutside);
    return () => document.removeEventListener('pointerdown', handlePointerDownOutside);
  }, [isInfoOpen]);

  const showToast = (message) => {
    setToast(message);
    setTimeout(() => setToast(''), 5500);
  };

  // Abre o modal já sugerindo:
  // - O semestre atual, caso /config/system ainda nunca tenha sido oficializado no banco;
  // - O próximo semestre acadêmico (ex: 2026.1 -> 2026.2), caso já esteja oficializado.
  // [ETAPA 07] Bloqueia abrir o modal se houver um PSE ativo em andamento.
  const handleOpenSemesterModal = () => {
    if (activePse) {
      showToast(
        `🔒 Não é possível mudar o Semestre Global enquanto o PSE ${formatPseEdition(activePse.edition)} estiver ativo. Encerre o PSE primeiro.`
      );
      return;
    }
    setModalError('');
    const suggested = systemConfig?.isInitialized
      ? getNextSemesterString(activeSemester)
      : activeSemester;

    setDraftSemester(suggested);
    setIsModalOpen(true);
  };

  // Confirma e grava o novo Semestre Global no Firestore (/config/system).
  // DIDÁTICO: A PCH permanece sempre aberta para edição (sem botão manual de travar/reabrir),
  // e ao realmente virar/oficializar o semestre notificamos automaticamente os membros ativos.
  const handleConfirmSemesterSave = async () => {
    if (!isAdmin || isSavingSemester) return;
    if (activePse) {
      setModalError('Encerre o PSE em andamento antes de alterar o Semestre Global.');
      return;
    }

    setModalError('');
    const parsed = parseSemesterString(draftSemester);
    if (!parsed) {
      setModalError('Formato inválido. Digite o ano com 4 dígitos seguido de .1 ou .2 (ex: 2026.1 ou 2026.2).');
      return;
    }

    // Só notifica se for a primeira oficialização ou se o código do semestre realmente mudou
    const shouldNotifyRollover =
      !systemConfig?.isInitialized || parsed.semestreAtivo !== activeSemester;

    setIsSavingSemester(true);
    try {
      await updateSystemConfig({
        semestreAtivo: parsed.semestreAtivo,
        // Mantemos ambos os booleanos gravados no documento para compatibilidade com o firestore.rules publicado
        pchObrigatorio: true,
        pchAlertaHome: true,
        uid: user?.id ?? null,
      });
      await reloadSystemConfig();
      setIsModalOpen(false);

      if (shouldNotifyRollover) {
        const notifiedCount = await notifyActiveMembersSemesterRollover(
          parsed.semestreAtivo
        ).catch(() => 0);

        showToast(
          notifiedCount > 0
            ? `✅ Semestre ${parsed.semestreAtivo} oficializado! ${notifiedCount} membro(s) ativo(s) foram notificados sobre a virada.`
            : `✅ Semestre ${parsed.semestreAtivo} oficializado! A PCH permanece sempre aberta e a obrigatoriedade na entrada já vale para ${parsed.semestreAtivo}.`
        );
      } else {
        showToast(`✅ Semestre ${parsed.semestreAtivo} atualizado com sucesso!`);
      }
    } catch (err) {
      setModalError(
        err?.code === 'permission-denied'
          ? 'Permissão negada pelo servidor Firebase. Confirme se as regras atualizadas (firestore.rules) já foram publicadas.'
          : err?.message || 'Erro ao salvar o Semestre Global.'
      );
    } finally {
      setIsSavingSemester(false);
    }
  };

  // Validação em tempo real do texto digitado no modal
  const parsedDraft = parseSemesterString(draftSemester);
  const prevSuggestion = getPreviousSemesterString(activeSemester);
  const nextSuggestion = getNextSemesterString(activeSemester);

  // Alerta preventivo caso exista um PSE aberto com edição diferente do Semestre Global
  const activePseFormatted = activePse?.edition ? formatPseEdition(activePse.edition) : null;
  const hasEditionMismatch = Boolean(activePseFormatted && activePseFormatted !== activeSemester);

  return (
    <>
      <Card className="relative rounded-[28px] border-border/80 bg-white p-6 shadow-sm flex flex-col gap-3.5">
        {/* Linha Superior: Badges de Status + Botão de Info ("i") no canto do card */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info">Calendário Institucional</Badge>
            {/* DIDÁTICO: A coleta da PCH agora fica sempre aberta — sem trava manual */}
            <Badge variant="info">🗓️ PCH Sempre Aberta</Badge>
            {isAdmin && (
              systemConfig?.isInitialized ? (
                <Badge variant="success">Oficializado no Banco</Badge>
              ) : (
                <Badge variant="warning">Sugestão Inicial (Ainda não salvo)</Badge>
              )
            )}
          </div>

          {/* Botão de Info no canto superior direito com suporte a hover (mouse) e clique/toque (celular) */}
          <div
            ref={infoPopoverRef}
            className="relative shrink-0"
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') setIsInfoOpen(true);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') setIsInfoOpen(false);
            }}
          >
            <button
              type="button"
              onClick={() => setIsInfoOpen((prev) => !prev)}
              aria-label="Informações sobre o Semestre Global"
              aria-expanded={isInfoOpen}
              className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                isInfoOpen
                  ? 'border-primary bg-primary-light text-primary'
                  : 'border-border/80 bg-surface-muted/70 text-text-secondary hover:border-primary/40 hover:bg-primary-light/60 hover:text-primary'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 16v-4" />
                <path d="M12 8h.01" />
              </svg>
            </button>

            {isInfoOpen && (
              <div
                role="tooltip"
                className="absolute right-0 top-10 z-30 w-72 sm:w-80 rounded-2xl border border-border bg-white p-3.5 text-xs leading-relaxed text-text-secondary shadow-xl"
              >
                <p className="font-bold text-text-primary mb-1">Para que serve o Semestre Global?</p>
                <p>
                  Relógio oficial do Ramo Estudantil IEEE CEFET/RJ. Sugere automaticamente a edição de abertura do PSE e serve de referência para a contagem de antiguidade da banca avaliadora.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Linha Principal: Título do Semestre Global + Botões de Ação */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-headline text-xl font-bold text-text-primary">
            Semestre Global do Aplicativo:{' '}
            <span className="text-primary">{activeSemester}</span>
          </h3>

          {/* Botão de edição visível apenas para o Administrador Geral */}
          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="primary"
                disabled={Boolean(activePse)}
                title={
                  activePse
                    ? `Encerre o PSE ${activePseFormatted} antes de virar o Semestre Global.`
                    : 'Alterar o Semestre Global do aplicativo'
                }
                className="min-h-[42px] px-4 py-2 text-xs"
                onClick={handleOpenSemesterModal}
              >
                {activePse
                  ? '🔒 Semestre Travado (PSE Ativo)'
                  : `📅 ${systemConfig?.isInitialized ? 'Virar / Ajustar Semestre' : 'Oficializar Semestre'}`}
              </Button>
            </div>
          )}
        </div>

        {/* Faixa de Informações Rápidas da PCH do Semestre + Botão direto para filtro em /admin/usuarios */}
        <div className="rounded-2xl border border-border/80 bg-surface-muted/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-text-primary leading-relaxed">
            <span className="font-bold text-primary">
              📊 Status PCH {activeSemester}
              {activeTeamScope !== GLOBAL_SCOPE
                ? ` (${formatEquipeDisplayName(activeTeamScope)})`
                : ''}
              :{' '}
            </span>
            {loadingUsersCount ? (
              <span className="text-text-secondary">Calculando envios dos membros...</span>
            ) : (
              <>
                <strong className={pchMetrics.pendingCount > 0 ? 'text-warning' : 'text-success'}>
                  {pchMetrics.pendingCount}{' '}
                  {pchMetrics.pendingCount === 1
                    ? 'membro ainda não enviou'
                    : 'membros ainda não enviaram'}
                </strong>{' '}
                <span className="text-text-secondary">
                  ({pchMetrics.submittedCount} em dia de {pchMetrics.totalMembers} membros ativos).
                </span>
              </>
            )}
          </div>

          <Button
            type="button"
            variant="ghost"
            className="shrink-0 min-h-[34px] px-3 py-1.5 text-xs font-bold text-primary border border-primary/25 bg-white hover:bg-primary-light/50"
            onClick={() => navigate('/admin/usuarios?pch=pendente')}
          >
            📋 Ver sem envio ({pchMetrics.pendingCount}) ➔
          </Button>
        </div>

        {/* Trava informativa quando há PSE ativo em andamento (Etapa 07) */}
        {activePse && (
          <div className="rounded-xl border border-primary/25 bg-primary-light/30 p-3 text-xs text-text-primary">
            🔒 <strong>Virada de Semestre bloqueada:</strong> existe um PSE ativo na edição{' '}
            <strong>{activePseFormatted}</strong>. Encerre o processo seletivo atual antes de mudar o Semestre Global para garantir que os novos membros tomem posse com o semestre de ingresso e a carência de banca corretos.
            {hasEditionMismatch && (
              <span> (Edição do PSE: <strong>{activePseFormatted}</strong> • Semestre Global atual: <strong>{activeSemester}</strong>).</span>
            )}
          </div>
        )}

        {/* Toast de sucesso */}
        {toast && (
          <div className="rounded-xl border border-primary bg-primary-light p-3 text-xs font-bold text-primary">
            {toast}
          </div>
        )}
      </Card>

      {/* Modal de Virada / Definição do Semestre Global */}
      <Modal
        open={isModalOpen}
        title="Definir Semestre Global"
        onClose={() => !isSavingSemester && setIsModalOpen(false)}
        footer={
          <div className="flex items-center justify-end gap-3">
            <Button
              variant="ghost"
              onClick={() => setIsModalOpen(false)}
              disabled={isSavingSemester}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={handleConfirmSemesterSave}
              disabled={!parsedDraft || isSavingSemester}
            >
              {isSavingSemester
                ? 'Salvando...'
                : parsedDraft
                  ? `Confirmar ${parsedDraft.semestreAtivo}`
                  : 'Formato Inválido'}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-secondary">
            Escolha ou digite o semestre acadêmico ativo do Ramo Estudantil IEEE CEFET/RJ no padrão{' '}
            <strong>AAAA.1</strong> ou <strong>AAAA.2</strong>.
          </p>

          {/* Atalhos rápidos para evitar erro de digitação */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
              Atalhos Rápidos
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDraftSemester(prevSuggestion)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  draftSemester === prevSuggestion
                    ? 'border-primary bg-primary-light text-primary'
                    : 'border-border bg-background text-text-secondary hover:border-primary/40'
                }`}
              >
                ◀ Anterior ({prevSuggestion})
              </button>
              <button
                type="button"
                onClick={() => setDraftSemester(activeSemester)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  draftSemester === activeSemester
                    ? 'border-primary bg-primary-light text-primary'
                    : 'border-border bg-background text-text-secondary hover:border-primary/40'
                }`}
              >
                ● Atual ({activeSemester})
              </button>
              <button
                type="button"
                onClick={() => setDraftSemester(nextSuggestion)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  draftSemester === nextSuggestion
                    ? 'border-primary bg-primary-light text-primary'
                    : 'border-border bg-background text-text-secondary hover:border-primary/40'
                }`}
              >
                Próximo ({nextSuggestion}) ▶
              </button>
            </div>
          </div>

          {/* Campo de entrada validado */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold uppercase text-text-secondary">
              Código do Semestre (AAAA.1 ou AAAA.2)
            </label>
            <Input
              value={draftSemester}
              onChange={(e) => {
                setDraftSemester(e.target.value);
                setModalError('');
              }}
              placeholder="Ex: 2026.2"
              maxLength={6}
            />
            {!parsedDraft && draftSemester.trim() !== '' && (
              <span className="text-xs font-semibold text-error">
                Formato inválido. Use apenas ano de 4 dígitos + .1 ou .2 (exemplo: 2026.1 ou 2026.2).
              </span>
            )}
          </div>

          {/* Card informativo da notificação automática na virada do semestre */}
          <div className="rounded-xl border border-warning/50 bg-warning-light/30 p-3.5 text-xs text-text-primary flex flex-col gap-1">
            <span className="font-bold text-text-primary flex items-center gap-1.5">
              🔔 Notificação Automática na Virada ({parsedDraft?.semestreAtivo ?? activeSemester})
            </span>
            <p className="text-text-secondary leading-relaxed">
              Ao confirmar um novo semestre, todos os membros ativos serão <strong>notificados automaticamente na aba Notif.</strong> A obrigatoriedade de preenchimento ao entrar no app passa a valer para <strong>{parsedDraft?.semestreAtivo ?? activeSemester}</strong>, e a edição da PCH continua sempre aberta no Perfil.
            </p>
          </div>

          {/* Resumo didático do impacto da mudança */}
          <div className="rounded-xl border border-primary/25 bg-primary-light/30 p-3.5 text-xs text-text-primary flex flex-col gap-1.5">
            <span className="font-bold text-primary">
              Resumo da atualização ({activeSemester} → {parsedDraft?.semestreAtivo ?? '---'}):
            </span>
            <ul className="list-disc pl-4 space-y-1 text-text-secondary">
              <li>
                Ao clicar em <em>Iniciar Novo PSE</em>, o sistema já sugerirá automaticamente a edição{' '}
                <strong>{parsedDraft?.semestreAtivo ?? '---'}</strong>.
              </li>
              <li>
                A contagem de tempo de casa dos membros (carência de 6 meses / 1 PSE para avaliação) passa a usar{' '}
                <strong>{parsedDraft?.semestreAtivo ?? '---'}</strong> como referência.
              </li>
            </ul>
          </div>

          {modalError && (
            <div className="rounded-xl border border-error/40 bg-error-light/30 p-3 text-xs font-bold text-error">
              {modalError}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
