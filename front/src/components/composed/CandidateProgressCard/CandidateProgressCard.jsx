import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Badge } from "../../ui/Badge/Badge";
import { Button } from "../../ui/Button/Button";
import { Card } from "../../ui/Card/Card";
import { Typography } from "../../ui/Typography/Typography";
import { useAuth } from "../../../app/auth/AuthContext";
import { PERMISSIONS } from "../../../app/auth/permissions";

const statusStyles = {
  completed: {
    line: "bg-success",
    marker:
      "border-success bg-success text-white shadow-[0_10px_24px_rgba(22,163,74,0.22)]",
    surface: "bg-success-light/70",
    text: "text-text-primary",
  },
  current: {
    line: "bg-primary/25",
    marker:
      "border-primary bg-primary text-white shadow-[0_0_0_6px_rgba(0,98,155,0.10),0_12px_30px_rgba(0,98,155,0.22)]",
    surface: "bg-primary-light/50",
    text: "text-text-primary",
  },
  upcoming: {
    line: "bg-border",
    marker: "border-border bg-surface text-text-muted shadow-none",
    surface: "bg-background/80",
    text: "text-text-secondary",
  },
};

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      aria-hidden="true"
    >
      <path
        d="m4.5 10 3.2 3.2L15.5 5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M4 10h12" strokeLinecap="round" />
      <path
        d="m10.5 4.5 5.5 5.5-5.5 5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <rect x="3.5" y="4.5" width="13" height="12" rx="2" />
      <path d="M6.5 2.8v3.4M13.5 2.8v3.4M3.5 8h13" strokeLinecap="round" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="6.5" />
      <path
        d="M10 6.8v3.6l2.4 1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LocationIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M10 17s4.5-4.1 4.5-8a4.5 4.5 0 1 0-9 0c0 3.9 4.5 8 4.5 8Z" />
      <circle cx="10" cy="9" r="1.6" />
    </svg>
  );
}

