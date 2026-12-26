// ============================================================================
// PchScheduleGrid.jsx
// Componente Reutilizável da Grade Semanal de Disponibilidade (PCH) — Etapa 05.
//
// COMO FUNCIONA (JEITO B — MARCAÇÃO SIMPLES LIVRE / OCUPADO):
//   - Exibe uma matriz de 6 dias (Seg a Sáb) x 14 faixas de 1h (08:00 às 22:00).
//   - Cada célula tem um ID único no formato "dia_hora" (ex: "seg_08", "qua_14").
//   - Se o ID estiver dentro do array `value` (slots), o bloco fica VERDE (Livre);
//     caso contrário, fica CINZA (Ocupado).
//   - Suporta "Clique e Arraste" (Click-and-Drag): ao clicar em um bloco e
//     arrastar o mouse, todos os blocos por onde o cursor passar assumem o
//     mesmo estado inicial (pintando de verde ou limpando vários de uma vez).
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

  // Refs síncronos para controlar o arraste ("add" ou "remove") sem atraso de re-render
  const isDraggingRef = useRef(false);
  const dragModeRef = useRef(null);

  // Quando o usuário solta o botão do mouse em qualquer lugar da janela, encerra o arraste
  useEffect(() => {
    const stopDragging = () => {
      isDraggingRef.current = false;
      dragModeRef.current = null;
    };

    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);
    window.addEventListener('mouseup', stopDragging);
    window.addEventListener('blur', stopDragging);
    return () => {
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
      window.removeEventListener('mouseup', stopDragging);
      window.removeEventListener('blur', stopDragging);
    };
  }, []);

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

  // Inicia o clique ou arraste em uma célula (apenas botão esquerdo do mouse ou toque)
  const handleCellPointerDown = (e, slotId) => {
    if (readOnly) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();

    const isAlreadySelected = latestSetRef.current.has(slotId);
    const nextMode = isAlreadySelected ? 'remove' : 'add';

    isDraggingRef.current = true;
    dragModeRef.current = nextMode;
    applySlotChange(slotId, nextMode);
  };

  // Enquanto o botão estiver REALMENTE pressionado (e.buttons === 1), pinta/limpa por onde passa
  const handleCellPointerEnter = (e, slotId) => {
    if (readOnly || !isDraggingRef.current || !dragModeRef.current) return;

    // Se o botão esquerdo do mouse já foi solto, encerra o arraste imediatamente
    // (impede que mover o cursor apague células vizinhas sem estar segurando o clique!)
    if (e.pointerType === 'mouse' && (e.buttons & 1) !== 1) {
      isDraggingRef.current = false;
      dragModeRef.current = null;
      return;
    }

    applySlotChange(slotId, dragModeRef.current);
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
              Clique ou arraste nos horários em que você está <strong>livre</strong>.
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
      <div className="overflow-x-auto rounded-2xl border border-border/80 bg-white shadow-xs">
        <table className="w-full min-w-[460px] border-collapse text-center text-xs">
          <thead>
            <tr className="border-b border-border/70 bg-surface-muted/60">
              <th className="w-20 py-2.5 px-2 text-[11px] font-bold uppercase tracking-wider text-text-secondary border-r border-border/60">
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
                  <td className="py-1.5 px-2 font-bold text-[11px] text-text-secondary bg-surface-muted/25 border-r border-border/60 whitespace-nowrap">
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
                          aria-label={`${day.label} ${hour}:00 — ${isFree ? 'Livre' : 'Ocupado'}`}
                          aria-pressed={isFree}
                          className={`w-full h-7 rounded-lg text-[11px] font-bold transition-all duration-100 flex items-center justify-center ${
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
