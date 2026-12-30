// ============================================================================
// PchScheduleGrid.jsx
// Componente Reutilizável da Grade Semanal de Disponibilidade (PCH) — Etapa 05.
//
// COMO FUNCIONA (JEITO B — MARCAÇÃO SIMPLES LIVRE / OCUPADO):
//   - Exibe uma matriz de 6 dias (Seg a Sáb) x 14 faixas de 1h (08:00 às 22:00).
//   - Cada célula tem um ID único no formato "dia_hora" (ex: "seg_08", "qua_14").
//   - Se o ID estiver dentro do array `value` (slots), o bloco fica VERDE (Livre);
//     caso contrário, fica CINZA (Ocupado).
//   - No desktop (mouse), suporta "Clique e Arraste" (Click-and-Drag): ao clicar
//     em um bloco e arrastar, os blocos percorridos assumem o mesmo estado inicial.
//   - No mobile (touch/caneta), apenas o toque simples alterna o bloco; arrastar
//     rola a tela e a grade horizontalmente sem marcar horários por acidente.
// ============================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '../../ui/Badge/Badge';
import { Button } from '../../ui/Button/Button';
import {
  PCH_DAYS,
  PCH_HOURS,
  PCH_MIN_WEEKDAY_HOURS,
  PCH_MODES,
  PCH_SHIFTS,
  buildSlotId,
  countWeekdayHours,
  hasOnlineMode,
  hasPresencialMode,
  sanitizeSlotModes,
  sanitizeSlots,
} from '../../../app/services/pchService';

