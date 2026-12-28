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

import { useEffect, useMemo, useRef } from 'react';
import { Badge } from '../../ui/Badge/Badge';
import { Button } from '../../ui/Button/Button';
import {
  PCH_DAYS,
  PCH_HOURS,
  PCH_SHIFTS,
  buildSlotId,
  sanitizeSlots,
} from '../../../app/services/pchService';

export function PchScheduleGrid({
  value = [],
  onChange,
  readOnly = false,
  onCopyPrevious = null,
  previousSemesterLabel = '',
  copyLoading = false,
}) {
  // Converte a lista de slots em um Set para consulta instantânea O(1) ao renderizar as 84 células
  const selectedSet = useMemo(() => new Set(value), [value]);

  // Ref síncrono com o estado mais recente dos slots (evita que dois eventos rápidos no mesmo
  // frame leiam um selectedSet desatualizado e sobrescrevam o clique anterior!)
  const latestSetRef = useRef(new Set(value));
  useEffect(() => {
    latestSetRef.current = new Set(value);
  }, [value]);

  // Refs síncronos para controlar o arraste com mouse ("add" ou "remove") sem atraso de re-render
  const isDraggingRef = useRef(false);
  const dragModeRef = useRef(null);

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
      dragModeRef.current = null;
      touchMovedRef.current = true;
      touchStartRef.current = null;
    };

    const stopDragging = () => {
      isDraggingRef.current = false;
      dragModeRef.current = null;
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

  // Alterna o estado de um único slot (usado no toque mobile e teclado)
  const toggleSlot = (slotId) => {
    const isAlreadySelected = latestSetRef.current.has(slotId);
    const nextMode = isAlreadySelected ? 'remove' : 'add';
    applySlotChange(slotId, nextMode);
    return nextMode;
  };

  // Aplica a adição ou remoção de um único slot de forma síncrona e avisa o pai via onChange
  const applySlotChange = (slotId, mode) => {
    if (readOnly || !onChange) return;
    const nextSet = new Set(latestSetRef.current);

    if (mode === 'add') {
      nextSet.add(slotId);
    } else {
      nextSet.delete(slotId);
    }

    latestSetRef.current = nextSet;
    onChange(sanitizeSlots(Array.from(nextSet)));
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

    const nextMode = toggleSlot(slotId);
    isDraggingRef.current = true;
    dragModeRef.current = nextMode;
  };

  // Enquanto o botão esquerdo do mouse estiver pressionado, pinta/limpa por onde passa
  const handleCellPointerEnter = (e, slotId) => {
    if (readOnly || e.pointerType !== 'mouse' || !isDraggingRef.current || !dragModeRef.current) {
      return;
    }

    if ((e.buttons & 1) !== 1) {
      isDraggingRef.current = false;
      dragModeRef.current = null;
      return;
    }

    applySlotChange(slotId, dragModeRef.current);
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

  // Atalho: marca ou desmarca todas as horas de um turno inteiro (Manhã, Tarde ou Noite)
  const handleToggleShift = (shiftKey) => {
    if (readOnly || !onChange) return;
    const hours = PCH_SHIFTS[shiftKey] ?? [];
    const shiftSlots = PCH_DAYS.flatMap((d) => hours.map((h) => buildSlotId(d.id, h)));

    const allMarked = shiftSlots.every((id) => selectedSet.has(id));
    const nextSet = new Set(selectedSet);

    for (const id of shiftSlots) {
      if (allMarked) {
        nextSet.delete(id);
      } else {
        nextSet.add(id);
      }
    }

    onChange(sanitizeSlots(Array.from(nextSet)));
  };

  // Atalho: clicando no cabeçalho do dia (ex: "Seg"), marca/desmarca o dia inteiro
  const handleToggleDayColumn = (dayId) => {
    if (readOnly || !onChange) return;
    const daySlots = PCH_HOURS.map((h) => buildSlotId(dayId, h));
    const allMarked = daySlots.every((id) => selectedSet.has(id));
    const nextSet = new Set(selectedSet);

    for (const id of daySlots) {
      if (allMarked) {
        nextSet.delete(id);
      } else {
        nextSet.add(id);
      }
    }

    onChange(sanitizeSlots(Array.from(nextSet)));
  };

  const handleClearAll = () => {
    if (readOnly || !onChange) return;
    onChange([]);
  };

  const totalHours = selectedSet.size;

  return (
    <div className="flex flex-col gap-3 select-none">
      {/* Barra superior: Contador de horas + Atalhos rápidos de turno */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 rounded-2xl border border-border/80 bg-surface-muted/40 p-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant={totalHours > 0 ? 'success' : 'info'}>
            🕒 {totalHours} {totalHours === 1 ? 'hora livre marcada' : 'horas livres marcadas'}
          </Badge>
          {!readOnly && (
            <span className="text-[11px] text-text-secondary">
              No PC, clique ou arraste nos horários <strong>livres</strong>. No celular, toque para marcar ou arraste para rolar.
            </span>
          )}
        </div>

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

      {/* Tabela da Grade Semanal (6 dias x 14 faixas de 1h) */}
      <div className="overflow-x-auto overscroll-x-contain rounded-2xl border border-border/80 bg-white shadow-xs">
        <table className="w-full min-w-[460px] border-collapse text-center text-xs">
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

                    return (
                      <td key={slotId} className="p-1">
                        <button
                          type="button"
                          disabled={readOnly}
                          onPointerDown={(e) => handleCellPointerDown(e, slotId)}
                          onPointerEnter={(e) => handleCellPointerEnter(e, slotId)}
                          onClick={(e) => handleCellClick(e, slotId)}
                          aria-label={`${day.label} ${hour}:00 — ${isFree ? 'Livre' : 'Ocupado'}`}
                          aria-pressed={isFree}
                          className={`w-full h-8 md:h-7 rounded-lg text-[11px] font-bold transition-all duration-100 flex items-center justify-center touch-manipulation whitespace-nowrap ${
                            isFree
                              ? 'bg-emerald-600 text-white shadow-xs ring-1 ring-emerald-700/30'
                              : 'bg-surface-muted/60 text-text-secondary/60 hover:bg-border/50'
                          } ${readOnly ? 'cursor-default' : 'cursor-pointer'}`}
                        >
                          {isFree ? '✅ Livre' : '—'}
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
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-xs bg-emerald-600" />
            <strong>Verde:</strong> Horário Livre
          </span>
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
