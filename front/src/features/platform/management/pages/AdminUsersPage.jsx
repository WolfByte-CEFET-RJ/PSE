// ============================================================
// AdminUsersPage.jsx
// Tela de Gestão de Usuários no Painel Admin (/admin/usuarios)
//
// O que ela faz:
//   - Mostra todos os usuários da plataforma em cards
//   - Permite buscar por nome, e-mail ou matrícula
//   - Permite filtrar por cargo (perfil do sistema)
//   - Permite editar: cargo, equipes, status e dados básicos
//   - Suporta múltiplas equipes por usuário (até 3 ou mais)
//   - Permite ativar / desativar um usuário
// ============================================================

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, getDocs, doc, updateDoc } from "firebase/firestore";
import { db } from "../../../../app/services/firebase";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../../components/ui/Card/Card";
import { Badge } from "../../../../components/ui/Badge/Badge";
import { Button } from "../../../../components/ui/Button/Button";
import { Input } from "../../../../components/ui/Input/Input";
import { Avatar } from "../../../../components/ui/Avatar/Avatar";
import { IconButton } from "../../../../components/ui/IconButton/IconButton";
import { navigationItems } from "../../../../app/config/navigation";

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

// ─── Dados de referência ────────────────────────────────────

// Cargo / Perfil no sistema (RBAC)
// Cada cargo define o que o usuário pode fazer na plataforma
const CARGO_OPTIONS = [
  { value: "trainee",  label: "Trainee / Candidato" },
  { value: "avaliador", label: "Avaliador" },
  { value: "membro",  label: "Membro do Ramo" },
  { value: "gestor",  label: "Gestor Operacional" },
  { value: "admin",   label: "Administrador Geral" },
];

// Visual de cada cargo: cor do badge
const CARGO_BADGE_VARIANT = {
  trainee:  "info",
  avaliador: "warning",
  membro:   "primary",
  gestor:   "success",
  admin:    "danger",
};

// Status da conta do usuário
const STATUS_OPTIONS = [
  { value: "ativo",    label: "Ativo" },
  { value: "pendente", label: "Pendente no PSE" },
  { value: "inativo",  label: "Inativo" },
];

// Todas as equipes disponíveis no ramo
// Um membro pode participar de até 3 ou mais equipes simultaneamente
const EQUIPES = [
  "WolfByte (IA & Web)",
  "WolfBotz (Robótica)",
  "RocketWolf (Aeroespacial)",
  "FótonWolf (Optoeletrônica)",
  "SocialWolf (Impacto Social)",
  "WIE",
  "Gestão Operacional",
];

// ─── Componente Principal ────────────────────────────────────