export function PchScheduleGrid({
  value = [],
  onChange,
  slotModes = {},
  onSlotModesChange = null,
  minWeekdayHours = PCH_MIN_WEEKDAY_HOURS,
  readOnly = false,
  onCopyPrevious = null,
  previousSemesterLabel = '',
  copyLoading = false,
}) {
  // Pincel de modalidade ativo (usado ao clicar/arrastar novos blocos)
  const [activeMode, setActiveMode] = useState(PCH_MODES.PRESENCIAL);
  const supportsModes = typeof onSlotModesChange === 'function' || (slotModes && Object.keys(slotModes).length > 0);

  // Converte a lista de slots em um Set para consulta instantânea O(1) ao renderizar as 84 células
  const selectedSet = useMemo(() => new Set(value), [value]);
  const normalizedModes = useMemo(
    () => sanitizeSlotModes(value, slotModes),
    [value, slotModes]
  );

  // Refs síncronos com o estado mais recente (evita corrida entre cliques rápidos no mesmo frame)
  const latestSetRef = useRef(new Set(value));
  const latestModesRef = useRef(normalizedModes);
  const activeModeRef = useRef(activeMode);
  useEffect(() => {
    latestSetRef.current = new Set(value);
  }, [value]);
  useEffect(() => {
    latestModesRef.current = normalizedModes;
  }, [normalizedModes]);
  useEffect(() => {
    activeModeRef.current = activeMode;
  }, [activeMode]);

  // Refs síncronos para controlar o arraste com mouse ("add" | "remove" | "switch") sem atraso de re-render
  const isDraggingRef = useRef(false);
  const dragActionRef = useRef(null);

  // Refs para distinguir toque rápido (selecionar) de arraste/rolagem no mobile (touch/pen)
  const lastPointerTypeRef = useRef('mouse');
  const touchStartRef = useRef(null);
  const touchMovedRef = useRef(false);

  const TOUCH_MOVE_THRESHOLD_PX = 8;

  // Monitora soltura/cancelamento e deslocamento de toque na janela inteira
  useEffect(() => {
    const handlePointerMove = (e) => {
      if (e.pointerType === 'mouse' || !touchStartRef.current) return;
      const dx = e.clientX - touchStartRef.current.x;
      const dy = e.clientY - touchStartRef.current.y;
      if (Math.hypot(dx, dy) > TOUCH_MOVE_THRESHOLD_PX) {
        touchMovedRef.current = true;
      }
    };

    const handlePointerCancel = () => {
      isDraggingRef.current = false;
      dragActionRef.current = null;
      touchMovedRef.current = true;
      touchStartRef.current = null;
    };

    const stopDragging = () => {
      isDraggingRef.current = false;
      dragActionRef.current = null;
      touchStartRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('mouseup', stopDragging);
    window.addEventListener('blur', handlePointerCancel);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('mouseup', stopDragging);
      window.removeEventListener('blur', handlePointerCancel);
    };
  }, []);

  const emitChange = (nextSlots, nextModes) => {
    const cleanSlots = sanitizeSlots(nextSlots);
    const cleanModes = sanitizeSlotModes(cleanSlots, nextModes);
    latestSetRef.current = new Set(cleanSlots);
    latestModesRef.current = cleanModes;
    if (onChange) onChange(cleanSlots);
    if (onSlotModesChange) onSlotModesChange(cleanModes);
  };

  // DIDÁTICO: Combina ou remove apenas a modalidade do pincel escolhido ('presencial' ou 'online'),
  // permitindo que o usuário deixe os dois ativos lado a lado ('ambos') sem um apagar o outro.
  const applyModeOperation = (nextSet, nextModes, slotId, operation, targetMode) => {
    const currentlyFree = nextSet.has(slotId);
    const currentMode = currentlyFree ? nextModes[slotId] || PCH_MODES.PRESENCIAL : null;
    const hasPres = currentlyFree && hasPresencialMode(currentMode);
    const hasOnl = currentlyFree && hasOnlineMode(currentMode);

    let nextPres = hasPres;
    let nextOnl = hasOnl;

    if (operation === 'addMode') {
      if (targetMode === PCH_MODES.PRESENCIAL) nextPres = true;
      else if (targetMode === PCH_MODES.ONLINE) nextOnl = true;
    } else if (operation === 'removeMode') {
      if (targetMode === PCH_MODES.PRESENCIAL) nextPres = false;
      else if (targetMode === PCH_MODES.ONLINE) nextOnl = false;
    }

    if (nextPres && nextOnl) {
      nextSet.add(slotId);
      nextModes[slotId] = PCH_MODES.AMBOS;
    } else if (nextPres) {
      nextSet.add(slotId);
      nextModes[slotId] = PCH_MODES.PRESENCIAL;
    } else if (nextOnl) {
      nextSet.add(slotId);
      nextModes[slotId] = PCH_MODES.ONLINE;
    } else {
      nextSet.delete(slotId);
      delete nextModes[slotId];
    }
  };

  const slotHasMode = (slotId, targetMode, setRef = latestSetRef.current, modesRef = latestModesRef.current) => {
    if (!setRef.has(slotId)) return false;
    const mode = modesRef[slotId] || PCH_MODES.PRESENCIAL;
    return targetMode === PCH_MODES.ONLINE ? hasOnlineMode(mode) : hasPresencialMode(mode);
  };

  // Alterna apenas a modalidade do pincel ativo em um único slot (usado no toque mobile, clique inicial e teclado)
  const toggleSlot = (slotId) => {
    const brushMode = onSlotModesChange ? activeModeRef.current : PCH_MODES.PRESENCIAL;
    const alreadyHasBrushMode = slotHasMode(slotId, brushMode);
    const nextAction = {
      type: alreadyHasBrushMode ? 'removeMode' : 'addMode',
      mode: brushMode,
    };
    applySlotChange(slotId, nextAction);
    return nextAction;
  };

  // Aplica adição ou remoção de modalidade em um único slot de forma síncrona
  const applySlotChange = (slotId, action) => {
    if (readOnly || !onChange) return;
    const nextSet = new Set(latestSetRef.current);
    const nextModes = { ...latestModesRef.current };

    applyModeOperation(nextSet, nextModes, slotId, action.type, action.mode);

    emitChange(Array.from(nextSet), nextModes);
  };

  // No mouse, inicia imediatamente o clique-e-arraste.
  // No touch/caneta, apenas registra a posição inicial para não bloquear a rolagem nem selecionar ao arrastar.
  const handleCellPointerDown = (e, slotId) => {
    if (readOnly) return;
    lastPointerTypeRef.current = e.pointerType || 'mouse';
    touchMovedRef.current = false;

    if (e.pointerType !== 'mouse') {
      touchStartRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    if (e.button !== 0) return;
    e.preventDefault();

    const nextAction = toggleSlot(slotId);
    isDraggingRef.current = true;
    dragActionRef.current = nextAction;
  };

  // Enquanto o botão esquerdo do mouse estiver pressionado, pinta/limpa por onde passa
  const handleCellPointerEnter = (e, slotId) => {
    if (readOnly || e.pointerType !== 'mouse' || !isDraggingRef.current || !dragActionRef.current) {
      return;
    }

    if ((e.buttons & 1) !== 1) {
      isDraggingRef.current = false;
      dragActionRef.current = null;
      return;
    }

    applySlotChange(slotId, dragActionRef.current);
  };

  // Executa a alternância no toque simples (mobile) ou teclado (Enter/Espaço)
  const handleCellClick = (e, slotId) => {
    if (readOnly) return;

    // Ignora cliques disparados após arraste/rolagem no touch
    if (touchMovedRef.current) {
      touchMovedRef.current = false;
      return;
    }

    // Ativação via teclado sempre tem e.detail === 0
    if (e.detail === 0) {
      toggleSlot(slotId);
      return;
    }

    // Cliques de mouse já foram tratados imediatamente no pointerDown
    if (lastPointerTypeRef.current === 'mouse') return;

    toggleSlot(slotId);
  };

  // Atalho: adiciona ou remove a modalidade do pincel ativo em todas as horas de um turno inteiro
  const handleToggleShift = (shiftKey) => {
    if (readOnly || !onChange) return;
    const hours = PCH_SHIFTS[shiftKey] ?? [];
    const shiftSlots = PCH_DAYS.flatMap((d) => hours.map((h) => buildSlotId(d.id, h)));
    const brushMode = onSlotModesChange ? activeModeRef.current : PCH_MODES.PRESENCIAL;

    const allHaveBrushMode = shiftSlots.every((id) =>
      slotHasMode(id, brushMode, selectedSet, normalizedModes)
    );
    const nextSet = new Set(selectedSet);
    const nextModes = { ...normalizedModes };
    const operation = allHaveBrushMode ? 'removeMode' : 'addMode';

    for (const id of shiftSlots) {
      applyModeOperation(nextSet, nextModes, id, operation, brushMode);
    }

    emitChange(Array.from(nextSet), nextModes);
  };

  // Atalho: clicando no cabeçalho do dia (ex: "Seg"), adiciona ou remove o modo ativo na coluna inteira
  const handleToggleDayColumn = (dayId) => {
    if (readOnly || !onChange) return;
    const daySlots = PCH_HOURS.map((h) => buildSlotId(dayId, h));
    const brushMode = onSlotModesChange ? activeModeRef.current : PCH_MODES.PRESENCIAL;

    const allHaveBrushMode = daySlots.every((id) =>
      slotHasMode(id, brushMode, selectedSet, normalizedModes)
    );
    const nextSet = new Set(selectedSet);
    const nextModes = { ...normalizedModes };
    const operation = allHaveBrushMode ? 'removeMode' : 'addMode';

    for (const id of daySlots) {
      applyModeOperation(nextSet, nextModes, id, operation, brushMode);
    }

    emitChange(Array.from(nextSet), nextModes);
  };

  const handleClearAll = () => {
    if (readOnly || !onChange) return;
    emitChange([], {});
  };

  const totalHours = selectedSet.size;
  const weekdayHours = useMemo(() => countWeekdayHours(Array.from(selectedSet)), [selectedSet]);
  const meetsMinWeekday = weekdayHours >= minWeekdayHours;
  const presencialCount = useMemo(
    () =>
      Array.from(selectedSet).filter((id) =>
        hasPresencialMode(normalizedModes[id] || PCH_MODES.PRESENCIAL)
      ).length,
    [selectedSet, normalizedModes]
  );
  const onlineCount = useMemo(
    () =>
      Array.from(selectedSet).filter((id) =>
        hasOnlineMode(normalizedModes[id] || PCH_MODES.PRESENCIAL)
      ).length,
    [selectedSet, normalizedModes]
  );

  return (
    <div className="flex flex-col gap-3 select-none">
      {/* Barra superior: Contadores (total, mínimo Seg–Sex, Presencial/Online) + Pincel + Atalhos */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-border/80 bg-surface-muted/40 p-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant={totalHours > 0 ? 'success' : 'info'}>
              🕒 {totalHours}h {totalHours === 1 ? 'livre' : 'livres'}
            </Badge>
            {minWeekdayHours > 0 && (
              <Badge variant={meetsMinWeekday ? 'success' : 'warning'}>
                {meetsMinWeekday ? '✅' : '⚠️'} Seg–Sex: {weekdayHours}/{minWeekdayHours}h
              </Badge>
            )}
            {supportsModes && (
              <>
                <Badge variant="success">🏢 {presencialCount}h Presencial</Badge>
                <Badge variant="info">💻 {onlineCount}h Online</Badge>
              </>
            )}
          </div>

          {!readOnly && onSlotModesChange && (
            <div className="flex items-center gap-1.5 rounded-xl border border-border/80 bg-white p-1 self-start lg:self-auto">
              <span className="px-1.5 text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                Marcar como:
              </span>
              <button
                type="button"
                onClick={() => setActiveMode(PCH_MODES.PRESENCIAL)}
                aria-pressed={activeMode === PCH_MODES.PRESENCIAL}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  activeMode === PCH_MODES.PRESENCIAL
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-text-secondary hover:bg-surface-muted'
                }`}
              >
                🏢 Presencial
              </button>
              <button
                type="button"
                onClick={() => setActiveMode(PCH_MODES.ONLINE)}
                aria-pressed={activeMode === PCH_MODES.ONLINE}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  activeMode === PCH_MODES.ONLINE
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-text-secondary hover:bg-surface-muted'
                }`}
              >
                💻 Online
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          {!readOnly && (
            <span className="text-[11px] text-text-secondary">
              {onSlotModesChange
                ? 'Escolha Presencial ou Online e clique/arraste nos horários livres (marcar os dois no mesmo horário mantém ambos lado a lado).'
                : 'No PC, clique ou arraste nos horários livres. No celular, toque para marcar ou arraste para rolar.'}
            </span>
          )}

          {!readOnly && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {onCopyPrevious && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={copyLoading}
                  onClick={onCopyPrevious}
                  className="min-h-0 py-1.5 px-2.5 text-[11px] font-bold"
                >
                  {copyLoading
                    ? 'Copiando...'
                    : `📋 Copiar de ${previousSemesterLabel || 'Semestre Anterior'}`}
                </Button>
              )}
              <button
                type="button"
                onClick={() => handleToggleShift('manha')}
                className="rounded-lg border border-border bg-white px-2.5 py-1 text-[11px] font-bold text-text-primary hover:border-primary/40 hover:bg-primary-light/30 transition cursor-pointer"
              >
                ☀️ Manhã (08h–12h)
              </button>
              <button
                type="button"
                onClick={() => handleToggleShift('tarde')}
                className="rounded-lg border border-border bg-white px-2.5 py-1 text-[11px] font-bold text-text-primary hover:border-primary/40 hover:bg-primary-light/30 transition cursor-pointer"
              >
                ⛅ Tarde (13h–18h)
              </button>
              <button
                type="button"
                onClick={() => handleToggleShift('noite')}
                className="rounded-lg border border-border bg-white px-2.5 py-1 text-[11px] font-bold text-text-primary hover:border-primary/40 hover:bg-primary-light/30 transition cursor-pointer"
              >
                🌙 Noite (18h–22h)
              </button>
              {totalHours > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="rounded-lg border border-error/30 bg-error-light/30 px-2.5 py-1 text-[11px] font-bold text-error hover:bg-error-light/60 transition cursor-pointer"
                >
                  🗑️ Limpar
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Tabela da Grade Semanal (6 dias x 14 faixas de 1h) */}
      <div className="overflow-x-auto overscroll-x-contain rounded-2xl border border-border/80 bg-white shadow-xs">
        <table className="w-full min-w-[600px] border-collapse text-center text-xs">
          <thead>
            <tr className="border-b border-border/70 bg-surface-muted">
              <th className="sticky left-0 z-10 w-24 bg-surface-muted py-2.5 px-2 text-[11px] font-bold uppercase tracking-wider text-text-secondary border-r border-border/60">
                Horário
              </th>
              {PCH_DAYS.map((day) => (
                <th key={day.id} className="py-2 px-1">
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => handleToggleDayColumn(day.id)}
                    title={readOnly ? day.label : `Marcar/desmarcar ${day.label} inteiro`}
                    className={`w-full rounded-lg py-1 text-xs font-extrabold uppercase tracking-wider transition ${
                      readOnly
                        ? 'text-text-primary cursor-default'
                        : 'text-primary hover:bg-primary-light/50 cursor-pointer'
                    }`}
                  >
                    {day.label}
                  </button>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {PCH_HOURS.map((hour) => {
              const nextHour = String(Number(hour) + 1).padStart(2, '0');
              return (
                <tr key={hour} className="border-b border-border/40 last:border-b-0">
                  <td className="sticky left-0 z-10 py-1.5 px-2 font-bold text-[11px] text-text-secondary bg-background border-r border-border/60 whitespace-nowrap">
                    {hour}:00 - {nextHour}:00
                  </td>

                  {PCH_DAYS.map((day) => {
                    const slotId = buildSlotId(day.id, hour);
                    const isFree = selectedSet.has(slotId);
                    const mode = normalizedModes[slotId] || PCH_MODES.PRESENCIAL;
                    const isPresencial = isFree && hasPresencialMode(mode);
                    const isOnline = isFree && hasOnlineMode(mode);
                    const isBoth = isPresencial && isOnline;

                    const ariaState = !isFree
                      ? 'Ocupado'
                      : isBoth
                        ? 'Livre Presencial e Online'
                        : isOnline
                          ? 'Livre Online'
                          : 'Livre Presencial';

                    return (
                      <td key={slotId} className="p-1">
                        <button
                          type="button"
                          disabled={readOnly}
                          onPointerDown={(e) => handleCellPointerDown(e, slotId)}
                          onPointerEnter={(e) => handleCellPointerEnter(e, slotId)}
                          onClick={(e) => handleCellClick(e, slotId)}
                          aria-label={`${day.label} ${hour}:00 — ${ariaState}`}
                          aria-pressed={isFree}
                          className={`w-full h-8 md:h-7 rounded-lg text-[11px] font-bold transition-all duration-100 flex items-center justify-center touch-manipulation whitespace-nowrap overflow-hidden ${
                            isFree
                              ? isBoth
                                ? 'p-0 shadow-xs ring-1 ring-slate-300'
                                : isOnline
                                  ? 'px-1 bg-sky-600 text-white shadow-xs ring-1 ring-sky-700/30'
                                  : 'px-1 bg-emerald-600 text-white shadow-xs ring-1 ring-emerald-700/30'
                              : 'px-1 bg-surface-muted/60 text-text-secondary/60 hover:bg-border/50'
                          } ${readOnly ? 'cursor-default' : 'cursor-pointer'}`}
                        >
                          {!isFree ? (
                            '—'
                          ) : !supportsModes ? (
                            '✅ Livre'
                          ) : isBoth ? (
                            /* DIDÁTICO: Quando o usuário marca os dois no mesmo horário, exibimos Presencial e Online lado a lado */
                            <span className="grid h-full w-full grid-cols-2 text-[10px] font-bold">
                              <span className="flex items-center justify-center bg-emerald-600 text-white border-r border-white/40 px-1">
                                🏢 Pres.
                              </span>
                              <span className="flex items-center justify-center bg-sky-600 text-white px-1">
                                💻 Onl.
                              </span>
                            </span>
                          ) : isOnline ? (
                            '💻 Online'
                          ) : (
                            '🏢 Presenc.'
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Legenda didática no rodapé da grade */}
      <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] text-text-secondary px-1">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-xs bg-emerald-600" />
            <strong>Verde:</strong> {supportsModes ? 'Presencial' : 'Horário Livre'}
          </span>
          {supportsModes && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-xs bg-sky-600" />
                <strong>Azul:</strong> Online
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-flex h-3 w-4 overflow-hidden rounded-xs">
                  <span className="h-full w-1/2 bg-emerald-600" />
                  <span className="h-full w-1/2 bg-sky-600" />
                </span>
                <strong>Dividido:</strong> Presencial e Online
              </span>
            </>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-xs bg-surface-muted border border-border" />
            <strong>Cinza:</strong> Em aula / Ocupado
          </span>
        </div>
        {!readOnly && (
          <span>Dica: clique no nome do dia (ex: Seg) para marcar a coluna inteira.</span>
        )}
      </div>
    </div>
  );
}
