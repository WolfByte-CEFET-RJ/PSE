// ============================================================
// AdminUsersPage.jsx
// Tela de Gestão de Usuários no Painel Admin (/admin/usuarios)
//
// O que ela faz na Etapa 03:
//   - Carrega os usuários via userService.js (corrigindo gravação de 'equipes')
//   - Carrega os cargos reais do catálogo no Firestore (/config/cargos)
//   - Permite apenas ao 'admin' editar vínculos multi-cargo, status e semestre de ingresso
//   - Deixa 'gestor' e 'lider' em modo visualização (mantendo etiquetas PCD/Neurodivergência)
//   - Calcula automaticamente aptidão para banca (2026.2 -> 2027.2, com isenção para Líder/Gestor/Admin)
// ============================================================

import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../../components/ui/Card/Card";
import { Badge } from "../../../../components/ui/Badge/Badge";
import { Button } from "../../../../components/ui/Button/Button";
import { Input } from "../../../../components/ui/Input/Input";
import { Select } from "../../../../components/ui/Select/Select";
import { Avatar } from "../../../../components/ui/Avatar/Avatar";
import { IconButton } from "../../../../components/ui/IconButton/IconButton";
import { Modal } from "../../../../components/ui/Modal/Modal";
import { TeamContextSelector } from "../../../../components/composed/TeamContextSelector/TeamContextSelector";
import { navigationItems } from "../../../../app/config/navigation";
import { useAuth } from "../../../../app/auth/AuthContext";
import { ROLES, ROLE_LABELS } from "../../../../app/auth/roles";
import { PERMISSIONS } from "../../../../app/auth/permissions";
import {
  listAllUsers,
  updateUserByAdmin,
  toggleUserAccountStatus,
  removeEvaluatorStrike,
} from "../../../../app/services/userService";
import {
  GLOBAL_SCOPE,
  getCargosCatalog,
  getCargosByEquipe,
  getSubequipesByEquipe,
  deriveHighestRoleFromCargos,
  formatEquipeDisplayName,
  matchesTeamScope,
} from "../../../../app/services/cargosService";
import { getEvaluatorEligibilityDetails } from "../../../../app/services/systemService";

// ─── Ícones simples ────────────────────────────────────────

function BackArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 text-text-secondary" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" strokeLinecap="round" />
    </svg>
  );
}

// ─── Dados de referência derivados do RBAC ──────────────────

const ROLE_ORDER = [
  ROLES.TRAINEE,
  ROLES.MEMBRO,
  ROLES.AVALIADOR,
  ROLES.LIDER,
  ROLES.GESTOR,
  ROLES.ADMIN,
];

const CARGO_OPTIONS = ROLE_ORDER.map((role) => ({
  value: role,
  label: ROLE_LABELS[role] ?? role,
}));

// Variantes oficiais do componente Badge (primary | success | warning | error | info)
const CARGO_BADGE_VARIANT = {
  [ROLES.TRAINEE]: "info",
  [ROLES.MEMBRO]: "primary",
  [ROLES.AVALIADOR]: "warning",
  [ROLES.LIDER]: "primary",
  [ROLES.GESTOR]: "success",
  [ROLES.ADMIN]: "error",
};

const STATUS_OPTIONS = [
  { value: "ativo", label: "Ativo" },
  { value: "inativo", label: "Inativo" },
];

// Monta a etiqueta visual de aptidão para banca avaliadora (carência vs isenção)
function getEligibilityBadgeInfo(semestreIngresso, activeSemester, cargo) {
  const details = getEvaluatorEligibilityDetails(semestreIngresso, activeSemester, cargo);

  if (details.reason === "trainee") return null;
  if (details.reason === "exempt_role") {
    return { variant: "success", text: "✅ Apto p/ Banca (Cargo de Liderança)" };
  }
  if (details.reason === "tenure_met") {
    return { variant: "success", text: `✅ Apto p/ Banca (${details.semestersDiff} sem.)` };
  }
  if (details.reason === "in_grace_period") {
    return { variant: "warning", text: `⏳ Em carência (libera em ${details.unlockSemester})` };
  }
  return { variant: "info", text: "📅 Semestre de ingresso não informado" };
}

// ─── Componente Principal ────────────────────────────────────

