import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { doc, getDoc, collection, getDocs } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { getTemplates, createInterviewEvaluation } from "../../../app/services/interviewService";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { navigationItems } from "../../../app/config/navigation";
import { useAuth } from "../../../app/auth/AuthContext";

function BackArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ConductInterviewPage() {
  const navigate = useNavigate();
  const { id } = useParams(); // id do interview_slot
  const { user } = useAuth();

  const [candidate, setCandidate] = useState(null);
  const [slot, setSlot] = useState(null);
  const [questionsForm, setQuestionsForm] = useState([]);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [isFinished, setIsFinished] = useState(false);
  const [saving, setSaving] = useState(false);

  // Carregar slot de entrevista, candidato e perguntas reais
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Buscar o slot de entrevista
        const slotSnap = await getDoc(doc(db, 'interview_slots', id));
        if (slotSnap.exists()) {
          const slotData = { id: slotSnap.id, ...slotSnap.data() };
          setSlot(slotData);

          // Buscar dados do candidato associado ao slot
          if (slotData.candidateId) {
            const userSnap = await getDoc(doc(db, 'users', slotData.candidateId));
            if (userSnap.exists()) {
              const perfil = userSnap.data();
              const nome = perfil.nome ?? 'Candidato';
              setCandidate({
                id: slotData.candidateId,
                name: nome,
                matricula: perfil.matricula ?? '---',
                team: slotData.equipe ?? '---',
                email: perfil.email ?? '---',
                initials: nome.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase(),
              });
            }
          }
        }

        // Buscar perguntas reais (templates de entrevista)
        const templates = await getTemplates();
        setQuestionsForm(templates.length > 0 ? templates : [
          { id: 'default-1', category: 'Geral', text: 'Parecer geral do avaliador sobre o candidato.', type: 'Texto Livre' },
        ]);
      } catch (err) {
        // console.error('[ConductInterview] Erro ao carregar dados:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id]);

  const handleAnswerChange = (qId, value) => {
    setAnswers((prev) => ({ ...prev, [qId]: value }));
  };

  const handleFinishInterview = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      // Salvar avaliação no Firestore
      await createInterviewEvaluation({
        slotId: id,
        candidateId: candidate?.id ?? '',
        evaluatorId: user?.id ?? '',
        respostas: answers,
        parecerGeral: answers['parecer'] ?? '',
      });
      setIsFinished(true);
    } catch (err) {
      // console.error('[ConductInterview] Erro ao salvar avaliação:', err);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-text-secondary animate-pulse">Carregando entrevista...</p>
      </main>
    );
  }

  const displayName = candidate?.name ?? 'Candidato';
  const displayInitials = candidate?.initials ?? '??';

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
            <Avatar initials={displayInitials} size="lg" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-text-primary">{displayName}</h2>
                <Badge variant="primary">{candidate?.team ?? '---'}</Badge>
              </div>
              <p className="text-xs text-text-secondary mt-0.5">
                Matrícula: {candidate?.matricula ?? '---'} • {candidate?.email ?? '---'}
              </p>
              <p className="text-xs font-semibold text-primary mt-1">
                📍 {slot?.data ?? 'Data TBD'} • {slot?.horaInicio ?? '??:??'} - {slot?.horaFim ?? '??:??'} • {slot?.local ?? 'Local TBD'}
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
              <Badge variant="info">{questionsForm.length} Perguntas</Badge>
            </div>

            {/* Perguntas Dinâmicas */}
            <div className="space-y-4">
              {questionsForm.map((q, index) => (
                <Card key={q.id} className="flex flex-col gap-3 p-5 border-border/70">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-primary">
                      Pergunta {index + 1} • {q.category ?? q.categoria ?? 'Geral'}
                    </span>
                    <Badge variant="secondary">{q.type ?? q.tipoResposta ?? 'Texto Livre'}</Badge>
                  </div>

                  <p className="text-base font-bold text-text-primary">{q.text ?? q.texto}</p>

                  {/* Campo de Resposta — sempre Texto Livre para simplicidade com templates reais */}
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
                </Card>
              ))}
            </div>

            {/* Parecer Geral */}
            <Card className="flex flex-col gap-3 p-5 border-primary/30 bg-primary-light/10">
              <label className="text-sm font-bold text-text-primary">Parecer Geral do Avaliador</label>
              <textarea
                rows={3}
                value={answers['parecer'] || ""}
                onChange={(e) => handleAnswerChange('parecer', e.target.value)}
                placeholder="Escreva suas impressões gerais sobre o candidato..."
                className="w-full rounded-xl border border-border bg-background p-3 text-xs text-text-primary focus:outline-none"
              />
            </Card>

            {/* Rodapé com Ação de Finalizar */}
            <Card className="flex items-center justify-between py-4 border-success/30 bg-success-light/10">
              <div>
                <p className="text-sm font-bold text-text-primary">Pronto para concluir esta entrevista?</p>
                <p className="text-xs text-text-secondary">As respostas serão gravadas e o status do candidato será atualizado para finalizado.</p>
              </div>
              <Button type="submit" variant="success" className="shadow-sm" disabled={saving}>
                {saving ? '⏳ Salvando...' : '🏁 Encerrar e Salvar Entrevista'}
              </Button>
            </Card>

          </form>
        ) : (
          <Card className="flex flex-col items-center justify-center py-12 text-center border-success bg-success-light/20 animate-fade-in">
            <span className="text-5xl mb-3">🎉</span>
            <h2 className="text-2xl font-bold text-text-primary">Entrevista Finalizada com Sucesso!</h2>
            <p className="text-sm text-text-secondary mt-1 max-w-md">
              Todas as respostas e pareceres de <strong>{displayName}</strong> foram registrados na plataforma do PSE. A vaga foi liberada para a próxima avaliação.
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
