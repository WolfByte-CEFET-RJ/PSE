import { useState, useEffect } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";

export function CreateDynamicModal({ isOpen, onClose, onCreate }) {
  const [date, setDate] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFim, setHoraFim] = useState("");
  const [location, setLocation] = useState("");
  const [availableSeats, setAvailableSeats] = useState("10");
  const [liderBancaId, setLiderBancaId] = useState("");
  const [error, setError] = useState("");
  const [leaders, setLeaders] = useState([]);
  const [loadingLeaders, setLoadingLeaders] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const fetchLeaders = async () => {
      setLoadingLeaders(true);
      try {
        const snap = await getDocs(collection(db, "users"));
        const allUsers = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const validLeaders = allUsers.filter(u => u.cargo && u.cargo !== "trainee");
        setLeaders(validLeaders);
      } catch (err) {
        // console.error("Erro ao buscar líderes", err);
      } finally {
        setLoadingLeaders(false);
      }
    };
    fetchLeaders();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!date || !horaInicio || !horaFim || !location || !liderBancaId) {
      setError("Por favor, preencha todos os campos obrigatórios.");
      return;
    }

    setError("");
    const selectedLeader = leaders.find(l => l.id === liderBancaId);

    const [year, month, day] = date.split("-");
    const formattedDate = `${day}/${month}/${year}`;

    onCreate({
      date: formattedDate,
      time: `${horaInicio} - ${horaFim}`,
      horaInicio,
      horaFim,
      local: location,
      location,
      availableSeats: Number(availableSeats) || 10,
      maxVagas: Number(availableSeats) || 10,
      liderBancaId,
      liderBancaName: selectedLeader?.nome || selectedLeader?.name || 'Líder',
      evaluatorIds: [liderBancaId],
      inscritosCount: 0,
      status: "agendada",
      title: `Dinâmica ${formattedDate}`
    });

    // Limpa o formulário
    setDate("");
    setHoraInicio("");
    setHoraFim("");
    setLocation("");
    setLiderBancaId("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
      <div className="w-full max-w-lg rounded-3xl border border-white/80 bg-white p-6 shadow-2xl">

        {/* Cabeçalho do Modal */}
        <div className="flex items-center justify-between border-b border-border/60 pb-4">
          <div>
            <h2 className="text-xl font-bold text-text-primary">Criar Nova Dinâmica</h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Cadastre um novo dia e horário de avaliação para o PSE.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-text-secondary hover:bg-surface-muted hover:text-text-primary"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">

          {error ? (
            <div className="rounded-xl border border-danger/40 bg-danger-light p-3 text-xs font-bold text-danger">
              ⚠️ {error}
            </div>
          ) : null}

          {/* Data */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Data da Dinâmica *
            </label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          {/* Horário */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                Hora de Início *
              </label>
              <Input
                type="time"
                value={horaInicio}
                onChange={(e) => setHoraInicio(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                Hora de Término *
              </label>
              <Input
                type="time"
                value={horaFim}
                onChange={(e) => setHoraFim(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Local / Sala */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Local / Sala *
            </label>
            <Input
              placeholder="Ex: Sala 02 (Bloco A)"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
            />
          </div>

          {/* Limite de Vagas e Responsáveis */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                Limite de Vagas *
              </label>
              <Input
                type="number"
                value={availableSeats}
                onChange={(e) => setAvailableSeats(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                Líder da Dinâmica / Banca *
              </label>
              <select
                className="w-full rounded-xl border border-border/60 bg-white px-3 py-2 text-sm text-text-primary outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-50"
                value={liderBancaId}
                onChange={(e) => setLiderBancaId(e.target.value)}
                required
                disabled={loadingLeaders}
              >
                <option value="" disabled>{loadingLeaders ? "Carregando..." : "Selecione o Líder"}</option>
                {leaders.map(l => (
                  <option key={l.id} value={l.id}>{l.nome || l.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Botões */}
          <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary">
              ✨ Criar Sessão de Dinâmica
            </Button>
          </div>

        </form>

      </div>
    </div>
  );
}
