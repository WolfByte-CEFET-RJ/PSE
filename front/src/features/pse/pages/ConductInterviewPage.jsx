import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { doc, getDoc, collection, query, where, getDocs, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { getTemplates, createInterviewEvaluation, updateInterviewSlot, getSlotPrivateAccess, isOnlineInterviewSlot, getSlotAssignedEvaluatorIds } from "../../../app/services/interviewService";
import { formatEquipeDisplayName, normalizeTeamRoot } from "../../../app/services/cargosService";
import { ROLES } from "../../../app/auth/roles";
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
  const [generalFeedback, setGeneralFeedback] = useState("");
  const [loading, setLoading] = useState(true);
  const [isFinished, setIsFinished] = useState(false);
  const [saving, setSaving] = useState(false);

  // Carregar slot de entrevista, candidato e perguntas reais
  useEffect(() => {
    const fetchData = async () => {
      try {
        // 1. Buscar o slot de entrevista
        const slotSnap = await getDoc(doc(db, "interview_slots", id));
        let slotData = null;

        if (slotSnap.exists()) {
          slotData = { id: slotSnap.id, ...slotSnap.data() };
          // DIDÁTICO: O link real da videochamada fica em /private/access (só a Banca e o candidato agendado leem)
          if (slotData.hasPrivateLink || isOnlineInterviewSlot(slotData.local || slotData.location, slotData.mode)) {
            const meetingLink = await getSlotPrivateAccess(id);
            if (meetingLink) slotData.meetingLink = meetingLink;
          }
          setSlot(slotData);

          // 2. Verificar se esta entrevista já foi concluída/avaliada anteriormente
          let alreadyEvaluated = slotData?.status === "concluida";
          if (!alreadyEvaluated && user?.id) {
            try {
              const isStaffOrLeader =
                user?.role === "admin" || user?.role === "gestor" || user?.role === "lider";
              const evalsQ = isStaffOrLeader
                ? query(collection(db, "interview_evaluations"), where("slotId", "==", id))
                : query(
                    collection(db, "interview_evaluations"),
                    where("slotId", "==", id),
                    where("evaluatorId", "==", user.id)
                  );
              const evalsSnap = await getDocs(evalsQ);
              if (!evalsSnap.empty) {
                alreadyEvaluated = true;
              }
            } catch (e) {
              // ignore
            }
          }
          if (alreadyEvaluated) {
            setIsFinished(true);
          }

          // 3. Buscar dados do candidato associado ao slot
          if (slotData.candidateId) {
            let perfil = {};
            try {
              const userSnap = await getDoc(doc(db, "users", slotData.candidateId));
              if (userSnap.exists()) perfil = userSnap.data();
            } catch (e) {
              // ignore
            }

            let appData = {};
            try {
              const appQ = query(
                collection(db, "applications"),
                where("userId", "==", slotData.candidateId)
              );
              const appSnap = await getDocs(appQ);
              if (!appSnap.empty) appData = appSnap.docs[0].data();
            } catch (e) {
              // ignore
            }

            const nome = perfil.nome ?? slotData.candidateName ?? "Candidato";
            setCandidate({
              id: slotData.candidateId,
              name: nome,
              matricula: perfil.matricula ?? slotData.candidateMatricula ?? "---",
              team: slotData.team ?? slotData.equipe ?? appData.equipeDesejada ?? "---",
              email: perfil.email ?? slotData.candidateEmail ?? appData.email ?? "---",
              initials: nome.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase(),
            });
          } else if (slotData.candidateName) {
            setCandidate({
              id: slotData.id,
              name: slotData.candidateName,
              matricula: slotData.candidateMatricula ?? "---",
              team: slotData.team ?? slotData.equipe ?? "---",
              email: slotData.candidateEmail ?? "---",
              initials: slotData.candidateName.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase(),
            });
          }
        }

        // 4. Buscar perguntas reais (templates do banco de perguntas)
        const templates = await getTemplates(slotData?.edition);
        setQuestionsForm(
          templates.length > 0
            ? templates
            : [
                {
                  id: "default-1",
                  category: "Alinhamento",
                  text: "Fale sobre sua motivação e expectativas para entrar na equipe escolhida.",
                  responseType: "Escala 1 a 5 + Comentário",
                },
                {
                  id: "default-2",
                  category: "Disponibilidade",
                  text: "Como você avalia sua disponibilidade de tempo semanal para o projeto (horas/semana)?",
                  responseType: "Texto Livre",
                },
                {
                  id: "default-3",
                  category: "Comportamental",
                  text: "Você possui disponibilidade para participar dos encontros e eventos presenciais do Ramo?",
                  responseType: "Sim / Não",
                },
              ]
        );
      } catch (err) {
        console.error("[ConductInterview] Erro ao carregar dados:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id]);

  const handleRatingChange = (qId, rating) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: {
        ...(typeof prev[qId] === "object" ? prev[qId] : {}),
        rating,
      },
    }));
  };

  const handleChoiceChange = (qId, choice) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: {
        ...(typeof prev[qId] === "object" ? prev[qId] : {}),
        choice,
      },
    }));
  };

  const handleCommentChange = (qId, text) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: {
        ...(typeof prev[qId] === "object" ? prev[qId] : {}),
        text,
      },
    }));
  };

  const handleFinishInterview = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const displayName = candidate?.name ?? slot?.candidateName ?? "Candidato";

      // Formatar lista de perguntas e respostas para o histórico
      let totalRating = 0;
      let ratingCount = 0;

      const questionAnswers = questionsForm.map((q) => {
        const resp = answers[q.id];
        let answerText = "";
        let rating = null;
        let choice = null;

        if (typeof resp === "object" && resp !== null) {
          answerText = resp.text || "";
          rating = resp.rating ?? null;
          choice = resp.choice ?? null;
          if (rating !== null) {
            totalRating += Number(rating);
            ratingCount++;
          }
        } else if (typeof resp === "string") {
          answerText = resp;
        }

        return {
          questionId: q.id,
          question: q.text ?? q.texto ?? "",
          category: q.category ?? q.categoria ?? "Geral",
          responseType: q.responseType ?? q.tipoResposta ?? "Texto Livre",
          answer: answerText,
          rating,
          choice,
        };
      });

      const averageScore = ratingCount > 0 ? Number((totalRating / ratingCount).toFixed(1)) : null;

      // 1. Salvar avaliação completa na coleção interview_evaluations
      await createInterviewEvaluation({
        slotId: id,
        candidateId: candidate?.id ?? slot?.candidateId ?? "",
        candidateName: displayName,
        evaluatorId: user?.id ?? "",
        evaluator: user?.name ?? user?.nome ?? "Avaliador",
        date: new Date().toLocaleDateString("pt-BR"),
        respostas: answers,
        questionAnswers,
        parecer: generalFeedback,
        parecerGeral: generalFeedback,
        notaFinal: averageScore,
        criadoEm: serverTimestamp(),
      });

      // 2. Atualizar o slot de entrevista para 'concluida'
      await updateInterviewSlot(id, {
        status: "concluida",
        avaliadoEm: serverTimestamp(),
        evaluatorId: user?.id ?? "",
        evaluator: user?.name ?? user?.nome ?? "Avaliador",
      });

      setIsFinished(true);
    } catch (err) {
      console.error("[ConductInterview] Erro ao salvar avaliação:", err);
      alert("Erro ao salvar avaliação. Por favor tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-text-secondary animate-pulse">Carregando formulário de entrevista...</p>
      </main>
    );
  }

  const displayName = candidate?.name ?? slot?.candidateName ?? "Candidato";
  const displayInitials = candidate?.initials ?? "??";
  const slotDate = slot?.data ?? slot?.date ?? "Data a definir";
  const slotTime = slot?.time ?? (slot?.horaInicio ? `${slot?.horaInicio} - ${slot?.horaFim}` : "Horário a definir");
  const slotLocation = slot?.meetingLink ?? slot?.local ?? slot?.location ?? "Local a definir";
  const isSlotLocationUrl = /^https?:\/\//i.test(String(slotLocation).trim());

  // DIDÁTICO: Guarda de equipe com suporte a Fallback entre equipes:
  // Pode conduzir quem é Admin, quem pertence à equipe do slot OU quem está
  // explicitamente vinculado ao slot (interviewerId, interviewer2Id, interviewerIds ou backupEvaluatorIds).
  const rawSlotTeam = slot?.equipe || slot?.team || "";
  const slotTeamRoot =
    rawSlotTeam && String(rawSlotTeam).toLowerCase() !== "geral"
      ? normalizeTeamRoot(rawSlotTeam)
      : "";
  const myTeamRoots = Array.from(
    new Set(
      [
        ...(Array.isArray(user?.teams) ? user.teams.map((t) => normalizeTeamRoot(t)) : []),
        ...(Array.isArray(user?.cargosAtivos) ? user.cargosAtivos.map((c) => normalizeTeamRoot(c?.equipe)) : []),
      ].filter(Boolean)
    )
  );
  const myUserId = user?.id || user?.uid;
  const isAssignedToSlot = Boolean(
    myUserId &&
      slot &&
      (getSlotAssignedEvaluatorIds(slot).includes(myUserId) ||
        (Array.isArray(slot.backupEvaluatorIds) && slot.backupEvaluatorIds.includes(myUserId)) ||
        slot.evaluatorId === myUserId)
  );
  const isTeamRestricted =
    Boolean(slotTeamRoot) &&
    user?.role !== ROLES.ADMIN &&
    !myTeamRoots.includes(slotTeamRoot) &&
    !isAssignedToSlot;

  if (isTeamRestricted) {
    const slotTeamLabel = formatEquipeDisplayName(slotTeamRoot);
    return (
      <main className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md text-center p-8 flex flex-col items-center gap-4 border-warning/40 bg-warning-light/20">
          <span className="text-4xl">🔒</span>
          <h2 className="text-xl font-bold text-text-primary">Entrevista Exclusiva da {slotTeamLabel}</h2>
          <p className="text-xs text-text-secondary leading-relaxed">
            Apenas avaliadores pertencentes à equipe <strong>{slotTeamLabel}</strong> (ou Admin) podem conduzir e avaliar esta entrevista.
          </p>
          <Button variant="primary" onClick={() => navigate("/admin/entrevistas")}>
            Voltar para Entrevistas
          </Button>
        </Card>
      </main>
    );
  }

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
                <Badge variant="primary">{candidate?.team || slot?.team || "PSE"}</Badge>
              </div>
              <p className="text-xs text-text-secondary mt-0.5">
                Matrícula: {candidate?.matricula ?? "---"} • {candidate?.email ?? "---"}
              </p>
              <p className="text-xs font-semibold text-primary mt-1">
                📍 {slotDate} • {slotTime} • {isSlotLocationUrl ? (
                  <a href={slotLocation} target="_blank" rel="noopener noreferrer" className="underline break-all">
                    Abrir videochamada ↗
                  </a>
                ) : slotLocation}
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
                <p className="text-xs text-text-secondary">
                  Preencha as respostas e impressões de cada pergunta formulada pela banca de gestão.
                </p>
              </div>
              <Badge variant="info">{questionsForm.length} Perguntas</Badge>
            </div>

            {/* Perguntas Dinâmicas da Banca */}
            <div className="space-y-4">
              {questionsForm.map((q, index) => {
                const responseType = q.responseType ?? q.tipoResposta ?? "Texto Livre";
                const currentAnswer = answers[q.id] || {};
                const rating = typeof currentAnswer === "object" ? currentAnswer.rating : null;
                const choice = typeof currentAnswer === "object" ? currentAnswer.choice : null;
                const textVal = typeof currentAnswer === "object" ? (currentAnswer.text || "") : currentAnswer;

                return (
                  <Card key={q.id} className="flex flex-col gap-3.5 p-5 border-border/80 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary">
                        Pergunta {index + 1} • {q.category ?? q.categoria ?? "Geral"}
                      </span>
                      <Badge variant="secondary">{responseType}</Badge>
                    </div>

                    <p className="text-base font-bold text-text-primary leading-snug">
                      {q.text ?? q.texto}
                    </p>

                    {/* Caso 1: Escala 1 a 5 + Comentário */}
                    {responseType === "Escala 1 a 5 + Comentário" && (
                      <div className="space-y-3 pt-1">
                        <div>
                          <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                            Nota de Avaliação (1 = Fraco, 5 = Excelente):
                          </label>
                          <div className="flex items-center gap-2">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => handleRatingChange(q.id, star)}
                                className={`
                                  h-10 w-10 rounded-xl font-bold text-sm transition-all duration-200 border
                                  ${rating === star
                                    ? "bg-primary text-white border-primary shadow-sm scale-105"
                                    : "bg-surface-muted text-text-secondary border-border/80 hover:border-primary/50 hover:text-text-primary"}
                                `}
                              >
                                {star}
                              </button>
                            ))}
                            {rating && (
                              <span className="text-xs font-bold text-primary ml-2">
                                Nota selecionada: {rating} / 5
                              </span>
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-text-secondary mb-1">
                            Comentário / Justificativa da Resposta:
                          </label>
                          <textarea
                            rows={3}
                            value={textVal}
                            onChange={(e) => handleCommentChange(q.id, e.target.value)}
                            placeholder="Anote detalhes da resposta do candidato e a justificativa para a nota..."
                            className="w-full rounded-xl border border-border bg-background p-3 text-xs text-text-primary focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {/* Caso 2: Sim / Não */}
                    {responseType === "Sim / Não" && (
                      <div className="space-y-3 pt-1">
                        <div>
                          <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                            Resposta Objetiva:
                          </label>
                          <div className="flex items-center gap-3">
                            {["Sim", "Não"].map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => handleChoiceChange(q.id, opt)}
                                className={`
                                  rounded-xl px-5 py-2 font-bold text-xs transition-all duration-200 border
                                  ${choice === opt
                                    ? opt === "Sim"
                                      ? "bg-success text-white border-success shadow-sm"
                                      : "bg-danger text-white border-danger shadow-sm"
                                    : "bg-surface-muted text-text-secondary border-border/80 hover:border-primary/50"}
                                `}
                              >
                                {opt === "Sim" ? "✅ Sim" : "❌ Não"}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-text-secondary mb-1">
                            Observações Adicionais:
                          </label>
                          <textarea
                            rows={2}
                            value={textVal}
                            onChange={(e) => handleCommentChange(q.id, e.target.value)}
                            placeholder="Anotações adicionais do entrevistador..."
                            className="w-full rounded-xl border border-border bg-background p-3 text-xs text-text-primary focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {/* Caso 3: Texto Livre */}
                    {responseType === "Texto Livre" && (
                      <div>
                        <label className="block text-xs font-semibold text-text-secondary mb-1">
                          Resposta / Anotações do Avaliador:
                        </label>
                        <textarea
                          rows={3}
                          value={textVal}
                          onChange={(e) => handleCommentChange(q.id, e.target.value)}
                          placeholder="Digite o resumo da resposta do candidato e impressões do avaliador..."
                          className="w-full rounded-xl border border-border bg-background p-3 text-xs text-text-primary focus:outline-none"
                          required
                        />
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>

            {/* Parecer Geral do Avaliador */}
            <Card className="flex flex-col gap-3 p-5 border-primary/30 bg-primary-light/10">
              <label className="text-sm font-bold text-text-primary">
                📝 Parecer Geral do Avaliador
              </label>
              <textarea
                rows={3}
                value={generalFeedback}
                onChange={(e) => setGeneralFeedback(e.target.value)}
                placeholder="Escreva suas impressões gerais, recomendação de aprovação para o Case e perfil comportamental do candidato..."
                className="w-full rounded-xl border border-border bg-white p-3 text-xs text-text-primary focus:outline-none"
              />
            </Card>

            {/* Rodapé com Ação de Finalizar */}
            <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 py-4 border-success/30 bg-success-light/10">
              <div>
                <p className="text-sm font-bold text-text-primary">Pronto para concluir esta entrevista?</p>
                <p className="text-xs text-text-secondary">
                  As respostas serão gravadas no Firestore e ficarão visíveis para a banca na tela de Aprovação de Trainees.
                </p>
              </div>
              <Button type="submit" variant="success" className="shadow-sm shrink-0" disabled={saving}>
                {saving ? "⏳ Salvando no Firestore..." : "🏁 Encerrar e Salvar Entrevista"}
              </Button>
            </Card>

          </form>
        ) : (
          <Card className="flex flex-col items-center justify-center py-12 text-center border-success bg-success-light/20 animate-fade-in">
            <span className="text-5xl mb-3">✅</span>
            <h2 className="text-2xl font-bold text-text-primary">Entrevista Concluída!</h2>
            <p className="text-sm text-text-secondary mt-1 max-w-md">
              Todas as respostas e pareceres de <strong>{displayName}</strong> foram registrados no Firestore. A vaga foi atualizada como concluída e a banca já pode consultar os pareceres na tela de aprovação.
            </p>
            <div className="flex items-center gap-3 mt-6 flex-wrap justify-center">
              <Button variant="primary" onClick={() => navigate("/admin/entrevistas")}>
                Voltar para Agenda de Entrevistas
              </Button>
              <Button
                variant="secondary"
                onClick={() => navigate("/admin/entrevistas", { state: { tab: "aprovacao" } })}
              >
                Ir para Aprovação de Trainees ➔
              </Button>
            </div>
          </Card>
        )}

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
