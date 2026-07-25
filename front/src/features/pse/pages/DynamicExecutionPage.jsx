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
import { EvaluateCandidateModal } from "../components/EvaluateCandidateModal";
import { useAuth } from "../../../app/auth/AuthContext";
import { PERMISSIONS } from "../../../app/auth/permissions";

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

const initialCandidates = [
  { id: "c1", name: "João Silva", email: "joao@email.com", team: "WolfByte", matricula: "1001", initials: "JS", isPresent: true },
  { id: "c2", name: "Maria Santos", email: "maria@email.com", team: "WolfBotz", matricula: "1002", initials: "MS", isPresent: true },
  { id: "c3", name: "Carlos Eduardo", email: "carlos@email.com", team: "RocketWolf", matricula: "1003", initials: "CE", isPresent: false },
  { id: "c4", name: "Ana Clara Oliveira", email: "ana@email.com", team: "WolfByte", matricula: "1004", initials: "AO", isPresent: true },
  { id: "c5", name: "Pedro Henrique", email: "pedro@email.com", team: "FótonWolf", matricula: "1005", initials: "PH", isPresent: true },
  { id: "c6", name: "Lucas Ferreira", email: "lucas@email.com", team: "Gestão", matricula: "1006", initials: "LF", isPresent: true },
];

const initialChatMessages = [
  { id: "m1", author: "Profa. Helena", time: "14:15", text: "Bem-vindos à banca de avaliação! Vamos acompanhar o Grupo A no desafio 1." },
  { id: "m2", author: "Prof. Ricardo", time: "14:18", text: "João Silva demonstrou boa comunicação na apresentação." },
];

