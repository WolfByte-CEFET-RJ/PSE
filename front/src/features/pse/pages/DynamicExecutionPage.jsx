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
  { id: "c3", name: "Fernando Costa", email: "fernando@email.com", team: "RocketWolf", matricula: "1003", initials: "FC", isPresent: false },
  { id: "c4", name: "Gabriel Oliveira", email: "gabriel@email.com", team: "WolfByte", matricula: "1004", initials: "GO", isPresent: true },
  { id: "c5", name: "Thaís Souza", email: "thais@email.com", team: "FótonWolf", matricula: "1005", initials: "TS", isPresent: true },
  { id: "c6", name: "Bianca Lima", email: "bianca@email.com", team: "Gestão", matricula: "1006", initials: "BL", isPresent: true },
];

const initialEvaluators = [
  { id: "e1", name: "Avaliador Carlos", team: "WolfByte", initials: "AC", isPresent: true },
  { id: "e2", name: "Avaliadora Patricia", team: "FótonWolf", initials: "AP", isPresent: true },
  { id: "e3", name: "Avaliador Roberto", team: "Gestão", initials: "AR", isPresent: false },
];

const initialChatMessages = [
  { id: "m1", author: "Avaliador Carlos", time: "14:15", text: "Bem-vindos à banca de avaliação! Vamos acompanhar os grupos no desafio." },
  { id: "m2", author: "Avaliadora Patricia", time: "14:18", text: "João Silva demonstrou boa comunicação na apresentação." },
];