export function AdminUsersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user: loggedUser, hasPermission, activeSemester, activeTeamScope } = useAuth();

  // Apenas 'admin' possui PERMISSIONS.MANAGE_USERS; Gestor e Líder ficam em modo visualização
  const canManageUsers = hasPermission(PERMISSIONS.MANAGE_USERS);

  const [users, setUsers] = useState([]);
  const [catalogoEquipes, setCatalogoEquipes] = useState([]);
  const [catalogoCargos, setCatalogoCargos] = useState([]);
  const [loading, setLoading] = useState(true);

  // Carrega usuários e o catálogo oficial de cargos (RAS e CS) em paralelo
  useEffect(() => {
    let ativo = true;
    const carregarDados = async () => {
      try {
        const [listaUsuarios, catalogo] = await Promise.all([
          listAllUsers(),
          getCargosCatalog(),
        ]);
        if (!ativo) return;
        setUsers(listaUsuarios);
        setCatalogoEquipes(catalogo.equipes ?? []);
        setCatalogoCargos(catalogo.cargos ?? []);
      } catch (_err) {
        // Falha silenciosa mantendo listas vazias seguras
      } finally {
        if (ativo) setLoading(false);
      }
    };
    carregarDados();
    return () => {
      ativo = false;
    };
  }, []);

  // Estado de busca e filtros da listagem
  // Se a URL vier com ?pch=pendente (atalho do SemesterControlCard), já abre filtrado!
  const [searchTerm, setSearchTerm] = useState("");
  const [cargoFilter, setCargoFilter] = useState("todos");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [teamFilter, setTeamFilter] = useState("todas");
  const [pchFilter, setPchFilter] = useState(() => {
    const param = searchParams.get("pch");
    return param === "pendente" || param === "em_dia" ? param : "todos";
  });

  useEffect(() => {
    const param = searchParams.get("pch");
    setPchFilter(param === "pendente" || param === "em_dia" ? param : "todos");
  }, [searchParams]);

  const handleSelectPchFilter = (nextFilter) => {
    setPchFilter(nextFilter);
    const nextParams = new URLSearchParams(searchParams);
    if (nextFilter === "todos") {
      nextParams.delete("pch");
    } else {
      nextParams.set("pch", nextFilter);
    }
    setSearchParams(nextParams, { replace: true });
  };

  // Controle do Modal de Edição
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Campos do formulário de edição (exclusivo Admin)
  const [formCargo, setFormCargo] = useState(ROLES.TRAINEE);
  const [formCargosAtivos, setFormCargosAtivos] = useState([]);
  const [formSemestreIngresso, setFormSemestreIngresso] = useState("");
  const [formStatus, setFormStatus] = useState("ativo");
  const [formEmail, setFormEmail] = useState("");
  const [formPhone, setFormPhone] = useState("");

  // Seletores em cascata para adicionar novos cargos institucionais do /config/cargos
  const [selectedEquipe, setSelectedEquipe] = useState("");
  const [selectedSubequipe, setSelectedSubequipe] = useState("");
  const [selectedCargoId, setSelectedCargoId] = useState("");

  // Feedback visual e controle do popover explicativo da carência
  const [toast, setToast] = useState("");
  const [modalError, setModalError] = useState("");
  const [isCarenciaInfoOpen, setIsCarenciaInfoOpen] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  // Opções derivadas para o seletor em cascata do modal
  const subequipesDisponiveis = useMemo(
    () => (selectedEquipe ? getSubequipesByEquipe(catalogoCargos, selectedEquipe) : []),
    [catalogoCargos, selectedEquipe]
  );

  const cargosDisponiveisNaSubequipe = useMemo(() => {
    if (!selectedEquipe) return [];
    const daEquipe = getCargosByEquipe(catalogoCargos, selectedEquipe);
    return selectedSubequipe
      ? daEquipe.filter((c) => c.subequipe === selectedSubequipe)
      : daEquipe;
  }, [catalogoCargos, selectedEquipe, selectedSubequipe]);

  // DIDÁTICO [ETAPA 04]: Isola o diretório pela equipe do Gestor/Líder (Admin pode ver Visão Global)
  const scopedUsers = useMemo(
    () => users.filter((u) => matchesTeamScope(u, activeTeamScope)),
    [users, activeTeamScope]
  );

  // Siglas de equipes presentes no catálogo + nos usuários do escopo ativo
  const filterTeamOptions = useMemo(() => {
    const conjunto = new Set(catalogoEquipes.map((e) => e.sigla));
    for (const u of scopedUsers) {
      for (const t of u.teams ?? []) conjunto.add(t);
    }
    return ["todas", ...Array.from(conjunto).sort((a, b) => a.localeCompare(b, "pt-BR"))];
  }, [catalogoEquipes, scopedUsers]);

  // ─ Abre o modal de edição (somente se canManageUsers === true) ─
  const handleOpenEditModal = (targetUser) => {
    if (!canManageUsers) return;

    const siglainicial = catalogoEquipes[0]?.sigla ?? "";

    setEditingUser(targetUser);
    setFormCargo(targetUser.cargo);
    setFormCargosAtivos(targetUser.cargosAtivos ?? []);
    setFormSemestreIngresso(targetUser.semestreIngresso ?? "");
    setFormStatus(targetUser.status);
    setFormEmail(targetUser.email);
    setFormPhone(targetUser.phone === "---" ? "" : targetUser.phone);
    setSelectedEquipe(siglainicial);
    setSelectedSubequipe("");
    setSelectedCargoId("");
    setModalError("");
    setIsCarenciaInfoOpen(false);
    setIsModalOpen(true);
  };

  // Monta o objeto enxuto de vínculo a partir do item completo do catálogo
  const buildCargoLinkItem = (cargoObj) => ({
    id: cargoObj.id,
    equipe: cargoObj.equipe,
    subequipe: cargoObj.subequipe,
    area: cargoObj.area,
    nome: cargoObj.nome,
    nivelAcesso: cargoObj.nivelAcesso,
  });

  // Atualiza a lista de cargos no formulário e recalcula o perfil RBAC automaticamente
  const applyCargosListUpdate = (novaLista) => {
    setFormCargosAtivos(novaLista);
    setSelectedCargoId("");
    setModalError("");

    // Calcula automaticamente o maior perfil (preservando 'admin' se já estiver selecionado)
    if (formCargo !== ROLES.ADMIN && novaLista.length > 0) {
      setFormCargo(deriveHighestRoleFromCargos(novaLista));
    }
  };

  // ─ Adiciona um cargo oficial do catálogo ao usuário em edição ─
  const handleAddCargoLink = () => {
    if (!selectedCargoId) return;
    const cargoObj = catalogoCargos.find((c) => c.id === selectedCargoId);
    if (!cargoObj) return;

    if (formCargosAtivos.some((c) => c.id === cargoObj.id)) {
      setModalError("Esse cargo já está vinculado a este usuário.");
      return;
    }

    applyCargosListUpdate([...formCargosAtivos, buildCargoLinkItem(cargoObj)]);
  };

  // ─ Substitui o único cargo ativo por outro (impede passar por 0 cargos) ─
  const handleReplaceSingleCargo = () => {
    if (!selectedCargoId || formCargosAtivos.length !== 1) return;
    const cargoObj = catalogoCargos.find((c) => c.id === selectedCargoId);
    if (!cargoObj) return;

    if (formCargosAtivos[0]?.id === cargoObj.id) {
      setModalError("Esse já é o cargo atual deste usuário.");
      return;
    }

    applyCargosListUpdate([buildCargoLinkItem(cargoObj)]);
  };

  // ─ Remove um cargo do usuário (bloqueado se houver apenas 1 cargo ativo) ─
  const handleRemoveCargoLink = (cargoId) => {
    if (formCargosAtivos.length <= 1) {
      return;
    }

    const novaLista = formCargosAtivos.filter((c) => c.id !== cargoId);
    applyCargosListUpdate(novaLista);
  };

  // ─ Salva alterações via userService (corrigindo gravação em 'equipes') ─
  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (!canManageUsers || !editingUser) return;

    setModalError("");
    setIsSaving(true);
    try {
      const atualizado = await updateUserByAdmin(editingUser.id, {
        cargo: formCargo,
        cargosAtivos: formCargosAtivos,
        status: formStatus,
        email: formEmail,
        telefone: formPhone,
        semestreIngresso: formSemestreIngresso,
      });

      setUsers((prev) =>
        prev.map((u) => (u.id === editingUser.id ? { ...u, ...atualizado } : u))
      );

      showToast(`✅ Usuário "${editingUser.name}" atualizado com sucesso!`);
      setIsModalOpen(false);
    } catch (err) {
      setModalError(err.message || "❌ Erro ao salvar alterações no Firestore.");
    } finally {
      setIsSaving(false);
    }
  };

  // ─ Ativa / Desativa conta rapidamente (exclusivo Admin) ─
  const handleToggleStatus = async (userId) => {
    if (!canManageUsers) return;
    try {
      const userToToggle = users.find((u) => u.id === userId);
      if (!userToToggle) return;

      const novoStatus = await toggleUserAccountStatus(userId, userToToggle.status);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, status: novoStatus } : u))
      );
      showToast(
        `${novoStatus === "ativo" ? "✅" : "🚫"} Usuário ${novoStatus === "ativo" ? "ativado" : "desativado"
        }.`
      );
    } catch (_err) {
      showToast("❌ Erro ao alterar status.");
    }
  };

  // ─ Funções auxiliares para checar envio da PCH no semestre atual ─
  const isUserPchSubmitted = (u) =>
    String(u.ultimoPchSemestre ?? "") === String(activeSemester);

  const isMemberPendingPch = (u) =>
    u.cargo !== ROLES.TRAINEE && u.status === "ativo" && !isUserPchSubmitted(u);

  const isMemberDonePch = (u) =>
    u.cargo !== ROLES.TRAINEE && u.status === "ativo" && isUserPchSubmitted(u);

  // ─ Filtragem da lista de usuários dentro do escopo ativo ─
  const filteredUsers = scopedUsers.filter((u) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.matricula.toLowerCase().includes(q);

    const matchesCargo = cargoFilter === "todos" || u.cargo === cargoFilter;
    const matchesStatus = statusFilter === "todos" || u.status === statusFilter;
    const matchesTeam =
      activeTeamScope !== GLOBAL_SCOPE ||
      teamFilter === "todas" ||
      matchesTeamScope(u, teamFilter);

    const matchesPch =
      pchFilter === "todos" ||
      (pchFilter === "pendente" && isMemberPendingPch(u)) ||
      (pchFilter === "em_dia" && isMemberDonePch(u));

    return matchesSearch && matchesCargo && matchesStatus && matchesTeam && matchesPch;
  });

  const totalAtivos = scopedUsers.filter((u) => u.status === "ativo").length;
  const totalTrainees = scopedUsers.filter((u) => u.cargo === ROLES.TRAINEE).length;
  const totalPchPendentes = scopedUsers.filter(isMemberPendingPch).length;
  const totalPchEmDia = scopedUsers.filter(isMemberDonePch).length;
  const getCargoLabel = (cargo) => ROLE_LABELS[cargo] ?? cargo;

  // Prévia em tempo real da elegibilidade dentro do modal de edição
  const modalEligibility = getEvaluatorEligibilityDetails(
    formSemestreIngresso,
    activeSemester,
    formCargo
  );

  const loggedInitials = (loggedUser?.name ?? "U")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">

        {/* ── Cabeçalho com botão de Voltar ─────────────────── */}
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para o Admin"
            variant="secondary"
            onClick={() => navigate("/admin")}
            className="h-10 w-10 shrink-0"
          >
            <BackArrowIcon />
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title="Gestão de Usuários" initials={loggedInitials} />
          </div>
        </div>

        {/* ── Banner com métricas rápidas ───────────────────── */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              Diretório de Pessoas • Semestre {activeSemester}
            </span>
            <h2 className="text-2xl font-bold text-text-primary mt-1">
              Usuários da Plataforma
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              {canManageUsers
                ? "Gerencie vínculos multi-cargo, perfis de acesso, ingresso e status dos integrantes."
                : "Modo visualização: consulte integrantes, cargos, acessibilidade e aptidão de banca da sua equipe."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-primary/20 text-center">
              <span className="text-[10px] font-bold uppercase tracking-widest text-text-secondary">Total</span>
              <p className="text-2xl font-bold text-primary">{scopedUsers.length}</p>
            </div>
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-success/20 text-center">
              <span className="text-[10px] font-bold uppercase tracking-widest text-text-secondary">Ativos</span>
              <p className="text-2xl font-bold text-success">{totalAtivos}</p>
            </div>
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-info/20 text-center">
              <span className="text-[10px] font-bold uppercase tracking-widest text-text-secondary">Trainees</span>
              <p className="text-2xl font-bold text-info">{totalTrainees}</p>
            </div>
            <button
              type="button"
              onClick={() =>
                handleSelectPchFilter(pchFilter === "pendente" ? "todos" : "pendente")
              }
              title="Filtrar membros sem envio de PCH neste semestre"
              className={`rounded-2xl bg-white px-4 py-2.5 shadow-sm border text-center transition-all cursor-pointer ${
                pchFilter === "pendente"
                  ? "border-warning ring-2 ring-warning/30"
                  : "border-warning/30 hover:border-warning"
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-widest text-text-secondary">
                Sem PCH ({activeSemester})
              </span>
              <p className="text-2xl font-bold text-warning">{totalPchPendentes}</p>
            </button>
          </div>
        </Card>

        {/* Seletor / Indicador de Escopo por Equipe (Etapa 04) */}
        <TeamContextSelector title="Escopo do Diretório" />

        {toast ? (
          <div className="rounded-xl border border-primary bg-primary-light p-3 text-xs font-bold text-primary">
            {toast}
          </div>
        ) : null}

        {/* ── Barra de busca e filtros ──────────────────────── */}
        <Card className="flex flex-col gap-4 py-4">
          <div className="relative">
            <Input
              placeholder="Buscar por nome, e-mail ou matrícula..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
              <SearchIcon />
            </div>
          </div>

          <div
            className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
              activeTeamScope === GLOBAL_SCOPE ? "lg:grid-cols-4" : "lg:grid-cols-3"
            }`}
          >
            {/* Filtro por Cargo / Perfil (RBAC) */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor="filter-cargo"
                className="text-[11px] font-bold uppercase tracking-wider text-text-secondary"
              >
                Perfil
              </label>
              <Select
                id="filter-cargo"
                placeholder=""
                value={cargoFilter}
                onChange={(e) => setCargoFilter(e.target.value)}
                options={[
                  { value: "todos", label: "Todos os perfis" },
                  ...CARGO_OPTIONS.map((c) => ({
                    value: c.value,
                    label: getCargoLabel(c.value),
                  })),
                ]}
              />
            </div>

            {/* Filtro por Equipe (exibido apenas na Visão Global do Admin) */}
            {activeTeamScope === GLOBAL_SCOPE && (
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="filter-equipe"
                  className="text-[11px] font-bold uppercase tracking-wider text-text-secondary"
                >
                  Equipe
                </label>
                <Select
                  id="filter-equipe"
                  placeholder=""
                  value={teamFilter}
                  onChange={(e) => setTeamFilter(e.target.value)}
                  options={filterTeamOptions.map((eq) => ({
                    value: eq,
                    label: eq === "todas" ? "Todas as equipes" : formatEquipeDisplayName(eq),
                  }))}
                />
              </div>
            )}

            {/* Filtro por Status */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor="filter-status"
                className="text-[11px] font-bold uppercase tracking-wider text-text-secondary"
              >
                Status
              </label>
              <Select
                id="filter-status"
                placeholder=""
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { value: "todos", label: "Todos os status" },
                  { value: "ativo", label: "Ativo" },
                  { value: "inativo", label: "Inativo" },
                ]}
              />
            </div>

            {/* Filtro por Envio da PCH do Semestre Ativo */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor="filter-pch"
                className="text-[11px] font-bold uppercase tracking-wider text-text-secondary"
              >
                PCH ({activeSemester})
              </label>
              <Select
                id="filter-pch"
                placeholder=""
                value={pchFilter}
                onChange={(e) => handleSelectPchFilter(e.target.value)}
                options={[
                  { value: "todos", label: "Todos" },
                  { value: "pendente", label: `⚠️ Sem envio (${totalPchPendentes})` },
                  { value: "em_dia", label: `✅ Em dia (${totalPchEmDia})` },
                ]}
              />
            </div>
          </div>

          {/* Chips de filtros ativos + Limpar filtros */}
          {(searchTerm.trim() !== "" ||
            cargoFilter !== "todos" ||
            (activeTeamScope === GLOBAL_SCOPE && teamFilter !== "todas") ||
            statusFilter !== "todos" ||
            pchFilter !== "todos") && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
              <span className="text-[11px] font-bold text-text-secondary">
                Filtros ativos:
              </span>

              {searchTerm.trim() !== "" && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="inline-flex items-center gap-1 rounded-full bg-primary-light px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary/15 cursor-pointer"
                >
                  Busca: &ldquo;{searchTerm.trim()}&rdquo; <span aria-hidden="true">×</span>
                </button>
              )}

              {cargoFilter !== "todos" && (
                <button
                  type="button"
                  onClick={() => setCargoFilter("todos")}
                  className="inline-flex items-center gap-1 rounded-full bg-primary-light px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary/15 cursor-pointer"
                >
                  Perfil: {getCargoLabel(cargoFilter)} <span aria-hidden="true">×</span>
                </button>
              )}

              {activeTeamScope === GLOBAL_SCOPE && teamFilter !== "todas" && (
                <button
                  type="button"
                  onClick={() => setTeamFilter("todas")}
                  className="inline-flex items-center gap-1 rounded-full bg-primary-light px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary/15 cursor-pointer"
                >
                  Equipe: {formatEquipeDisplayName(teamFilter)} <span aria-hidden="true">×</span>
                </button>
              )}

              {statusFilter !== "todos" && (
                <button
                  type="button"
                  onClick={() => setStatusFilter("todos")}
                  className="inline-flex items-center gap-1 rounded-full bg-primary-light px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary/15 cursor-pointer"
                >
                  Status: {statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)}{" "}
                  <span aria-hidden="true">×</span>
                </button>
              )}

              {pchFilter !== "todos" && (
                <button
                  type="button"
                  onClick={() => handleSelectPchFilter("todos")}
                  className="inline-flex items-center gap-1 rounded-full bg-warning-light px-2.5 py-1 text-[11px] font-bold text-text-primary hover:bg-warning/20 cursor-pointer"
                >
                  PCH: {pchFilter === "pendente" ? "Sem envio" : "Em dia"}{" "}
                  <span aria-hidden="true">×</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setCargoFilter("todos");
                  setTeamFilter("todas");
                  setStatusFilter("todos");
                  handleSelectPchFilter("todos");
                }}
                className="ml-auto text-[11px] font-bold text-error hover:underline cursor-pointer"
              >
                Limpar filtros
              </button>
            </div>
          )}
        </Card>

        {/* ── Grid de cards de usuários ─────────────────────── */}
        {loading ? (
          <p className="text-sm text-text-secondary animate-pulse text-center py-8">
            Carregando usuários e catálogo de cargos...
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredUsers.length > 0 ? (
              filteredUsers.map((u) => {
                const eligibilityBadge = getEligibilityBadgeInfo(
                  u.semestreIngresso,
                  activeSemester,
                  u.cargo
                );

                return (
                  <Card
                    key={u.id}
                    className={`flex flex-col justify-between gap-4 p-5 transition-all duration-200 ${u.status === "inativo" ? "opacity-60" : "hover:border-primary/40"
                      }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <Avatar initials={u.initials} size="md" />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div className="min-w-0">
                            <h3 className="font-bold text-text-primary text-base truncate">
                              {u.name}
                            </h3>
                            <p className="text-xs text-text-secondary truncate">
                              {u.email} • Matrícula: {u.matricula}
                            </p>
                          </div>

                          <Badge variant={CARGO_BADGE_VARIANT[u.cargo] ?? "primary"}>
                            {getCargoLabel(u.cargo)}
                          </Badge>
                        </div>

                        {/* Vínculos multi-cargo oficiais (exibindo nome amigável WolfByte / WolfBotz) */}
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {(u.cargosAtivos ?? []).length > 0
                            ? u.cargosAtivos.map((link) => (
                              <span
                                key={`${link.id}-${link.subequipe}`}
                                className="rounded-lg bg-primary-light/60 px-2.5 py-0.5 text-[11px] font-bold text-primary"
                              >
                                {formatEquipeDisplayName(link.equipe)} • {link.subequipe} — {link.nome}
                              </span>
                            ))
                            : (u.teams ?? []).map((team) => (
                              <span
                                key={team}
                                className="rounded-lg bg-surface-muted px-2.5 py-0.5 text-[11px] font-bold text-text-secondary"
                              >
                                {formatEquipeDisplayName(team)}
                              </span>
                            ))}
                        </div>

                        {/* Aptidão de Banca + Status de Envio da PCH + Acessibilidade */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {eligibilityBadge && (
                            <Badge variant={eligibilityBadge.variant} className="py-0.5 px-2.5 text-[10px]">
                              {eligibilityBadge.text}
                            </Badge>
                          )}
                          {u.cargo !== ROLES.TRAINEE && (
                            isUserPchSubmitted(u) ? (
                              <Badge variant="success" className="py-0.5 px-2.5 text-[10px]">
                                🗓️ PCH {activeSemester} ({u.pchTotalHoras}h livres)
                              </Badge>
                            ) : (
                              <Badge variant="warning" className="py-0.5 px-2.5 text-[10px]">
                                ⚠️ Sem envio de PCH ({activeSemester})
                              </Badge>
                            )
                          )}
                          {u.semestreIngresso && (
                            <span className="text-[10px] text-text-secondary font-semibold bg-surface-muted rounded-full px-2 py-0.5">
                              Ingresso: {u.semestreIngresso}
                            </span>
                          )}
                          {u.pcd && (
                            <span className="text-[10px] text-text-secondary font-semibold bg-surface-muted rounded-full px-2 py-0.5">
                              ♿ PCD
                            </span>
                          )}
                          {u.neurodivergente && u.neurodivergente !== "Não" && u.neurodivergente !== "nao" && (
                            <span className="text-[10px] text-text-secondary font-semibold bg-surface-muted rounded-full px-2 py-0.5">
                              🧠 {u.neurodivergente}
                            </span>
                          )}
                          {u.strikesCount > 0 && (
                            <Badge variant="error" className="py-0.5 px-2.5 text-[10px]">
                              ⚠️ {u.strikesCount} {u.strikesCount === 1 ? "strike" : "strikes"}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Rodapé do Card: Status + Ações (botões exibidos apenas para Admin) */}
                    <div className="flex items-center justify-between border-t border-border/60 pt-3">
                      <Badge variant={u.status === "inativo" ? "error" : "success"}>
                        {u.status === "inativo" ? "Inativo 🚫" : "Ativo ✅"}
                      </Badge>

                      {canManageUsers && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            className="text-xs py-1 px-3 min-h-0 text-primary font-bold"
                            onClick={() => handleOpenEditModal(u)}
                          >
                            ✏️ Editar
                          </Button>
                          <Button
                            variant="ghost"
                            className={`text-xs py-1 px-3 min-h-0 font-bold ${u.status === "ativo" ? "text-error" : "text-success"
                              }`}
                            onClick={() => handleToggleStatus(u.id)}
                          >
                            {u.status === "ativo" ? "🚫 Desativar" : "✅ Ativar"}
                          </Button>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })
            ) : (
              <Card className="col-span-full py-10 text-center text-text-secondary">
                <p className="text-base font-semibold">Nenhum usuário encontrado com esse filtro.</p>
                <p className="text-xs mt-1">Tente ajustar a busca ou os filtros acima.</p>
              </Card>
            )}
          </div>
        )}
      </div>

      {/* ── Modal de Edição de Usuário (exclusivo Admin) ── */}
      <Modal
        open={Boolean(canManageUsers && isModalOpen && editingUser)}
        title={editingUser ? `✏️ Editar: ${editingUser.name}` : ""}
        onClose={() => !isSaving && setIsModalOpen(false)}
        bodyClassName="pr-1"
      >
        {editingUser && (
          <form onSubmit={handleSaveUser} className="flex flex-col gap-5">
            <p className="text-xs text-text-secondary">
              Matrícula: <strong>{editingUser.matricula}</strong> • Semestre Global:{" "}
              <strong>{activeSemester}</strong>
            </p>

            {/* 1. Construtor Multi-Cargo conectado ao /config/cargos */}
            <div className="rounded-2xl border border-border bg-background/60 p-3.5 flex flex-col gap-3">
              <div>
                <span className="text-xs font-bold uppercase text-text-secondary">
                  Cargos no Ramo (/config/cargos — RAS & CS)
                </span>
                <p className="text-[11px] text-text-secondary mt-0.5">
                  Adicione um ou mais vínculos. O maior nível sugerirá o perfil de acesso automaticamente.
                </p>
              </div>

              {/* Lista dos cargos já atribuídos */}
              <div className="flex flex-wrap gap-1.5">
                {formCargosAtivos.length > 0 ? (
                  formCargosAtivos.map((link) => {
                    const isSingleCargo = formCargosAtivos.length === 1;
                    return (
                      <span
                        key={`${link.id}-${link.subequipe}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-primary-light px-3 py-1 text-xs font-bold text-primary"
                      >
                        {formatEquipeDisplayName(link.equipe)} • {link.subequipe} — {link.nome} ({link.nivelAcesso})
                        {isSingleCargo ? (
                          <span
                            className="ml-1 text-[11px] opacity-75"
                            title="Mínimo de 1 cargo: substitua pelo seletor abaixo ou adicione outro antes de remover"
                          >
                            🔒
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRemoveCargoLink(link.id)}
                            className="ml-1 rounded-full px-1 hover:bg-primary/20 cursor-pointer"
                            aria-label={`Remover ${link.nome}`}
                          >
                            ✕
                          </button>
                        )}
                      </span>
                    );
                  })
                ) : (
                  <span className="text-xs text-text-secondary italic">
                    Nenhum cargo do catálogo WolfByte/WolfBotz vinculado.
                  </span>
                )}
              </div>

              {formCargosAtivos.length === 1 && (
                <p className="text-[11px] text-text-secondary">
                  🔒 Usuário precisa manter ao menos 1 cargo ativo. Use{" "}
                  <strong>Substituir cargo atual</strong> ou adicione outro antes de remover este.
                </p>
              )}

              {/* Cascata: Equipe -> Subequipe -> Cargo -> Botão Adicionar */}
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  className="rounded-xl border border-border bg-white px-2.5 py-2 text-xs text-text-primary"
                  value={selectedEquipe}
                  onChange={(e) => {
                    setSelectedEquipe(e.target.value);
                    setSelectedSubequipe("");
                    setSelectedCargoId("");
                  }}
                >
                  <option value="">Equipe...</option>
                  {catalogoEquipes.map((eq) => (
                    <option key={eq.sigla} value={eq.sigla}>
                      {eq.sigla} — {eq.nome}
                    </option>
                  ))}
                </select>

                <select
                  className="rounded-xl border border-border bg-white px-2.5 py-2 text-xs text-text-primary"
                  value={selectedSubequipe}
                  disabled={!selectedEquipe}
                  onChange={(e) => {
                    setSelectedSubequipe(e.target.value);
                    setSelectedCargoId("");
                  }}
                >
                  <option value="">Todas subequipes</option>
                  {subequipesDisponiveis.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>

                <select
                  className="sm:col-span-2 rounded-xl border border-border bg-white px-2.5 py-2 text-xs text-text-primary"
                  value={selectedCargoId}
                  disabled={!selectedEquipe}
                  onChange={(e) => setSelectedCargoId(e.target.value)}
                >
                  <option value="">Escolha o cargo...</option>
                  {cargosDisponiveisNaSubequipe.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome} ({c.area}) [{c.nivelAcesso}]
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!selectedCargoId}
                  onClick={handleAddCargoLink}
                  className="min-h-[38px] flex-1 py-1.5 text-xs"
                >
                  {formCargosAtivos.length > 0
                    ? "+ Adicionar outro cargo"
                    : "+ Adicionar cargo ao usuário"}
                </Button>

                {formCargosAtivos.length === 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={!selectedCargoId}
                    onClick={handleReplaceSingleCargo}
                    className="min-h-[38px] border border-primary/30 bg-white py-1.5 text-xs font-bold text-primary hover:bg-primary-light/40"
                  >
                    🔄 Substituir cargo atual
                  </Button>
                )}
              </div>
            </div>

            {/* 2. Perfil de Acesso na Plataforma (Calculado Automaticamente) */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface-muted/40 px-3.5 py-2.5">
              <div>
                <span className="block text-xs font-bold uppercase text-text-secondary">
                  Perfil de Acesso na Plataforma
                </span>
                <p className="text-[11px] text-text-secondary mt-0.5">
                  Definido automaticamente pelo maior cargo atribuído acima.
                </p>
              </div>
              <Badge variant={CARGO_BADGE_VARIANT[formCargo] ?? "primary"}>
                {getCargoLabel(formCargo)}
              </Badge>
            </div>

            {/* 3. Semestre de Ingresso + Botão (?) + Prévia da Carência */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase text-text-secondary">
                  Semestre de Ingresso no Ramo (ex: 2026.2)
                </label>
                <button
                  type="button"
                  onClick={() => setIsCarenciaInfoOpen((prev) => !prev)}
                  aria-label="Como funciona a carência para avaliar?"
                  aria-expanded={isCarenciaInfoOpen}
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold transition-colors cursor-pointer ${isCarenciaInfoOpen
                      ? "border-primary bg-primary text-white"
                      : "border-border bg-white text-text-secondary hover:border-primary hover:text-primary"
                    }`}
                >
                  ?
                </button>
              </div>

              {/* Balão explicativo aberto ao clicar no (?) — renderizado em bloco para não cortar no modal */}
              {isCarenciaInfoOpen && (
                <div className="rounded-xl border border-primary/30 bg-primary-light/30 p-3 text-xs leading-relaxed text-text-secondary">
                  <p className="font-bold text-text-primary mb-1">
                    Como funciona a carência para banca avaliadora?
                  </p>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>
                      <strong>Membros comuns:</strong> precisam cumprir{" "}
                      <strong>1 semestre completo</strong> como membro após o ingresso
                      antes de avaliar (ex: entrou em <strong>2026.2</strong> → vivencia{" "}
                      <strong>2027.1</strong> → libera em <strong>2027.2</strong>).
                    </li>
                    <li>
                      <strong>Líder, Gestor e Admin:</strong> são{" "}
                      <strong>isentos da carência</strong> e possuem permissão direta
                      para avaliar por já exercerem cargos de liderança/gestão.
                    </li>
                  </ul>
                </div>
              )}

              <Input
                type="text"
                value={formSemestreIngresso}
                onChange={(e) => setFormSemestreIngresso(e.target.value)}
                placeholder="Ex: 2026.2 (deixe vazio se ainda for candidato)"
              />

              {(formCargo === ROLES.LIDER ||
                formCargo === ROLES.GESTOR ||
                formCargo === ROLES.ADMIN) && (
                  <p className="text-[11px] font-semibold text-success">
                    ✅ Perfil isento de carência: possui acesso direto às avaliações.
                  </p>
                )}

              {(formCargo === ROLES.MEMBRO || formCargo === ROLES.AVALIADOR) &&
                modalEligibility.reason === "tenure_met" && (
                  <p className="text-[11px] font-semibold text-success">
                    ✅ Apto para banca ({modalEligibility.semestersDiff} semestres no Ramo).
                  </p>
                )}

              {(formCargo === ROLES.MEMBRO || formCargo === ROLES.AVALIADOR) &&
                !modalEligibility.eligible && (
                  <div className="rounded-xl border border-warning/50 bg-warning-light/40 p-2.5 text-xs text-text-primary">
                    ⚠️ <strong>Aviso de Carência:</strong>{" "}
                    {modalEligibility.reason === "in_grace_period"
                      ? `Ingressou em ${formSemestreIngresso} — cumpre 1 semestre efetivo antes de liberar avaliação em ${modalEligibility.unlockSemester}.`
                      : "Informe o semestre de ingresso para calcular a liberação de avaliação (1 semestre efetivo)."}
                  </div>
                )}
            </div>

            {/* 4. Status, E-mail e Telefone */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold uppercase text-text-secondary">
                Status da Conta
              </label>
              <select
                className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-text-primary focus:border-primary focus:outline-none"
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value)}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase text-text-secondary">
                  E-mail
                </label>
                <Input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase text-text-secondary">
                  Telefone / WhatsApp
                </label>
                <Input
                  type="text"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="(00) 91234-5678"
                />
              </div>
            </div>

            {/* 5. Histórico de Strikes (exclusivo Admin pode remover se necessário) */}
            {(editingUser.strikes?.length ?? 0) > 0 && (
              <div className="flex flex-col gap-2 rounded-xl border border-error/40 bg-error-light/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase text-error">
                    ⚠️ Strikes de Avaliação ({editingUser.strikes.length})
                  </span>
                </div>
                <ul className="space-y-2">
                  {editingUser.strikes.map((st) => (
                    <li
                      key={st.id}
                      className="flex items-start justify-between gap-2 rounded-lg border border-error/20 bg-white p-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-text-primary">
                          {st.tipo === "entrevista" ? "Entrevista" : "Dinâmica"} • {st.titulo || "Sessão"}
                          {st.data ? ` (${st.data})` : ""}
                        </p>
                        <p className="text-text-secondary">{st.motivo}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm("Remover este strike do usuário?")) return;
                          try {
                            const updated = await removeEvaluatorStrike(editingUser.id, st.id);
                            setEditingUser((prev) =>
                              prev ? { ...prev, strikes: updated.strikes, strikesCount: updated.strikesCount } : prev
                            );
                            setUsers((prev) =>
                              prev.map((u) =>
                                u.id === editingUser.id
                                  ? { ...u, strikes: updated.strikes, strikesCount: updated.strikesCount }
                                  : u
                              )
                            );
                            showToast("✅ Strike removido do usuário.");
                          } catch (_err) {
                            setModalError("❌ Erro ao remover strike.");
                          }
                        }}
                        className="shrink-0 rounded-md border border-error/30 px-2 py-0.5 text-[10px] font-bold text-error hover:bg-error-light/40 cursor-pointer"
                      >
                        Remover
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {modalError && (
              <p className="rounded-xl border border-error/40 bg-error-light/30 p-2.5 text-xs font-semibold text-error">
                {modalError}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4">
              <Button
                type="button"
                variant="ghost"
                disabled={isSaving}
                onClick={() => setIsModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={isSaving}>
                {isSaving ? "Salvando..." : "💾 Salvar Alterações"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}