export function AdminUsersPage() {
  const navigate = useNavigate();

  // Lista de usuários — carregada do Firestore
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Carregar usuários reais do Firestore
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const snap = await getDocs(collection(db, 'users'));
        const data = snap.docs.map(d => {
          const u = d.data();
          const nome = u.nome ?? 'Sem nome';
          const initials = nome.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
          return {
            id: d.id,
            name: nome,
            email: u.email ?? '---',
            matricula: u.matricula ?? '---',
            phone: u.telefone ?? '---',
            initials,
            cargo: u.cargo ?? 'trainee',
            teams: u.equipes ?? [],
            status: u.status ?? 'ativo',
            pcd: u.pcd ?? false,
            neurodivergente: u.neurodivergente ?? 'Não',
          };
        });
        setUsers(data);
      } catch (err) {
        // console.error('[AdminUsers] Erro ao carregar usuários:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchUsers();
  }, []);

  // Estado de busca e filtros da listagem
  const [searchTerm, setSearchTerm] = useState("");
  const [cargoFilter, setCargoFilter] = useState("todos");
  const [statusFilter, setStatusFilter] = useState("todos");


  // Controle do Modal de Edição (aberto/fechado)
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Usuário que está sendo editado (null = nenhum)
  const [editingUser, setEditingUser] = useState(null);

  // Campos do formulário de edição
  const [formCargo, setFormCargo] = useState("");
  const [formTeams, setFormTeams] = useState([]);    // Array de equipes selecionadas
  const [formStatus, setFormStatus] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPhone, setFormPhone] = useState("");

  // Mensagem de confirmação exibida após salvar
  const [toast, setToast] = useState("");

  // ─ Exibe mensagem de feedback por 3 segundos ─────────────
  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  // ─ Abre o modal de edição com os dados do usuário ────────
  const handleOpenEditModal = (user) => {
    setEditingUser(user);
    setFormCargo(user.cargo);
    setFormTeams([...user.teams]); // cria uma cópia do array
    setFormStatus(user.status);
    setFormEmail(user.email);
    setFormPhone(user.phone);
    setIsModalOpen(true);
  };

  // ─ Salva as alterações feitas no usuário ─────────────────
  const handleSaveUser = async (e) => {
    e.preventDefault();

    try {
      const userRef = doc(db, 'users', editingUser.id);
      await updateDoc(userRef, {
        cargo: formCargo,
        teams: formTeams,
        status: formStatus,
        email: formEmail,
        telefone: formPhone // No Firestore o campo se chama telefone
      });

      // Atualiza o usuário na lista com os novos valores
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editingUser.id
            ? { ...u, cargo: formCargo, teams: formTeams, status: formStatus, email: formEmail, phone: formPhone }
            : u
        )
      );

      showToast(`✅ Usuário "${editingUser.name}" atualizado com sucesso!`);
      setIsModalOpen(false);
    } catch (err) {
      // console.error('[AdminUsersPage] Erro ao salvar usuário:', err);
      showToast('❌ Erro ao salvar alterações.');
    }
  };

  // ─ Ativa / Desativa o usuário com 1 clique ───────────────
  const handleToggleStatus = async (userId) => {
    try {
      const userToToggle = users.find(u => u.id === userId);
      if (!userToToggle) return;
      const novoStatus = userToToggle.status === "ativo" ? "inativo" : "ativo";

      const userRef = doc(db, 'users', userId);
      await updateDoc(userRef, { status: novoStatus });

      setUsers((prev) =>
        prev.map((u) => {
          if (u.id !== userId) return u;
          return { ...u, status: novoStatus };
        })
      );
      showToast(`${novoStatus === "ativo" ? "✅" : "🚫"} Usuário ${novoStatus === "ativo" ? "ativado" : "desativado"}.`);
    } catch (err) {
      // console.error('[AdminUsersPage] Erro ao alterar status do usuário:', err);
      showToast('❌ Erro ao alterar status.');
    }
  };

  // ─ Marca / Desmarca uma equipe no formulário ──────────────
  // Ao clicar numa equipe no modal, ela entra ou sai do array
  const handleToggleTeam = (team) => {
    setFormTeams((prev) =>
      prev.includes(team)
        ? prev.filter((t) => t !== team)   // remove se já estava
        : [...prev, team]                  // adiciona se não estava
    );
  };

  // ─ Filtragem da lista de usuários ────────────────────────
  const filteredUsers = users.filter((user) => {
    const matchesSearch =
      user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.matricula.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesCargo = cargoFilter === "todos" || user.cargo === cargoFilter;
    const matchesStatus = statusFilter === "todos" || user.status === statusFilter;

    return matchesSearch && matchesCargo && matchesStatus;
  });

  // ─ Métricas rápidas para o banner ────────────────────────
  const totalAtivos = users.filter((u) => u.status === "ativo").length;
  const totalTrainees = users.filter((u) => u.cargo === "trainee").length;

  // ─ Nome amigável de um cargo ─────────────────────────────
  const getCargoLabel = (cargo) =>
    CARGO_OPTIONS.find((c) => c.value === cargo)?.label ?? cargo;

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
            <DashboardHeader title="Gestão de Usuários" initials="RF" />
          </div>
        </div>

        {/* ── Banner com métricas rápidas ───────────────────── */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              Diretório de Pessoas • PSE 2026
            </span>
            <h2 className="text-2xl font-bold text-text-primary mt-1">
              Usuários da Plataforma
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Gerencie perfis, equipes e permissões de todos os membros e candidatos.
            </p>
          </div>

          {/* Três contadores de métricas */}
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-primary/20 text-center">
              <span className="text-[10px] font-bold uppercase tracking-widest text-text-secondary">Total</span>
              <p className="text-2xl font-bold text-primary">{users.length}</p>
            </div>
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-success/20 text-center">
              <span className="text-[10px] font-bold uppercase tracking-widest text-text-secondary">Ativos</span>
              <p className="text-2xl font-bold text-success">{totalAtivos}</p>
            </div>
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-info/20 text-center">
              <span className="text-[10px] font-bold uppercase tracking-widest text-text-secondary">Trainees</span>
              <p className="text-2xl font-bold text-info">{totalTrainees}</p>
            </div>
          </div>
        </Card>

        {/* ── Toast de feedback ─────────────────────────────── */}
        {toast ? (
          <div className="rounded-xl border border-primary bg-primary-light p-3 text-xs font-bold text-primary">
            {toast}
          </div>
        ) : null}

        {/* ── Barra de busca e filtros ──────────────────────── */}
        <Card className="flex flex-col gap-3 py-4">

          {/* Campo de busca por texto */}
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

          {/* Filtro por Cargo */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <span className="text-xs font-bold text-text-secondary shrink-0">Cargo:</span>
            {["todos", ...CARGO_OPTIONS.map((c) => c.value)].map((cargo) => (
              <button
                key={cargo}
                type="button"
                onClick={() => setCargoFilter(cargo)}
                className={`
                  shrink-0 rounded-full px-3 py-1 text-xs font-bold transition-all duration-200
                  ${cargoFilter === cargo
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60"}
                `}
              >
                {cargo === "todos" ? "Todos" : getCargoLabel(cargo)}
              </button>
            ))}
          </div>

          {/* Filtro por Status */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <span className="text-xs font-bold text-text-secondary shrink-0">Status:</span>
            {["todos", "ativo", "pendente", "inativo"].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`
                  shrink-0 rounded-full px-3 py-1 text-xs font-bold transition-all duration-200
                  ${statusFilter === s
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60"}
                `}
              >
                {s === "todos" ? "Todos" : s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        </Card>

        {/* ── Grid de cards de usuários ─────────────────────── */}
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredUsers.length > 0 ? (
            filteredUsers.map((user) => (
              <Card
                key={user.id}
                className={`
                  flex flex-col justify-between gap-4 p-5 transition-all duration-200
                  ${user.status === "inativo" ? "opacity-60" : "hover:border-primary/40"}
                `}
              >
                {/* Linha superior: Avatar + Nome + Cargo */}
                <div className="flex items-start gap-3.5">
                  <Avatar initials={user.initials} size="md" />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="min-w-0">
                        <h3 className="font-bold text-text-primary text-base truncate">
                          {user.name}
                        </h3>
                        <p className="text-xs text-text-secondary truncate">
                          {user.email} • Matrícula: {user.matricula}
                        </p>
                      </div>

                      {/* Badge do Cargo (RBAC) */}
                      <Badge variant={CARGO_BADGE_VARIANT[user.cargo] ?? "primary"}>
                        {getCargoLabel(user.cargo)}
                      </Badge>
                    </div>

                    {/* Equipes do membro — múltiplos badges side by side */}
                    {/* Um membro pode ter até 3 ou mais equipes simultâneas */}
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {user.teams.map((team) => (
                        <span
                          key={team}
                          className="rounded-lg bg-primary-light/60 px-2.5 py-0.5 text-[11px] font-bold text-primary"
                        >
                          {team}
                        </span>
                      ))}
                    </div>

                    {/* Indicadores de Acessibilidade (discretos, só se houver) */}
                    <div className="mt-1.5 flex items-center gap-2">
                      {user.pcd && (
                        <span className="text-[10px] text-text-secondary font-semibold bg-surface-muted rounded-full px-2 py-0.5">
                          ♿ PCD
                        </span>
                      )}
                      {user.neurodivergente && user.neurodivergente !== "Não" && (
                        <span className="text-[10px] text-text-secondary font-semibold bg-surface-muted rounded-full px-2 py-0.5">
                          🧠 {user.neurodivergente}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Linha inferior: Status + Ações */}
                <div className="flex items-center justify-between border-t border-border/60 pt-3">
                  {/* Badge de Status */}
                  <Badge
                    variant={
                      user.status === "ativo"
                        ? "success"
                        : user.status === "pendente"
                        ? "warning"
                        : "danger"
                    }
                  >
                    {user.status === "ativo"
                      ? "Ativo ✅"
                      : user.status === "pendente"
                      ? "Pendente ⏳"
                      : "Inativo 🚫"}
                  </Badge>

                  {/* Botões de ação */}
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      className="text-xs py-1 px-3 min-h-0 text-primary font-bold"
                      onClick={() => handleOpenEditModal(user)}
                    >
                      ✏️ Editar
                    </Button>
                    <Button
                      variant="ghost"
                      className={`text-xs py-1 px-3 min-h-0 font-bold ${
                        user.status === "ativo" ? "text-error" : "text-success"
                      }`}
                      onClick={() => handleToggleStatus(user.id)}
                    >
                      {user.status === "ativo" ? "🚫 Desativar" : "✅ Ativar"}
                    </Button>
                  </div>
                </div>
              </Card>
            ))
          ) : (
            // Estado vazio — nenhum resultado encontrado
            <Card className="col-span-full py-10 text-center text-text-secondary">
              <p className="text-base font-semibold">Nenhum usuário encontrado com esse filtro.</p>
              <p className="text-xs mt-1">Tente ajustar a busca ou os filtros acima.</p>
            </Card>
          )}
        </div>

      </div>

      {/* ── Modal de Edição de Usuário ────────────────────────
          Aparece ao clicar em "✏️ Editar" em qualquer card.
          O Admin pode editar: cargo, equipes, status, e-mail e telefone.
          Matrícula e nome não são editáveis pelo Admin (dado institucional).
      ─────────────────────────────────────────────────────── */}
      {isModalOpen && editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg rounded-3xl border border-white/80 bg-white p-6 shadow-2xl flex flex-col gap-4 my-auto">

            {/* Cabeçalho do Modal */}
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <div>
                <h3 className="text-lg font-bold text-text-primary">
                  ✏️ Editar Usuário
                </h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  {editingUser.name} • Matrícula: {editingUser.matricula}
                </p>
              </div>
              <button
                type="button"
                className="text-text-secondary hover:text-text-primary text-lg font-bold"
                onClick={() => setIsModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="flex flex-col gap-5">

              {/* Campo: Cargo / Perfil no sistema */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase text-text-secondary">
                  Cargo / Perfil no Sistema
                </label>
                <select
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-text-primary focus:border-primary focus:outline-none"
                  value={formCargo}
                  onChange={(e) => setFormCargo(e.target.value)}
                >
                  {CARGO_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-text-secondary">
                  Isso define as permissões de acesso do usuário na plataforma.
                </p>
              </div>

              {/* Campo: Equipes — Checkboxes para múltipla seleção */}
              {/* Um membro pode estar em até 3 ou mais equipes ao mesmo tempo */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase text-text-secondary">
                  Equipes ({formTeams.length} selecionada{formTeams.length !== 1 ? "s" : ""})
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {EQUIPES.map((team) => {
                    const isSelected = formTeams.includes(team);
                    return (
                      <button
                        key={team}
                        type="button"
                        onClick={() => handleToggleTeam(team)}
                        className={`
                          rounded-xl border px-3 py-2 text-xs font-bold text-left transition-all duration-200
                          ${isSelected
                            ? "border-primary bg-primary-light/60 text-primary"
                            : "border-border bg-background text-text-secondary hover:border-primary/40"}
                        `}
                      >
                        {isSelected ? "✓ " : ""}{team}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Campo: Status da conta */}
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

              {/* Campo: E-mail (correção de dado cadastral) */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase text-text-secondary">
                  E-mail de Contato
                </label>
                <Input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="email@exemplo.com"
                  required
                />
              </div>

              {/* Campo: Telefone (correção de dado cadastral) */}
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

              {/* Botões de ação do modal */}
              <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-1">
                <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary">
                  💾 Salvar Alterações
                </Button>
              </div>

            </form>
          </div>
        </div>
      )}

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