export function DynamicExecutionPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user, hasPermission } = useAuth();

  // Avaliadores podem ver a sessão, mas sem os controles de Gestor/Admin
  // MANAGE_DYNAMIC é exclusivo do Gestor/Admin. EVALUATE_CANDIDATE é de todos os avaliadores.
  const isAvaliador = hasPermission(PERMISSIONS.EVALUATE_CANDIDATE) && !hasPermission(PERMISSIONS.MANAGE_DYNAMIC);

  // Etapas da execução: 'chamada' | 'grupos' | 'avaliacao' | 'concluido'
  const [currentStep, setCurrentStep] = useState("chamada");
  const [candidates, setCandidates] = useState(initialCandidates);
  
  // Grupos formados
  const [groups, setGroups] = useState([
    { id: "group-a", name: "Grupo A", candidateIds: [], status: "em_andamento" },
    { id: "group-b", name: "Grupo B", candidateIds: [], status: "em_andamento" },
  ]);
  const [activeGroupId, setActiveGroupId] = useState("group-a");

  // Chat da banca
  const [chatMessages, setChatMessages] = useState(initialChatMessages);
  const [newMessage, setNewMessage] = useState("");

  // Modal de Avaliação
  const [evaluatingCandidate, setEvaluatingCandidate] = useState(null);
  const [evaluations, setEvaluations] = useState({});

  // STEP 1: Alterna presença na chamada
  const togglePresence = (candidateId) => {
    setCandidates((prev) =>
      prev.map((c) => (c.id === candidateId ? { ...c, isPresent: !c.isPresent } : c))
    );
  };

  // STEP 1: Finalizar Chamada (Elimina ausentes)
  const handleFinalizeAttendance = () => {
    setCurrentStep("grupos");
    // Faz um sorteio automático inicial com os presentes
    handleRandomizeGroups();
  };

  // STEP 2: Sorteia candidatos presentes entre os grupos
  const handleRandomizeGroups = () => {
    const presentCandidates = candidates.filter((c) => c.isPresent);
    const shuffled = [...presentCandidates].sort(() => 0.5 - Math.random());
    
    const mid = Math.ceil(shuffled.length / 2);
    const groupA = shuffled.slice(0, mid).map((c) => c.id);
    const groupB = shuffled.slice(mid).map((c) => c.id);

    setGroups([
      { id: "group-a", name: "Grupo A", candidateIds: groupA, status: "em_andamento" },
      { id: "group-b", name: "Grupo B", candidateIds: groupB, status: "em_andamento" },
    ]);
  };

  // STEP 2: Mover candidato de grupo manualmente
  const handleMoveCandidate = (candidateId, targetGroupId) => {
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id === targetGroupId) {
          return { ...g, candidateIds: [...g.candidateIds, candidateId] };
        }
        return { ...g, candidateIds: g.candidateIds.filter((id) => id !== candidateId) };
      })
    );
  };

  // STEP 3: Enviar mensagem no chat da banca
  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    setChatMessages((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}`,
        author: user?.name || "Avaliador",
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text: newMessage,
      },
    ]);
    setNewMessage("");
  };

  // STEP 3: Salvar avaliação de um candidato
  const handleSaveEvaluation = ({ candidateId, evaluation }) => {
    setEvaluations((prev) => ({ ...prev, [candidateId]: evaluation }));
  };

  // STEP 3: Finalizar avaliação de um grupo
  const handleFinalizeGroup = (groupId) => {
    setGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, status: "finalizado" } : g))
    );
  };

  // STEP 3: Finalizar Dinâmica do Dia Master
  const handleFinalizeMasterDynamic = () => {
    setCurrentStep("concluido");
  };

  const activeGroup = groups.find((g) => g.id === activeGroupId);
  const activeGroupCandidates = candidates.filter((c) =>
    activeGroup?.candidateIds?.includes(c.id)
  );

  const isGroupFullyEvaluated = (group) => {
    return group.candidateIds.every((id) => Boolean(evaluations[id]));
  };

  const allGroupsFinalized = groups.every((g) => g.status === "finalizado");

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">
        
        {/* Cabeçalho */}
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para a Gestão"
            variant="secondary"
            onClick={() => navigate("/admin/dinamicas")}
            className="h-10 w-10 shrink-0"
          >
            <BackArrowIcon />
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title="Execução da Dinâmica ao Vivo" initials="RF" />
          </div>
        </div>

        {/* Banner de Informações da Sessão */}
        <Card className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-primary/30 bg-primary-light/30 py-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant="primary">Em Andamento Ao Vivo</Badge>
              <span className="text-xs font-bold text-text-secondary">Sessão #1208</span>
            </div>
            <h2 className="text-xl font-bold text-text-primary mt-1">Quinta-feira, 12/08 • 14:00 às 17:00</h2>
            <p className="text-xs text-text-secondary mt-0.5">Local: Sala 02 (Bloco A) • Banca: Profa. Helena & Equipe WolfByte</p>
          </div>

          {/* Stepper Visual dos Passos */}
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className={`px-3 py-1.5 rounded-full ${currentStep === 'chamada' ? 'bg-primary text-white' : 'bg-white text-text-secondary'}`}>1. Chamada</span>
            <span>➔</span>
            <span className={`px-3 py-1.5 rounded-full ${currentStep === 'grupos' ? 'bg-primary text-white' : 'bg-white text-text-secondary'}`}>2. Grupos</span>
            <span>➔</span>
            <span className={`px-3 py-1.5 rounded-full ${currentStep === 'avaliacao' ? 'bg-primary text-white' : 'bg-white text-text-secondary'}`}>3. Avaliação</span>
          </div>
        </Card>

        {/* PASSO 1: CHAMADA DE PRESENÇA */}
        {currentStep === "chamada" && (
          <Card className="flex flex-col gap-5 py-6">
            <div className="flex items-center justify-between border-b border-border/60 pb-4">
              <div>
                <h3 className="text-lg font-bold text-text-primary">Passo 1: Realizar Chamada de Presença</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  {isAvaliador
                    ? "Visualizando a chamada de presença registrada pelo gestor."
                    : "Marque os candidatos presentes. Candidatos ausentes serão eliminados da sessão."}
                </p>
              </div>
              {/* Botão de Finalizar Chamada: oculto para Avaliadores */}
              {!isAvaliador && (
                <Button variant="primary" onClick={handleFinalizeAttendance}>
                  Finalizar Chamada e Ir para Grupos ➡
                </Button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {candidates.map((c) => (
                <div
                  key={c.id}
                  onClick={() => togglePresence(c.id)}
                  className={`
                    flex items-center justify-between p-4 rounded-2xl border cursor-pointer transition-all duration-200
                    ${c.isPresent ? 'border-success bg-success-light/30 shadow-xs' : 'border-danger/40 bg-danger-light/20 opacity-70'}
                  `}
                >
                  <div className="flex items-center gap-3">
                    <Avatar initials={c.initials} size="sm" />
                    <div>
                      <p className="font-bold text-text-primary text-sm">{c.name}</p>
                      <p className="text-xs text-text-secondary">{c.team}</p>
                    </div>
                  </div>
                  {c.isPresent ? (
                    <Badge variant="success">Presente ✅</Badge>
                  ) : (
                    <Badge variant="danger">Falta ❌</Badge>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* PASSO 2: SORTEIO E AJUSTE MANUAL DE GRUPOS */}
        {currentStep === "grupos" && (
          <Card className="flex flex-col gap-5 py-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border/60 pb-4">
              <div>
                <h3 className="text-lg font-bold text-text-primary">Passo 2: Formação de Grupos para Avaliação</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Candidatos presentes: {candidates.filter((c) => c.isPresent).length} • Ausentes eliminados: {candidates.filter((c) => !c.isPresent).length}
                </p>
              </div>
              {/* Botões de controle de grupos: ocultos para Avaliadores */}
              {!isAvaliador && (
                <div className="flex items-center gap-2">
                  <Button variant="secondary" onClick={() => setCurrentStep("chamada")}>
                    ✏️ Reabrir Chamada
                  </Button>
                  <Button variant="secondary" onClick={handleRandomizeGroups}>
                    🎲 Sorteio Aleatório
                  </Button>
                  <Button variant="primary" onClick={() => setCurrentStep("avaliacao")}>
                    Iniciar Avaliação ➔
                  </Button>
                </div>
              )}
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {groups.map((group) => {
                const groupMembers = candidates.filter((c) => group.candidateIds.includes(c.id));
                const otherGroupId = groups.find((g) => g.id !== group.id)?.id;

                return (
                  <div key={group.id} className="rounded-2xl border border-primary/20 bg-background/50 p-4">
                    <div className="flex items-center justify-between border-b border-border/60 pb-3 mb-3">
                      <h4 className="font-bold text-primary text-base">{group.name}</h4>
                      <Badge variant="primary">{groupMembers.length} Candidatos</Badge>
                    </div>

                    <div className="space-y-2">
                      {groupMembers.map((member) => (
                        <div key={member.id} className="flex items-center justify-between rounded-xl border border-border/60 bg-white p-3">
                          <div className="flex items-center gap-3">
                            <Avatar initials={member.initials} size="sm" />
                            <div>
                              <p className="font-bold text-text-primary text-sm">{member.name}</p>
                              <p className="text-xs text-text-secondary">{member.team}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleMoveCandidate(member.id, otherGroupId)}
                            className="text-xs font-bold text-primary hover:underline"
                          >
                            Mover de Grupo ⇄
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* PASSO 3: CENTRAL DOS GRUPOS, CHAT DA BANCA & AVALIAÇÃO INDIVIDUAL */}
        {currentStep === "avaliacao" && (
          <div className="grid gap-6 md:grid-cols-3">
            
            {/* Coluna 1 & 2: Menu de Grupos e Cards de Avaliação dos Candidatos */}
            <div className="md:col-span-2 flex flex-col gap-4">
              
              {/* Seleção de Grupo */}
              <Card className="flex items-center justify-between py-3">
                <div className="flex items-center gap-2">
                  {groups.map((group) => {
                    const isFullyEvaluated = isGroupFullyEvaluated(group);
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() => setActiveGroupId(group.id)}
                        className={`
                          rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 flex items-center gap-2
                          ${activeGroupId === group.id
                            ? "bg-primary text-white shadow-sm"
                            : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                        `}
                      >
                        <span>{group.name}</span>
                        {group.status === "finalizado" ? (
                          <Badge variant="success">Finalizado ✅</Badge>
                        ) : isFullyEvaluated ? (
                          <Badge variant="warning">Pronto p/ Finalizar</Badge>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {activeGroup?.status !== "finalizado" ? (
                  <Button
                    variant="success"
                    disabled={!isGroupFullyEvaluated(activeGroup)}
                    onClick={() => handleFinalizeGroup(activeGroup.id)}
                  >
                    Finalizar {activeGroup?.name} ✅
                  </Button>
                ) : (
                  <Badge variant="success">Grupo Concluído</Badge>
                )}
              </Card>

              {/* Lista dos Candidatos do Grupo Selecionado */}
              <Card className="flex flex-col gap-4 py-5">
                <div className="flex items-center justify-between border-b border-border/60 pb-3">
                  <h3 className="text-lg font-bold text-text-primary">Candidatos do {activeGroup?.name}</h3>
                  <span className="text-xs text-text-secondary">Clique em "Avaliar" para dar notas</span>
                </div>

                <div className="space-y-3">
                  {activeGroupCandidates.map((candidato) => {
                    const evalData = evaluations[candidato.id];

                    return (
                      <div key={candidato.id} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-2xl border border-border/60 bg-white">
                        <div className="flex items-center gap-3.5">
                          <Avatar initials={candidato.initials} size="md" />
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-text-primary text-base">{candidato.name}</p>
                              {evalData ? (
                                <Badge variant="success">Nota: {evalData.finalScore} ⭐</Badge>
                              ) : (
                                <Badge variant="warning">Pendente</Badge>
                              )}
                            </div>
                            <p className="text-xs text-text-secondary mt-0.5">{candidato.team} • Matrícula: {candidato.matricula}</p>
                            {evalData?.comments ? (
                              <p className="text-xs text-text-primary italic mt-1 bg-surface-muted/60 p-2 rounded-lg">
                                "{evalData.comments}"
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <Button
                          variant={evalData ? "secondary" : "primary"}
                          onClick={() => setEvaluatingCandidate(candidato)}
                          className="shrink-0"
                        >
                          {evalData ? "✏️ Editar Nota" : "📝 Avaliar Candidato"}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </Card>

              {/* Botão Master para Finalizar a Dinâmica Inteira */}
              {allGroupsFinalized ? (
                <Card className="border-success bg-success-light/30 py-4 text-center animate-fade-in">
                  <h3 className="text-lg font-bold text-success mb-2">🎉 Todos os grupos foram avaliados e finalizados!</h3>
                  <Button variant="primary" className="mx-auto" onClick={handleFinalizeMasterDynamic}>
                    🏆 Encerrar e Salvar Dinâmica do Dia
                  </Button>
                </Card>
              ) : null}

            </div>

            {/* Coluna 3: Bate-Papo / Chat da Banca Avaliadora */}
            <div className="flex flex-col gap-4">
              <Card className="flex flex-col h-[520px] p-4">
                <div className="border-b border-border/60 pb-3 mb-3">
                  <h3 className="font-bold text-text-primary text-base">💬 Chat da Banca</h3>
                  <p className="text-xs text-text-secondary">Troca de impressões sigilosas sobre os grupos em tempo real.</p>
                </div>

                {/* Lista de Mensagens */}
                <div className="flex-1 space-y-3 overflow-y-auto pr-1">
                  {chatMessages.map((msg) => (
                    <div key={msg.id} className="rounded-xl border border-border/50 bg-background/60 p-3">
                      <div className="flex items-center justify-between text-xs font-bold text-primary mb-1">
                        <span>{msg.author}</span>
                        <span className="text-[10px] text-text-secondary font-normal">{msg.time}</span>
                      </div>
                      <p className="text-xs text-text-primary">{msg.text}</p>
                    </div>
                  ))}
                </div>

                {/* Envio de Mensagem */}
                <form onSubmit={handleSendMessage} className="mt-3 pt-3 border-t border-border/60 flex gap-2">
                  <input
                    type="text"
                    placeholder="Comentário sobre a banca..."
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs focus:outline-none"
                  />
                  <Button type="submit" variant="primary" className="text-xs px-3">
                    Enviar
                  </Button>
                </form>
              </Card>
            </div>

          </div>
        )}

        {/* PASSO 4: SESSÃO FINALIZADA */}
        {currentStep === "concluido" && (
          <Card className="flex flex-col items-center justify-center py-12 text-center border-success bg-success-light/20">
            <span className="text-5xl mb-3">🏆</span>
            <h2 className="text-2xl font-bold text-text-primary">Dinâmica do Dia Finalizada com Sucesso!</h2>
            <p className="text-sm text-text-secondary mt-1 max-w-md">
              Todas as presenças, grupos e notas da banca avaliadora foram gravados no sistema do PSE 2026.
            </p>
            <Button variant="primary" className="mt-6" onClick={() => navigate("/admin/dinamicas")}>
              Voltar para o Painel de Dinâmicas
            </Button>
          </Card>
        )}

        {/* Modal de Avaliação do Candidato */}
        <EvaluateCandidateModal
          isOpen={Boolean(evaluatingCandidate)}
          onClose={() => setEvaluatingCandidate(null)}
          candidate={evaluatingCandidate}
          onSave={handleSaveEvaluation}
        />

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
