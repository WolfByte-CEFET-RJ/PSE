import { useEffect, useState } from "react";
import { ManagementWorkspacePage } from "../components/ManagementWorkspacePage";
import { Card } from "../../../../components/ui/Card/Card";
import { Badge } from "../../../../components/ui/Badge/Badge";
import { Button } from "../../../../components/ui/Button/Button";
import { Input } from "../../../../components/ui/Input/Input";
import {
  DEFAULT_INTERVIEW_ROOM,
  MAX_INTERVIEWS_PER_ROOM_SLOT,
  getInterviewRooms,
  createInterviewRoom,
  updateInterviewRoom,
  deleteInterviewRoom,
} from "../../../../app/services/interviewService";

// DIDÁTICO: Página dedicada ao CRUD de Salas de Entrevista (/admin/salas).
// Separada da tela de Entrevistas para manter a gestão física do espaço centralizada no Painel Admin.
export function AdminRoomsPage() {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRoomId, setEditingRoomId] = useState(null);
  const [roomName, setRoomName] = useState("");
  const [roomNotes, setRoomNotes] = useState("");
  const [roomIsDefault, setRoomIsDefault] = useState(false);

  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  const loadRooms = async () => {
    setLoading(true);
    try {
      const data = await getInterviewRooms();
      setRooms(data);
    } catch (_err) {
      setError("Não foi possível carregar as salas cadastradas.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const resetForm = () => {
    setEditingRoomId(null);
    setRoomName("");
    setRoomNotes("");
    setRoomIsDefault(false);
    setIsFormOpen(false);
    setError("");
  };

  const handleOpenCreate = () => {
    setEditingRoomId(null);
    setRoomName("");
    setRoomNotes("");
    setRoomIsDefault(rooms.length === 0);
    setError("");
    setIsFormOpen(true);
  };

  const handleOpenEdit = (room) => {
    setEditingRoomId(room.id);
    setRoomName(room.name || "");
    setRoomNotes(room.notes || "");
    setRoomIsDefault(Boolean(room.isDefault));
    setError("");
    setIsFormOpen(true);
  };

  const handleSaveRoom = async (e) => {
    e.preventDefault();
    const cleanName = roomName.trim();
    if (!cleanName) {
      setError("Informe o nome da sala.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      // DIDÁTICO: Se esta sala foi marcada como padrão, desmarcamos as outras salas
      // para garantir que exista apenas 1 sala padrão ativa por vez.
      if (roomIsDefault) {
        const otherDefaults = rooms.filter(
          (r) => r.isDefault && r.id !== editingRoomId
        );
        await Promise.all(
          otherDefaults.map((r) => updateInterviewRoom(r.id, { isDefault: false }))
        );
      }

      if (editingRoomId) {
        await updateInterviewRoom(editingRoomId, {
          name: cleanName,
          notes: roomNotes.trim(),
          isDefault: Boolean(roomIsDefault),
        });
        showToast("✅ Sala atualizada com sucesso!");
      } else {
        await createInterviewRoom({
          name: cleanName,
          notes: roomNotes.trim(),
          isDefault: Boolean(roomIsDefault),
        });
        showToast("✅ Nova sala cadastrada com sucesso!");
      }

      await loadRooms();
      resetForm();
    } catch (_err) {
      setError("Erro ao salvar sala no banco de dados. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRoom = async (room) => {
    if (!window.confirm(`Deseja realmente excluir a sala "${room.name}"?`)) return;
    try {
      await deleteInterviewRoom(room.id);
      setRooms((prev) => prev.filter((r) => r.id !== room.id));
      showToast("🗑️ Sala removida com sucesso.");
    } catch (_err) {
      showToast("❌ Erro ao excluir sala. Tente novamente.");
    }
  };

  return (
    <ManagementWorkspacePage
      title="Salas do Ramo"
      description="Cadastre e gerencie as salas físicas utilizadas nas dinâmicas em grupo e entrevistas presenciais do PSE."
    >
      {/* Banner informativo + botão de criação */}
      <Card className="flex flex-col gap-4 border-primary/20 bg-primary-light/25 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-primary">
            Logística Presencial • Dinâmicas e Entrevistas
          </span>
          <h2 className="mt-1 font-headline text-2xl font-bold text-text-primary">
            Salas Cadastradas
          </h2>
          <p className="mt-1 text-xs text-text-secondary leading-relaxed">
            A sala padrão é <strong>{DEFAULT_INTERVIEW_ROOM}</strong>. Cada sala física aceita{" "}
            <strong>1 dinâmica em grupo</strong> ou até{" "}
            <strong>{MAX_INTERVIEWS_PER_ROOM_SLOT} entrevistas simultâneas</strong> no mesmo dia e horário
            (entrevistas online não usam limite de sala).
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          className="shrink-0"
          onClick={handleOpenCreate}
        >
          + Nova Sala
        </Button>
      </Card>

      {toast ? (
        <div
          role="status"
          className="rounded-xl border border-primary/30 bg-primary-light/40 p-3 text-xs font-bold text-primary"
        >
          {toast}
        </div>
      ) : null}

      {/* Formulário de criação / edição */}
      {isFormOpen ? (
        <Card className="border-primary/40 bg-primary-light/10 p-5">
          <form onSubmit={handleSaveRoom} className="flex flex-col gap-4">
            <div>
              <h3 className="text-base font-bold text-primary">
                {editingRoomId ? "Editar Sala" : "Nova Sala"}
              </h3>
              <p className="text-xs text-text-secondary mt-0.5">
                Informe um nome claro para que avaliadores e trainees reconheçam o local.
              </p>
            </div>

            {error ? (
              <div className="rounded-xl border border-error/40 bg-error-light p-3 text-xs font-bold text-error">
                ⚠️ {error}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-text-secondary">
                  Nome da Sala *
                </label>
                <Input
                  placeholder={`Ex: ${DEFAULT_INTERVIEW_ROOM}`}
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-text-secondary">
                  Observação / Bloco (opcional)
                </label>
                <Input
                  placeholder="Ex: Bloco E, 3º andar"
                  value={roomNotes}
                  onChange={(e) => setRoomNotes(e.target.value)}
                />
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-text-primary">
              <input
                type="checkbox"
                checked={roomIsDefault}
                onChange={(e) => setRoomIsDefault(e.target.checked)}
              />
              Definir como sala padrão do Ramo
            </label>

            <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-3">
              <Button type="button" variant="ghost" disabled={saving} onClick={resetForm}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Salvando..." : "💾 Salvar Sala"}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* Lista de salas */}
      {loading ? (
        <Card className="p-8 text-center">
          <p className="text-sm text-text-secondary animate-pulse">Carregando salas...</p>
        </Card>
      ) : rooms.length === 0 ? (
        <Card className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-bold text-text-primary">
                🏢 {DEFAULT_INTERVIEW_ROOM}
              </p>
              <Badge variant="info">Padrão Automática</Badge>
              <Badge variant="secondary">Até {MAX_INTERVIEWS_PER_ROOM_SLOT} entrevistas/horário</Badge>
            </div>
            <p className="mt-1 text-xs text-text-secondary">
              Nenhuma sala personalizada cadastrada ainda. O sistema utiliza esta sala padrão
              automaticamente até que você adicione novas salas.
            </p>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rooms.map((room) => (
            <Card key={room.id} className="flex flex-col justify-between gap-4 p-5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-text-primary">
                    🏢 {room.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {room.isDefault ? <Badge variant="success">Padrão</Badge> : null}
                    <Badge variant="info">
                      Até {MAX_INTERVIEWS_PER_ROOM_SLOT}/horário
                    </Badge>
                  </div>
                </div>
                {room.notes ? (
                  <p className="mt-1.5 text-xs text-text-secondary">{room.notes}</p>
                ) : (
                  <p className="mt-1.5 text-xs text-text-muted italic">
                    Sem observação adicional.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  className="text-xs !min-h-[34px] !py-1.5 !px-3"
                  onClick={() => handleOpenEdit(room)}
                >
                  ✏️ Editar
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="text-xs text-error !min-h-[34px] !py-1.5 !px-3 hover:bg-error-light/40"
                  onClick={() => handleDeleteRoom(room)}
                >
                  Excluir
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </ManagementWorkspacePage>
  );
}
