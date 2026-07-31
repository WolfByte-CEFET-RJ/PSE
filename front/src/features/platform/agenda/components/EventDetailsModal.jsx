// ============================================================
// EventDetailsModal.jsx
// Modal de Detalhes do Evento (Aula, Treinamento ou Reunião)
//
// Como funciona para iniciantes:
//   1. Recebe o objeto 'event' com as informações do compromisso.
//   2. Calcula o status em tempo real com base no relógio do navegador:
//      - ⏳ "Em breve": evento no futuro
//      - 🟢 "Em andamento": evento acontecendo agora
//      - 🔴 "Encerrado": evento já finalizado
//   3. Para TRAINEES: Mostra visão apenas de leitura com o botão de acessar o link.
//   4. Para GESTORES/ADMINS: Exibe também o botão "Editar Evento" para alterar dados.
// ============================================================

import { Modal } from "../../../../components/ui/Modal/Modal";
import { Badge } from "../../../../components/ui/Badge/Badge";
import { Button } from "../../../../components/ui/Button/Button";
import { Can } from "../../../../app/auth/Can";
import { PERMISSIONS } from "../../../../app/auth/permissions";

// Função utilitária que determina o status em tempo real do evento
function getEventStatus(dateKey, startTime = "00:00", endTime = "23:59") {
  if (!dateKey) return { label: "Em breve", variant: "info" };

  const now = new Date();
  
  // Tenta montar as datas de início e fim do evento
  const [startHour, startMin] = startTime.split(":").map(Number);
  const [endHour, endMin] = endTime.split(":").map(Number);

  const eventStart = new Date(`${dateKey}T${startTime}:00`);
  const eventEnd = new Date(`${dateKey}T${endTime}:00`);

  if (isNaN(eventStart.getTime())) {
    return { label: "Em breve", variant: "info" };
  }

  if (now < eventStart) {
    return { label: "⏳ Em breve", variant: "info" };
  } else if (now >= eventStart && now <= eventEnd) {
    return { label: "🟢 Em andamento", variant: "success" };
  } else {
    return { label: "🔴 Encerrado", variant: "neutral" };
  }
}

export function EventDetailsModal({
  open = false,
  event = null,
  onClose,
  onEdit,
}) {
  if (!event) return null;

  const status = getEventStatus(event.dateKey, event.startTime, event.endTime);

  const isOnline = event.modality === "online" || !!event.meetingLink;
  const isRecorded = event.modality === "recorded" || !!event.videoLink;

  return (
    <Modal
      open={open}
      title={event.title ?? "Detalhes do Evento"}
      onClose={onClose}
      position="bottom"
      className="max-w-lg border-none bg-surface px-6 pt-6 pb-4 sm:rounded-[32px] sm:p-8"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          {/* Botão de Fechar */}
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="rounded-[18px]"
          >
            Fechar
          </Button>

          {/* Botão de Editar Evento (Restrito a Gestores/Admins) */}
          <Can permission={PERMISSIONS.MANAGE_INTERVIEW}>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                onClose?.();
                onEdit?.(event);
              }}
              className="rounded-[18px]"
            >
              ⚙️ Editar Evento
            </Button>
          </Can>
        </div>
      }
      footerClassName="bg-surface"
    >
      <div className="flex flex-col gap-4 pb-2">
        {/* Cabeçalho de Badges: Categoria + Status em Tempo Real */}
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant="primary">{event.type ?? "Treinamento"}</Badge>
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>

        {/* Informações de Data e Horário */}
        <div className="rounded-2xl border border-border/80 bg-background/60 p-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-sm text-text-primary font-medium">
            <span className="text-base">📅</span>
            <span>{event.date ?? "Data a definir"}</span>
          </div>

          {(event.startTime || event.endTime) && (
            <div className="flex items-center gap-2 text-sm text-text-secondary">
              <span className="text-base">⏰</span>
              <span>
                Horário: {event.startTime ?? "--:--"} às {event.endTime ?? "--:--"}
              </span>
            </div>
          )}
        </div>

        {/* Informações de Local / Link */}
        <div className="rounded-2xl border border-border/80 bg-background/60 p-4 flex flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
            {isOnline ? "Link de Acesso" : isRecorded ? "Gravação" : "Local da Atividade"}
          </span>

          {event.room ? (
            <p className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <span>📍</span> Sala: {event.room}
            </p>
          ) : null}

          {isOnline && event.meetingLink ? (
            <div className="flex flex-col gap-2 mt-1">
              <p className="text-xs text-text-secondary">Reunião online via Teams:</p>
              <a
                href={event.meetingLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-primary-hover transition-all"
              >
                <span>💻</span> Entrar na Reunião Teams
              </a>
            </div>
          ) : null}

          {isRecorded && event.videoLink ? (
            <div className="flex flex-col gap-2 mt-1">
              <p className="text-xs text-text-secondary">Conteúdo gravado:</p>
              <a
                href={event.videoLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-secondary px-4 py-2.5 text-sm font-bold text-text-primary shadow-xs hover:bg-border transition-all"
              >
                <span>🎥</span> Assistir Gravação (Drive/YouTube)
              </a>
            </div>
          ) : null}

          {!event.room && !event.meetingLink && !event.videoLink && (
            <p className="text-sm text-text-secondary italic">Local ou link a ser divulgado pela gestão.</p>
          )}
        </div>

        {/* Ministrantes / Facilitadores */}
        {event.instructors && event.instructors.length > 0 ? (
          <div className="rounded-2xl border border-border/80 bg-background/60 p-4 flex flex-col gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
              Ministrantes / Responsáveis
            </span>
            <div className="flex flex-wrap gap-2 mt-1">
              {event.instructors.map((instructor) => (
                <span
                  key={instructor}
                  className="rounded-full bg-primary-light px-3 py-1 text-xs font-bold text-primary"
                >
                  👤 {instructor}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
