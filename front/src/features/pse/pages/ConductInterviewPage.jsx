import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { navigationItems } from "../../platform/home/mocks/home.data";

function BackArrowIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const mockCandidate = {
  id: "c-101",
  name: "João Silva",
  matricula: "20261001",
  team: "WolfByte (IA & Web)",
  email: "joao.silva@email.com",
  initials: "JS",
  interviewTime: "Quinta-feira, 18/08 • 15:00 - 15:30",
  location: "Sala 03 (Bloco A)",
};

const questionsForm = [
  {
    id: "q1",
    category: "Alinhamento",
    text: "Fale sobre sua motivação e expectativas para entrar na equipe escolhida.",
    type: "Texto Livre",
  },
  {
    id: "q2",
    category: "Disponibilidade",
    text: "Como você avalia sua disponibilidade de tempo semanal para o projeto (horas/semana)?",
    type: "Texto Livre",
  },
  {
    id: "q3",
    category: "Técnico",
    text: "Qual seu nível de conhecimento prévio nas tecnologias da equipe?",
    type: "Nota (0-10)",
  },
  {
    id: "q4",
    category: "Comportamental",
    text: "O candidato demonstrou boa comunicação e valores de trabalho em equipe?",
    type: "Sim/Não",
  },
];

export function ConductInterviewPage() {
  const navigate = useNavigate();
  const { id } = useParams();

  const [answers, setAnswers] = useState({
    q1: "Demonstrou muito interesse em aprender desenvolvimento Web e IA. Quer evoluir na prática.",
    q2: "Informou ter cerca de 15 horas semanais disponíveis sem conflito de horário com aulas.",
    q3: "7",
    q4: "Sim",
  });

  const [isFinished, setIsFinished] = useState(false);

  const handleAnswerChange = (qId, value) => {
    setAnswers((prev) => ({ ...prev, [qId]: value }));
  };

  const handleFinishInterview = (e) => {
    e.preventDefault();
    setIsFinished(true);
  };

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6 md:px-8">
        
        {/* Cabeçalho */}
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para a Lista de Entrevistas"
            variant="secondary"
            onClick={() => navigate("/admin/entrevistas")}
            className="h-10 w-10 shrink-0"
          >
            <BackArrowIcon />
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title="Condução da Entrevista ao Vivo" initials="RF" />
          </div>
        </div>

        {/* Card do Candidato Entrevistado */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/30 bg-primary-light/20 py-4">
          <div className="flex items-center gap-4">
            <Avatar initials={mockCandidate.initials} size="lg" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-text-primary">{mockCandidate.name}</h2>
                <Badge variant="primary">{mockCandidate.team}</Badge>
              </div>
              <p className="text-xs text-text-secondary mt-0.5">
                Matrícula: {mockCandidate.matricula} • {mockCandidate.email}
              </p>
              <p className="text-xs font-semibold text-primary mt-1">
                📍 {mockCandidate.interviewTime} • {mockCandidate.location}
              </p>
            </div>
          </div>

          <Badge variant={isFinished ? "success" : "warning"}>
            {isFinished ? "Entrevista Finalizada ✅" : "Entrevista em Andamento 🎙️"}
          </Badge>
        </Card>

        {!isFinished ? (
          <form onSubmit={handleFinishInterview} className="flex flex-col gap-5 mt-2">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <div>
                <h3 className="text-lg font-bold text-text-primary">Formulário de Entrevista Individual</h3>
                <p className="text-xs text-text-secondary">Preencha as respostas e impressões de cada pergunta formulada pela gestão.</p>
              </div>
              <Badge variant="info">4 Perguntas Oficiais</Badge>
            </div>

            {/* Perguntas Dinâmicas */}
            <div className="space-y-4">
              {questionsForm.map((q, index) => (
                <Card key={q.id} className="flex flex-col gap-3 p-5 border-border/70">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-primary">
                      Pergunta {index + 1} • {q.category}
                    </span>
                    <Badge variant="secondary">{q.type}</Badge>
                  </div>

                  <p className="text-base font-bold text-text-primary">{q.text}</p>

                  {/* Campo de Resposta baseado no Tipo */}
                  {q.type === "Texto Livre" && (
                    <div>
                      <label className="block text-xs font-semibold text-text-secondary mb-1">
                        Resposta / Anotações do Avaliador:
                      </label>
                      <textarea
                        rows={3}
                        value={answers[q.id] || ""}
                        onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                        placeholder="Digite o resumo da resposta do candidato..."
                        className="w-full rounded-xl border border-border bg-background p-3 text-xs text-text-primary focus:outline-none"
                        required
                      />
                    </div>
                  )}

                  {q.type === "Nota (0-10)" && (
                    <div className="flex items-center gap-4 bg-background/60 p-3 rounded-xl border border-border/60">
                      <label className="text-xs font-bold text-text-primary">
                        Nota de Avaliação (0 a 10):
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="10"
                        value={answers[q.id] || 8}
                        onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                        className="w-20 rounded-lg border border-border bg-white p-2 text-center font-bold text-primary focus:outline-none"
                        required
                      />
                    </div>
                  )}

                  {q.type === "Sim/Não" && (
                    <div className="flex items-center gap-4 bg-background/60 p-3 rounded-xl border border-border/60">
                      <span className="text-xs font-bold text-text-primary">Parecer Binário:</span>
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary cursor-pointer">
                          <input
                            type="radio"
                            name={`radio-${q.id}`}
                            value="Sim"
                            checked={answers[q.id] === "Sim"}
                            onChange={() => handleAnswerChange(q.id, "Sim")}
                            className="text-primary focus:ring-primary"
                          />
                          Sim ✅
                        </label>
                        <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary cursor-pointer">
                          <input
                            type="radio"
                            name={`radio-${q.id}`}
                            value="Não"
                            checked={answers[q.id] === "Não"}
                            onChange={() => handleAnswerChange(q.id, "Não")}
                            className="text-primary focus:ring-primary"
                          />
                          Não ❌
                        </label>
                      </div>
                    </div>
                  )}

                </Card>
              ))}
            </div>

            {/* Rodapé com Ação de Finalizar */}
            <Card className="flex items-center justify-between py-4 border-success/30 bg-success-light/10">
              <div>
                <p className="text-sm font-bold text-text-primary">Pronto para concluir esta entrevista?</p>
                <p className="text-xs text-text-secondary">As respostas serão gravadas e o status do candidato será atualizado para finalizado.</p>
              </div>
              <Button type="submit" variant="success" className="shadow-sm">
                🏁 Encerrar e Salvar Entrevista
              </Button>
            </Card>

          </form>
        ) : (
          <Card className="flex flex-col items-center justify-center py-12 text-center border-success bg-success-light/20 animate-fade-in">
            <span className="text-5xl mb-3">🎉</span>
            <h2 className="text-2xl font-bold text-text-primary">Entrevista Finalizada com Sucesso!</h2>
            <p className="text-sm text-text-secondary mt-1 max-w-md">
              Todas as respostas e pareceres de <strong>{mockCandidate.name}</strong> foram registrados na plataforma do PSE 2026. A vaga foi liberada para a próxima avaliação.
            </p>
            <Button variant="primary" className="mt-6" onClick={() => navigate("/admin/entrevistas")}>
              Voltar para a Agenda de Entrevistas
            </Button>
          </Card>
        )}

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