function TimelineStep({ step, isLast }) {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const styles = statusStyles[step.status] ?? statusStyles.upcoming;
  const isCurrent = step.status === "current";
  const isCompleted = step.status === "completed";
  const isClickable = Boolean(step.route);

  // Micro-badge de resultado por etapa
  // result pode ser: 'aprovado' | 'em_avaliacao' | 'aguardando' | null
  const resultConfig = {
    aprovado: { label: "Aprovado ✅", className: "bg-success text-white" },
    reprovado: { label: "Não aprovado ❌", className: "bg-error-light text-error" },
    em_avaliacao: { label: "Em avaliação ⏳", className: "bg-warning-light text-warning-dark" },
    aguardando: { label: "Aguardando 🕑", className: "bg-surface-muted text-text-secondary" },
  };
  const resultBadge = step.result ? resultConfig[step.result] : null;

  const handleClick = () => {
    if (!step.route) return;
    if (step.id === "inscricao" && hasPermission(PERMISSIONS.VIEW_APPLICANTS)) {
      navigate("/pse/inscritos");
    } else if (step.id === "dinamica" && hasPermission(PERMISSIONS.EVALUATE_CANDIDATE)) {
      navigate("/admin/dinamicas");
    } else if (step.id === "entrevista" && hasPermission(PERMISSIONS.EVALUATE_INTERVIEW)) {
      navigate("/admin/entrevistas");
    } else if (step.id === "case" && hasPermission(PERMISSIONS.EVALUATE_CANDIDATE)) {
      navigate("/admin/case");
    } else {
      navigate(step.route);
    }
  };

  return (
    <div className="flex gap-4">
      <div className="flex flex-col items-center">
        <div
          className={`
            relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2
            ${styles.marker}
          `}
        >
          {isCompleted ? (
            <CheckIcon />
          ) : (
            <span className="h-2.5 w-2.5 rounded-full bg-current" />
          )}
          {isCurrent ? (
            <span className="absolute inset-0 animate-pulse rounded-full bg-primary/12" />
          ) : null}
        </div>

        {!isLast ? (
          <div className={`mt-2 h-full min-h-10 w-0.5 ${styles.line}`} />
        ) : null}
      </div>

      <div
        onClick={handleClick}
        className={`
          min-w-0 flex-1 rounded-[20px] border px-4 py-4 transition-all duration-200
          ${isClickable ? "cursor-pointer hover:-translate-y-[1px] hover:border-primary/40 hover:shadow-md" : ""}
          ${isCurrent ? "border-primary/20 bg-primary-light/35 shadow-sm" : "border-border"}
          ${styles.surface}
        `}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Typography variant="h3" className={`text-[18px] ${styles.text}`}>
              {step.title}
            </Typography>
            {step.description ? (
              <Typography
                variant="body"
                className="mt-1 text-sm text-text-secondary"
              >
                {step.description}
              </Typography>
            ) : null}
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            {isCurrent ? <Badge variant="primary">Em andamento</Badge> : null}
            {/* Micro-badge de resultado por etapa (só aparece se houver resultado) */}
            {resultBadge ? (
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${resultBadge.className}`}>
                {resultBadge.label}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CandidateProgressCard({
  title = "Seu Processo Seletivo",
  steps: initialSteps = [],
  nextActivity,
  actionLabel = "Abrir etapa",
  onOpenStep,
  className = "",
}) {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();

  // Utiliza as etapas exatas que vieram da HomePage, confiando no status enviado
  const steps = initialSteps;

  const completedSteps = steps.filter(
    (step) => step.status === "completed",
  ).length;

  const currentStep =
    steps.find((step) => step.status === "current") ??
    steps.find((step) => step.status === "upcoming") ??
    null;

  // Cálculo da porcentagem baseado puramente no status das etapas fornecidas
  const currentIdx = steps.findIndex((step) => step.status === "current");
  
  let progressValue = 0;
  if (steps.length > 0) {
    if (currentIdx >= 0) {
      // Etapa em andamento -> progresso inclui ela
      progressValue = Math.round(((currentIdx + 1) / steps.length) * 100);
    } else if (completedSteps === steps.length) {
      // Tudo concluído
      progressValue = 100;
    } else if (completedSteps > 0) {
      // Parado no meio do caminho sem nada em andamento
      progressValue = Math.round((completedSteps / steps.length) * 100);
    } else {
      progressValue = 0;
    }
  }

  const handleOpenStep = () => {
    if (!currentStep?.route) {
      return;
    }

    if (onOpenStep) {
      onOpenStep(currentStep);
      return;
    }

    navigate(currentStep.route);
  };

  return (
    <Card
      className={`
        overflow-hidden rounded-[28px] border-white/70 bg-linear-to-b from-white to-slate-50/90 p-0 shadow-[0_18px_55px_rgba(15,23,42,0.08)]
        ${className}
      `}
    >
      <div className="border-b border-border/70 px-5 py-5 sm:px-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <Typography variant="h2" className="text-[28px] text-text-primary">
              {title}
            </Typography>
            <Typography
              variant="body"
              className="mt-2 text-sm text-text-secondary"
            >
              {completedSteps} de {steps.length} etapas concluídas
            </Typography>
          </div>

          <div className="rounded-full bg-primary-light px-5 py-2 text-right">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              Progresso
            </p>
            <p className="mt-1 font-headline text-lg font-bold text-primary">
              {Math.round(progressValue)}%
            </p>
          </div>
        </div>

        <div className="mt-5 h-2 overflow-hidden rounded-full bg-border-light">
          <div
            className="h-full rounded-full bg-linear-to-r from-primary to-info transition-all duration-300"
            style={{ width: `${progressValue}%` }}
          />
        </div>
      </div>

      <div className="px-5 py-6 sm:px-6">
        <div className="space-y-1">
          {steps.map((step, index) => (
            <TimelineStep
              key={step.id}
              step={step}
              isLast={index === steps.length - 1}
            />
          ))}
        </div>
      </div>

      {nextActivity ? (
        <div className="border-t border-border/70 bg-surface-muted/80 px-5 py-5 sm:px-6">
          <div className="rounded-[24px] border border-white/70 bg-white/90 p-4 shadow-[0_10px_30px_rgba(15,23,42,0.05)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                  Proxima atividade
                </p>
                <Typography variant="h3" className="mt-2 text-[20px]">
                  {nextActivity.title}
                </Typography>
              </div>

              {currentStep ? (
                <Badge variant="info">{currentStep.title}</Badge>
              ) : null}
            </div>

            <div className="mt-4 grid gap-3 text-sm text-text-secondary">
              {nextActivity.date ? (
                <div className="flex items-center gap-2">
                  <CalendarIcon />
                  <span>{nextActivity.date}</span>
                </div>
              ) : null}

              {nextActivity.time ? (
                <div className="flex items-center gap-2">
                  <ClockIcon />
                  <span>{nextActivity.time}</span>
                </div>
              ) : null}

              {nextActivity.location ? (
                <div className="flex items-center gap-2">
                  <LocationIcon />
                  <span>{nextActivity.location}</span>
                </div>
              ) : null}
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <Button
                fullWidth
                className="rounded-full shadow-[0_12px_30px_rgba(0,98,155,0.18)]"
                onClick={handleOpenStep}
                disabled={!currentStep?.route}
              >
                {actionLabel}
                <ArrowIcon />
              </Button>

              {/* Botão de Feedback e Resultado Oficial da Etapa */}
              <Button
                fullWidth
                variant="secondary"
                className="rounded-full text-xs font-bold"
                onClick={() => navigate("/pse/status")}
              >
                Ver Feedback e Resultado da Etapa
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