export function DynamicExecutionPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();

  // Etapas da execução simplificada: 'chamada' | 'grupos' | 'concluido'
  const [currentStep, setCurrentStep] = useState("chamada");
  const [attendanceSubTab, setAttendanceSubTab] = useState("trainees"); // 'trainees' | 'evaluators'
  
  // Lista de Candidatos e Lista de Avaliadores da Banca
  const [candidates, setCandidates] = useState(initialCandidates);
  const [evaluators, setEvaluators] = useState(initialEvaluators);

  // Líder da Banca do Dia (definido por quem clica no botão "Assumir Líder")
  const [sessionLeader, setSessionLeader] = useState(null);
  
  // Grupos formados
  const [groups, setGroups] = useState([
    { id: "group-a", name: "Grupo A", candidateIds: [], status: "em_andamento" },
    { id: "group-b", name: "Grupo B", candidateIds: [], status: "em_andamento" },
  ]);

  // Grupo atualmente em edição/avaliação na tela
  const [evaluatingGroupId, setEvaluatingGroupId] = useState(null);

  // Chat da banca
  const [chatMessages, setChatMessages] = useState(initialChatMessages);
  const [newMessage, setNewMessage] = useState("");

  // Modal de Avaliação de candidato individual
  const [evaluatingCandidate, setEvaluatingCandidate] = useState(null);
  const [evaluations, setEvaluations] = useState({});

  // Assume a liderança da sala dinamicamente utilizando o nome do usuario logado
  const handleClaimLeadership = () => {
    setSessionLeader({
      id: user?.uid || "leader-current",
      name: user?.name || "Avaliador Ativo",
      team: "Ramo IEEE",
    });
  };

  // Alterna presença dos candidatos na chamada
  const toggleCandidatePresence = (candidateId) => {
    setCandidates((prev) =>
      prev.map((c) => (c.id === candidateId ? { ...c, isPresent: !c.isPresent } : c))
    );
  };

  // Alterna presença dos avaliadores da banca na chamada
  const toggleEvaluatorPresence = (evaluatorId) => {
    setEvaluators((prev) =>
      prev.map((e) => (e.id === evaluatorId ? { ...e, isPresent: !e.isPresent } : e))
    );
  };

  // STEP 1: Finalizar Chamada
  const handleFinalizeAttendance = () => {
    setCurrentStep("grupos");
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

  // Enviar mensagem no chat da banca
  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    setChatMessages((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}`,
        author: user?.name || "Avaliador Ativo",
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text: newMessage,
      },
    ]);
    setNewMessage("");
  };

  // Salvar avaliação de um candidato
  const handleSaveEvaluation = ({ candidateId, evaluation }) => {
    setEvaluations((prev) => ({ ...prev, [candidateId]: evaluation }));
  };

  // Finalizar avaliação de um grupo
  const handleFinalizeGroup = (groupId) => {
    setGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, status: "finalizado" } : g))
    );
    setEvaluatingGroupId(null);
  };

  // Finalizar Dinâmica do Dia Master
  const handleFinalizeMasterDynamic = () => {
    setCurrentStep("concluido");
  };

  const isGroupFullyEvaluated = (group) => {
    return group.candidateIds.length > 0 && group.candidateIds.every((id) => Boolean(evaluations[id]));
  };

  const allGroupsFinalized = groups.length > 0 && groups.every((g) => g.status === "finalizado");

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
            <p className="text-xs text-text-secondary mt-0.5">Local: Sala 02 (Bloco A) • Banca: Equipe de Avaliação</p>
          </div>

          {/* Stepper Visual Simplificado dos Passos */}
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className={`px-3 py-1.5 rounded-full ${currentStep === 'chamada' ? 'bg-primary text-white' : 'bg-white text-text-secondary'}`}>1. Chamada</span>
            <span>➔</span>
            <span className={`px-3 py-1.5 rounded-full ${currentStep === 'grupos' ? 'bg-primary text-white' : 'bg-white text-text-secondary'}`}>2. Grupos & Avaliação</span>
          </div>
        </Card>

        {/* Banner do Líder da Banca */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 py-3 border-slate-200 bg-slate-50">
          <div>
            {sessionLeader ? (
              <>
                <p className="text-xs font-bold text-slate-900">
                  Líder da Sala Ativo: <span className="text-primary">{sessionLeader.name}</span>
                </p>
                <p className="text-[11px] text-slate-600">
                  Responsável por puxar a chamada da banca e dos trainees no aplicativo.
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-bold text-slate-900">
                  Nenhum Líder definido para esta sala hoje no aplicativo.
                </p>
                <p className="text-[11px] text-slate-600">
                  Após combinar presencialmente quem vai puxar a chamada, clique em "Assumir Líder da Banca".
                </p>
              </>
            )}
          </div>

          <Button
            variant={sessionLeader ? "secondary" : "primary"}
            onClick={handleClaimLeadership}
            className="shrink-0 text-xs"
          >
            {sessionLeader ? "Reivindicar / Trocar Líder" : "Assumir Líder da Banca"}
          </Button>
        </Card>

        {/* PASSO 1: CHAMADA DE PRESENÇA COM ABA DUPLA (TRAINEES / BANCA) */}
        {currentStep === "chamada" && (
          <Card className="flex flex-col gap-5 py-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border/60 pb-4">
              <div>
                <h3 className="text-lg font-bold text-text-primary">Passo 1: Realizar Chamada de Presença</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Alterne entre a chamada dos Trainees e da Banca Avaliadora.
                </p>
              </div>

              {/* Botão de Finalizar Chamada */}
              <Button variant="primary" onClick={handleFinalizeAttendance}>
                Finalizar Chamada e Ir para Grupos ➔
              </Button>
            </div>

            {/* Alternador de Abas de Chamada */}
            <div className="flex items-center gap-2 border-b border-border/40 pb-2">
              <button
                type="button"
                onClick={() => setAttendanceSubTab("trainees")}
                className={`
                  rounded-full px-4 py-2 text-xs font-bold transition-all duration-200 flex items-center gap-2 cursor-pointer
                  ${attendanceSubTab === "trainees"
                    ? "bg-primary text-white shadow-xs"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60"}
                `}
              >
                <span>Trainees Candidatos</span>
                <Badge variant={attendanceSubTab === "trainees" ? "secondary" : "primary"}>
                  {candidates.filter(c => c.isPresent).length}/{candidates.length}
                </Badge>
              </button>

              <button
                type="button"
                onClick={() => setAttendanceSubTab("evaluators")}
                className={`
                  rounded-full px-4 py-2 text-xs font-bold transition-all duration-200 flex items-center gap-2 cursor-pointer
                  ${attendanceSubTab === "evaluators"
                    ? "bg-primary text-white shadow-xs"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60"}
                `}
              >
                <span>Banca / Avaliadores</span>
                <Badge variant={attendanceSubTab === "evaluators" ? "secondary" : "primary"}>
                  {evaluators.filter(e => e.isPresent).length}/{evaluators.length}
                </Badge>
              </button>
            </div>

            {/* LISTA 1: CHAMADA DOS TRAINEES */}
            {attendanceSubTab === "trainees" && (
              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                {candidates.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => toggleCandidatePresence(c.id)}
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
                      <Badge variant="success">Presente</Badge>
                    ) : (
                      <Badge variant="danger">Falta</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* LISTA 2: CHAMADA DA BANCA / AVALIADORES */}
            {attendanceSubTab === "evaluators" && (
              <div className="space-y-3">
                <div className="rounded-xl bg-slate-100 p-3 border border-slate-200 text-xs text-slate-700">
                  <strong>Importante:</strong> Se algum avaliador faltar, marque <strong>Falta</strong>. O sistema removerá automaticamente as notas pendentes dele para que a dinâmica não fique travada.
                </div>

                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {evaluators.map((e) => (
                    <div
                      key={e.id}
                      onClick={() => toggleEvaluatorPresence(e.id)}
                      className={`
                        flex items-center justify-between p-4 rounded-2xl border cursor-pointer transition-all duration-200
                        ${e.isPresent ? 'border-emerald-500 bg-emerald-50/60 shadow-xs' : 'border-danger/40 bg-danger-light/20 opacity-70'}
                      `}
                    >
                      <div className="flex items-center gap-3">
                        <Avatar initials={e.initials} size="sm" />
                        <div>
                          <p className="font-bold text-text-primary text-sm">{e.name}</p>
                          <p className="text-xs text-text-secondary">Banca • {e.team}</p>
                        </div>
                      </div>
                      {e.isPresent ? (
                        <Badge variant="success" className="bg-emerald-100 text-emerald-800 border-emerald-300">Presente</Badge>
                      ) : (
                        <Badge variant="danger">Falta</Badge>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        )}

        {/* PASSO 2: FORMAÇÃO E AVALIAÇÃO DE GRUPOS NA MESMA TELA */}
        {currentStep === "grupos" && (
          <div className="grid gap-6 md:grid-cols-3">
            
            {/* Coluna 1 & 2: Grupos e Avaliação Direta */}
            <div className="md:col-span-2 flex flex-col gap-4">
              
              {/* Barra de Controles Gerais dos Grupos */}
              <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 py-4">
                <div>
                  <h3 className="text-lg font-bold text-text-primary">Passo 2: Formação e Avaliação dos Grupos</h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Trainees presentes: {candidates.filter((c) => c.isPresent).length} • Avaliadores presentes: {evaluators.filter((e) => e.isPresent).length}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button variant="secondary" onClick={() => setCurrentStep("chamada")}>
                    Reabrir Chamada
                  </Button>
                  <Button variant="secondary" onClick={handleRandomizeGroups}>
                    Sorteio Aleatório
                  </Button>
                </div>
              </Card>

              {/* Lista dos Grupos na mesma tela */}
              <div className="space-y-4">
                {groups.map((group) => {
                  const groupMembers = candidates.filter((c) => group.candidateIds.includes(c.id));
                  const otherGroupId = groups.find((g) => g.id !== group.id)?.id;
                  const isFinalized = group.status === "finalizado";
                  const isFullyEvaluated = isGroupFullyEvaluated(group);
                  const isEvaluatingThisGroup = evaluatingGroupId === group.id;

                  return (
                    <Card
                      key={group.id}
                      className={`
                        transition-all duration-300 border-2
                        ${isFinalized
                          ? "border-emerald-500 bg-emerald-50/50 shadow-sm"
                          : isEvaluatingThisGroup
                          ? "border-primary bg-white shadow-md"
                          : "border-border/70 bg-white"}
                      `}
                    >
                      {/* Cabeçalho do Card do Grupo */}
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-border/60 pb-3 mb-3">
                        <div className="flex items-center gap-2">
                          <h4 className="font-extrabold text-primary text-lg">{group.name}</h4>
                          <Badge variant="primary">{groupMembers.length} Candidatos</Badge>

                          {/* Badge Verde quando Finalizado com Sucesso */}
                          {isFinalized && (
                            <Badge variant="success" className="bg-emerald-100 text-emerald-800 border-emerald-300">
                              Finalizado com Sucesso
                            </Badge>
                          )}
                        </div>

                        {/* Botão de Avaliar ou Expandir o Grupo */}
                        <div className="flex items-center gap-2">
                          {isFinalized ? (
                            <Button
                              variant="secondary"
                              onClick={() => setEvaluatingGroupId(isEvaluatingThisGroup ? null : group.id)}
                            >
                              {isEvaluatingThisGroup ? "Fechar Avaliações" : "Ver / Editar Notas"}
                            </Button>
                          ) : (
                            <Button
                              variant={isEvaluatingThisGroup ? "secondary" : "primary"}
                              onClick={() => setEvaluatingGroupId(isEvaluatingThisGroup ? null : group.id)}
                            >
                              {isEvaluatingThisGroup ? "Recolher Painel" : "Avaliar " + group.name}
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Conteúdo Normal: Lista de Integrantes para Organizar */}
                      {!isEvaluatingThisGroup ? (
                        <div className="space-y-2">
                          {groupMembers.map((member) => {
                            const evalData = evaluations[member.id];
                            return (
                              <div
                                key={member.id}
                                className="flex items-center justify-between rounded-xl border border-border/60 bg-background/50 p-3"
                              >
                                <div className="flex items-center gap-3">
                                  <Avatar initials={member.initials} size="sm" />
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <p className="font-bold text-text-primary text-sm">{member.name}</p>
                                      {evalData ? (
                                        <Badge variant="success">Nota: {evalData.finalScore}</Badge>
                                      ) : null}
                                    </div>
                                    <p className="text-xs text-text-secondary">{member.team}</p>
                                  </div>
                                </div>

                                {!isFinalized && (
                                  <button
                                    type="button"
                                    onClick={() => handleMoveCandidate(member.id, otherGroupId)}
                                    className="text-xs font-bold text-primary hover:underline cursor-pointer"
                                  >
                                    Mover de Grupo ⇄
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        /* Painel Expandido de Avaliação dos Candidatos do Grupo */
                        <div className="flex flex-col gap-4 pt-2">
                          <div className="rounded-xl bg-primary-light/20 p-3 border border-primary/20">
                            <p className="text-xs font-bold text-primary">
                              Avaliação Individual dos Integrantes do {group.name}:
                            </p>
                            <p className="text-[11px] text-text-secondary mt-0.5">
                              Clique em "Avaliar Candidato" em cada integrante. Após preencher todas as notas, clique em "Concluir Avaliação do {group.name}".
                            </p>
                          </div>

                          <div className="space-y-3">
                            {groupMembers.map((member) => {
                              const evalData = evaluations[member.id];

                              return (
                                <div
                                  key={member.id}
                                  className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-border/70 bg-white"
                                >
                                  <div className="flex items-center gap-3">
                                    <Avatar initials={member.initials} size="md" />
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <p className="font-bold text-text-primary text-base">{member.name}</p>
                                        {evalData ? (
                                          <Badge variant="success">Nota: {evalData.finalScore}</Badge>
                                        ) : (
                                          <Badge variant="warning">Pendente</Badge>
                                        )}
                                      </div>
                                      <p className="text-xs text-text-secondary mt-0.5">{member.team} • Matrícula: {member.matricula}</p>
                                      {evalData?.comments ? (
                                        <p className="text-xs text-text-primary italic mt-1 bg-surface-muted/60 p-2 rounded-lg">
                                          "{evalData.comments}"
                                        </p>
                                      ) : null}
                                    </div>
                                  </div>

                                  <Button
                                    variant={evalData ? "secondary" : "primary"}
                                    onClick={() => setEvaluatingCandidate(member)}
                                    className="shrink-0"
                                  >
                                    {evalData ? "Editar Nota" : "Avaliar Candidato"}
                                  </Button>
                                </div>
                              );
                            })}
                          </div>

                          {/* Botão de Finalizar Avaliação do Grupo */}
                          <div className="flex justify-end pt-2 border-t border-border/60 mt-2">
                            <Button
                              variant="success"
                              disabled={!isFullyEvaluated}
                              onClick={() => handleFinalizeGroup(group.id)}
                            >
                              Finalizar Avaliação do {group.name}
                            </Button>
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>

              {/* Botão Master quando TODOS os grupos foram finalizados */}
              {allGroupsFinalized ? (
                <Card className="border-2 border-emerald-500 bg-emerald-50 py-5 text-center shadow-md animate-fade-in mt-2">
                  <h3 className="text-xl font-extrabold text-emerald-800 mb-1">
                    Todos os grupos foram avaliados e finalizados com sucesso!
                  </h3>
                  <p className="text-xs text-emerald-700 mb-4 max-w-md mx-auto">
                    As notas e presenças de toda a banca avaliadora estão prontas para serem consolidadas no sistema.
                  </p>
                  <Button variant="primary" className="mx-auto text-base px-6 py-3" onClick={handleFinalizeMasterDynamic}>
                    Encerrar e Salvar Dinâmica do Dia
                  </Button>
                </Card>
              ) : null}

            </div>

            {/* Coluna 3: Chat da Banca Avaliadora */}
            <div className="flex flex-col gap-4">
              <Card className="flex flex-col h-[520px] p-4">
                <div className="border-b border-border/60 pb-3 mb-3">
                  <h3 className="font-bold text-text-primary text-base">Chat da Banca</h3>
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

        {/* PASSO 3: SESSÃO FINALIZADA COM SUCESSO */}
        {currentStep === "concluido" && (
          <Card className="flex flex-col items-center justify-center py-12 text-center border-success bg-success-light/20">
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
