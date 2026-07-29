import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../../components/ui/Card/Card";
import { Badge } from "../../../../components/ui/Badge/Badge";
import { Button } from "../../../../components/ui/Button/Button";
import { Input } from "../../../../components/ui/Input/Input";
import { Select } from "../../../../components/ui/Select/Select";
import { IconButton } from "../../../../components/ui/IconButton/IconButton";
import { navigationItems } from "../../home/mocks/home.data";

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

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 text-text-secondary"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" strokeLinecap="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M12 5v14M5 12h14" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const spaceTypeOptions = [
  { label: "Sala de aula", value: "Sala de aula" },
  { label: "Laboratório", value: "Laboratório" },
  { label: "Auditório", value: "Auditório" },
  { label: "Sala de reuniões", value: "Sala de reuniões" },
  { label: "Outros", value: "Outros" },
];

const spaceTypeIcons = {
  "Sala de aula": "🏫",
  "Laboratório": "💻",
  "Auditório": "🏛️",
  "Sala de reuniões": "👥",
  "Outros": "📍",
};

const initialRooms = [
  { id: "r1", name: "Sala 02", type: "Sala de aula", block: "Bloco A" },
  { id: "r2", name: "Lab de IA & Web", type: "Laboratório", block: "Bloco A" },
  { id: "r3", name: "Auditório Principal", type: "Auditório", block: "Bloco B" },
  { id: "r4", name: "Sala de Reunião 01", type: "Sala de reuniões", block: "Bloco C" },
  { id: "r5", name: "Espaço Maker", type: "Outros", block: "Prédio Central" },
];

