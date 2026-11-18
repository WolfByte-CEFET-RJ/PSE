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

import { useEffect, useRef, useState } from 'react';
import { Card } from '../../../../components/ui/Card/Card';
import { Badge } from '../../../../components/ui/Badge/Badge';
import { Button } from '../../../../components/ui/Button/Button';
import { Input } from '../../../../components/ui/Input/Input';
import { Modal } from '../../../../components/ui/Modal/Modal';
import { useAuth } from '../../../../app/auth/AuthContext';
import { ROLES } from '../../../../app/auth/roles';
import { formatPseEdition } from '../../../../app/services/pseService';
import {
  getNextSemesterString,
  getPreviousSemesterString,
  parseSemesterString,
  updateSystemConfig,
} from '../../../../app/services/systemService';

export function SemesterControlCard() {
  const { user, currentRole, systemConfig, activeSemester, activePse, reloadSystemConfig } = useAuth();

  // Apenas o Administrador Geral ('admin') possui permissão de escrita em /config/system
  const isAdmin = currentRole === ROLES.ADMIN;

  // Estado de feedback visual
  const [toast, setToast] = useState('');

  // Estados do Modal de Virada / Definição de Semestre
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [draftSemester, setDraftSemester] = useState('');
  const [draftPchObrigatorio, setDraftPchObrigatorio] = useState(true);
  const [modalError, setModalError] = useState('');
  const [isSavingSemester, setIsSavingSemester] = useState(false);
  const [isTogglingPch, setIsTogglingPch] = useState(false);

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
    setTimeout(() => setToast(''), 4500);
  };

  // Abre o modal já sugerindo:
  // - O semestre atual, caso /config/system ainda nunca tenha sido oficializado no banco;
  // - O próximo semestre acadêmico (ex: 2026.1 -> 2026.2), caso já esteja oficializado.
  const handleOpenSemesterModal = () => {
    setModalError('');
    const suggested = systemConfig?.isInitialized
      ? getNextSemesterString(activeSemester)
      : activeSemester;

    setDraftSemester(suggested);
    setDraftPchObrigatorio(true);
    setIsModalOpen(true);
  };

  // Alterna rapidamente a cobrança semestral de PCH dos membros (exclusivo Admin)
  const handleTogglePchObrigatorio = async () => {
    if (!isAdmin || isTogglingPch) return;
    setIsTogglingPch(true);
    try {
      const nextValue = !systemConfig?.pchObrigatorio;
      await updateSystemConfig({
        semestreAtivo: activeSemester,
        pchObrigatorio: nextValue,
        uid: user?.id ?? null,
      });
      await reloadSystemConfig();
      showToast(
        nextValue
          ? `🔔 Cobrança de PCH semestral (${activeSemester}) ativada para todos os membros!`
          : '🔕 Cobrança de PCH semestral desativada.'
      );
    } catch (_err) {
      showToast('❌ Erro ao alterar cobrança de PCH.');
    } finally {
      setIsTogglingPch(false);
    }
  };

  // Confirma e grava o novo Semestre Global no Firestore (/config/system)
  const handleConfirmSemesterSave = async () => {
    if (!isAdmin || isSavingSemester) return;

    setModalError('');
    const parsed = parseSemesterString(draftSemester);
    if (!parsed) {
      setModalError('Formato inválido. Digite o ano com 4 dígitos seguido de .1 ou .2 (ex: 2026.1 ou 2026.2).');
      return;
    }

    setIsSavingSemester(true);
    try {
      await updateSystemConfig({
        semestreAtivo: parsed.semestreAtivo,
        pchObrigatorio: Boolean(draftPchObrigatorio),
        uid: user?.id ?? null,
      });
      await reloadSystemConfig();
      setIsModalOpen(false);
      showToast(`Semestre Global oficializado em ${parsed.semestreAtivo}!`);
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
            {systemConfig?.pchObrigatorio && (
              <Badge variant="warning">🔔 Coleta de PCH Ativa</Badge>
            )}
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

        {/* Linha Principal: Título do Semestre Global + Botão de Ação */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-headline text-xl font-bold text-text-primary">
            Semestre Global do Aplicativo:{' '}
            <span className="text-primary">{activeSemester}</span>
          </h3>

          {/* Botões de edição visíveis apenas para o Administrador Geral */}
          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="secondary"
                disabled={isTogglingPch}
                className="min-h-[42px] px-3.5 py-2 text-xs"
                onClick={handleTogglePchObrigatorio}
              >
                {systemConfig?.pchObrigatorio
                  ? '🔕 Pausar Cobrança de PCH'
                  : '🔔 Cobrar PCH dos Membros'}
              </Button>
              <Button
                variant="primary"
                className="min-h-[42px] px-4 py-2 text-xs"
                onClick={handleOpenSemesterModal}
              >
                📅 {systemConfig?.isInitialized ? 'Virar / Ajustar Semestre' : 'Oficializar Semestre'}
              </Button>
            </div>
          )}
        </div>

        {/* Alerta caso haja PSE aberto em outra edição */}
        {hasEditionMismatch && (
          <div className="rounded-xl border border-warning/40 bg-warning-light/40 p-3 text-xs text-text-primary">
            ⚠️ <strong>Atenção:</strong> Existe um PSE ativo na edição{' '}
            <strong>{activePseFormatted}</strong>, enquanto o Semestre Global está em{' '}
            <strong>{activeSemester}</strong>. O processo em andamento mantém sua edição própria, e novos PSEs usarão{' '}
            <strong>{activeSemester}</strong> como sugestão padrão.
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

          {/* Opção de ativar cobrança de renovação do PCH no novo semestre */}
          <label className="flex items-start gap-2.5 rounded-xl border border-border bg-surface-muted/40 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={draftPchObrigatorio}
              onChange={(e) => setDraftPchObrigatorio(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border text-primary focus:ring-primary"
            />
            <span className="text-xs text-text-primary leading-relaxed">
              <strong>Solicitar renovação do PCH Semestral:</strong> exibe um lembrete na Home para que todos os membros atualizem seus horários livres para{' '}
              <strong>{parsedDraft?.semestreAtivo ?? activeSemester}</strong>.
            </span>
          </label>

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