export function AdminRoomsPage() {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState(initialRooms);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTypeFilter, setSelectedTypeFilter] = useState("Todos");

  // Estados dos Modais
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("create"); // 'create' | 'edit'
  const [editingRoomId, setEditingRoomId] = useState(null);

  // Campos do formulário
  const [spaceName, setSpaceName] = useState("");
  const [spaceType, setSpaceType] = useState("Sala de aula");
  const [blockName, setBlockName] = useState("");

  // Modal de confirmação de exclusão
  const [deletingRoomId, setDeletingRoomId] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [toast, setToast] = useState("");

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  // Abrir Modal para Criar
  const handleOpenCreateModal = () => {
    setModalMode("create");
    setEditingRoomId(null);
    setSpaceName("");
    setSpaceType("Sala de aula");
    setBlockName("");
    setIsModalOpen(true);
  };

  // Abrir Modal para Editar
  const handleOpenEditModal = (room) => {
    setModalMode("edit");
    setEditingRoomId(room.id);
    setSpaceName(room.name);
    setSpaceType(room.type);
    setBlockName(room.block);
    setIsModalOpen(true);
  };

  // Salvar (Criar ou Editar)
  const handleSaveRoom = (e) => {
    e.preventDefault();
    if (!spaceName.trim() || !blockName.trim()) return;

    if (modalMode === "create") {
      const newRoom = {
        id: `r-${Date.now()}`,
        name: spaceName.trim(),
        type: spaceType,
        block: blockName.trim(),
      };
      setRooms((prev) => [newRoom, ...prev]);
      showToast(`✅ Espaço "${spaceName}" cadastrado com sucesso!`);
    } else {
      setRooms((prev) =>
        prev.map((r) =>
          r.id === editingRoomId
            ? { ...r, name: spaceName.trim(), type: spaceType, block: blockName.trim() }
            : r
        )
      );
      showToast(`✅ Espaço "${spaceName}" atualizado com sucesso!`);
    }

    setIsModalOpen(false);
  };

  // Abrir confirmação de exclusão
  const handleRequestDelete = (roomId) => {
    setDeletingRoomId(roomId);
    setIsDeleteModalOpen(true);
  };

  // Confirmar exclusão
  const handleConfirmDelete = () => {
    const targetRoom = rooms.find((r) => r.id === deletingRoomId);
    setRooms((prev) => prev.filter((r) => r.id !== deletingRoomId));
    showToast(`🗑️ Espaço "${targetRoom?.name}" removido com sucesso.`);
    setIsDeleteModalOpen(false);
    setDeletingRoomId(null);
  };

  // Filtro por busca e tipo
  const filteredRooms = rooms.filter((room) => {
    const matchesSearch =
      room.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      room.block.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType =
      selectedTypeFilter === "Todos" || room.type === selectedTypeFilter;

    return matchesSearch && matchesType;
  });

  const deletingRoom = rooms.find((r) => r.id === deletingRoomId);

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">
        
        {/* Cabeçalho com botão de Voltar */}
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
            <DashboardHeader title="Salas e Espaços Físicos" initials="RF" />
          </div>
        </div>

        {/* Banner com Total de Salas e Ação Rápida */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">Gestão de Ambientes • PSE 2026</span>
            <h2 className="text-2xl font-bold text-text-primary mt-1">Salas e Espaços Cadastrados</h2>
            <p className="text-xs text-text-secondary mt-0.5">Gerencie os ambientes disponíveis para Dinâmicas e Entrevistas.</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white px-5 py-2.5 shadow-sm border border-primary/20 text-center shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-widest text-text-secondary">Total</span>
              <p className="text-2xl font-headline font-bold text-primary">{rooms.length}</p>
            </div>
            <Button variant="primary" onClick={handleOpenCreateModal} className="text-xs shrink-0">
              + Nova Sala
            </Button>
          </div>
        </Card>

        {/* Toast Feedback */}
        {toast ? (
          <div className="rounded-xl border border-primary bg-primary-light p-3 text-xs font-bold text-primary animate-fade-in">
            {toast}
          </div>
        ) : null}

        {/* Busca e Filtro por Tipo */}
        <Card className="flex flex-col gap-3 py-4">
          <div className="relative">
            <Input
              placeholder="Buscar por nome do espaço ou bloco (ex: Sala 02, Bloco A)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
              <SearchIcon />
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <span className="text-xs font-bold text-text-secondary shrink-0">Tipo:</span>
            {["Todos", "Sala de aula", "Laboratório", "Auditório", "Sala de reuniões", "Outros"].map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedTypeFilter(type)}
                className={`
                  shrink-0 rounded-full px-3 py-1 text-xs font-bold transition-all duration-200
                  ${selectedTypeFilter === type
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                `}
              >
                {type}
              </button>
            ))}
          </div>
        </Card>

        {/* Grid de Cards de Salas */}
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          {filteredRooms.length > 0 ? (
            filteredRooms.map((room) => (
              <Card
                key={room.id}
                className="flex flex-col justify-between gap-4 p-5 hover:border-primary/40 transition-all duration-200"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-2xl">{spaceTypeIcons[room.type] || "📍"}</span>
                    <Badge variant="primary">{room.block}</Badge>
                  </div>

                  <h3 className="font-bold text-text-primary text-base mt-2">
                    {room.name}
                  </h3>
                  
                  <span className="inline-block mt-1 rounded-lg bg-surface-muted px-2.5 py-1 text-xs font-semibold text-text-secondary">
                    {room.type}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-3">
                  <Button
                    variant="ghost"
                    className="text-xs py-1 px-3 min-h-0 text-primary font-bold"
                    onClick={() => handleOpenEditModal(room)}
                  >
                    ✏️ Editar
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-xs py-1 px-3 min-h-0 text-error font-bold"
                    onClick={() => handleRequestDelete(room.id)}
                  >
                    🗑️ Excluir
                  </Button>
                </div>
              </Card>
            ))
          ) : (
            <Card className="col-span-full py-10 text-center text-text-secondary">
              <p className="text-base font-semibold">Nenhum espaço físico encontrado com este filtro.</p>
              <p className="text-xs mt-1">Clique no botão abaixo para cadastrar uma nova sala.</p>
              <Button variant="secondary" className="mt-4 text-xs" onClick={handleOpenCreateModal}>
                + Adicionar Sala
              </Button>
            </Card>
          )}
        </div>

      </div>

      {/* BOTÃO FLUTUANTE (FAB +) */}
      <button
        type="button"
        onClick={handleOpenCreateModal}
        className="fixed bottom-28 right-6 z-[250] flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white shadow-2xl hover:scale-105 transition-all duration-200 focus:outline-hidden"
        title="Cadastrar Novo Espaço Físico"
      >
        <PlusIcon />
      </button>

      {/* MODAL DE CADASTRAR / EDITAR SALA */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-2xl flex flex-col gap-4">
            
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="text-lg font-bold text-text-primary">
                {modalMode === "create" ? "➕ Cadastrar Novo Espaço Físico" : "✏️ Editar Espaço Físico"}
              </h3>
              <button
                type="button"
                className="text-text-secondary hover:text-text-primary text-lg font-bold"
                onClick={() => setIsModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveRoom} className="flex flex-col gap-4">
              
              {/* Tipo de Espaço Físico */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase text-text-secondary">
                  Tipo de Espaço Físico
                </label>
                <Select
                  options={spaceTypeOptions}
                  value={spaceType}
                  onChange={(e) => setSpaceType(e.target.value)}
                />
              </div>

              {/* Nome / Identificador do Espaço */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase text-text-secondary">
                  Nome / Identificador do Espaço
                </label>
                <Input
                  placeholder="Ex: Sala 02, Lab de IA & Web, Auditório..."
                  value={spaceName}
                  onChange={(e) => setSpaceName(e.target.value)}
                  required
                />
              </div>

              {/* Bloco / Edifício */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase text-text-secondary">
                  Bloco / Edifício
                </label>
                <Input
                  placeholder="Ex: Bloco A, Bloco B, Prédio Central..."
                  value={blockName}
                  onChange={(e) => setBlockName(e.target.value)}
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
                <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary">
                  {modalMode === "create" ? "💾 Cadastrar Espaço" : "💾 Salvar Alterações"}
                </Button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-2xl flex flex-col gap-4 text-center">
            
            <span className="text-4xl">🗑️</span>
            <h3 className="text-xl font-bold text-text-primary">Confirmar Exclusão?</h3>
            
            <p className="text-sm text-text-secondary">
              Tem certeza de que deseja excluir o espaço <strong className="text-primary">"{deletingRoom?.name}" ({deletingRoom?.block})</strong>?
            </p>

            <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
              <Button type="button" variant="ghost" onClick={() => setIsDeleteModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="button" variant="primary" className="bg-error hover:bg-error/90 border-error" onClick={handleConfirmDelete}>
                🗑️ Confirmar Exclusão
              </Button>
            </div>

          </div>
        </div>
      )}

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
