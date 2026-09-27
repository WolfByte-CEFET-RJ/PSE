import { useEffect, useState } from "react";
import { Button } from "../../../../components/ui/Button/Button";
import { Card } from "../../../../components/ui/Card/Card";
import { Input } from "../../../../components/ui/Input/Input";
import { Modal } from "../../../../components/ui/Modal/Modal";
import { createTraining, getTrainings } from "../../../../app/services/trainingService";
import { teamOptions } from "../../../auth/data/teams";
import { ManagementWorkspacePage } from "../components/ManagementWorkspacePage";

const teams = teamOptions.map((team) => team.label);

function TeamSelection({ label, value, onChange }) {
  return <div className="grid gap-2"><span className="text-xs font-bold uppercase tracking-wide text-text-muted">{label}</span><div className="flex flex-wrap gap-2">{teams.map((team) => <button key={team} type="button" onClick={() => onChange(value.includes(team) ? value.filter((item) => item !== team) : [...value, team])} className={`rounded-full px-3 py-2 text-sm font-semibold ${value.includes(team) ? "bg-primary text-white" : "bg-surface-muted text-text-secondary"}`}>{team}</button>)}</div></div>;
}

export function AdminTrainingFirestorePage() {
  const [trainings, setTrainings] = useState([]);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ title: "", responsible: [], audience: [] });
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const reset = () => setForm({ title: "", responsible: [], audience: [] });

  useEffect(() => {
    getTrainings().then(setTrainings).catch((loadError) => {
      // console.error("Não foi possível carregar as capacitações.", loadError);
      setError("Não foi possível carregar as capacitações.");
    });
  }, []);

  async function save(event) {
    event.preventDefault();
    if (!form.title.trim() || !form.responsible.length || !form.audience.length) return;
    setSaving(true);
    setError("");
    try {
      const training = await createTraining({ title: form.title, responsible: form.responsible.join(", "), audience: form.audience });
      setTrainings((items) => [...items, training].sort((left, right) => left.title.localeCompare(right.title, "pt-BR")));
      setOpen(false);
      reset();
    } catch (saveError) {
      // console.error("Não foi possível criar a capacitação.", saveError);
      setError("Não foi possível criar a capacitação. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return <ManagementWorkspacePage title="Capacitação" description="Defina o nome e as equipes envolvidas em cada capacitação."><Card className="flex flex-col gap-4 border-primary/20 bg-primary-light/20 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">Planejamento de turmas</p><h2 className="mt-1 font-headline text-2xl font-bold">Capacitações</h2><p className="mt-1 text-sm text-text-secondary">Defina a equipe responsável e o público que precisa assistir.</p></div><Button onClick={() => setOpen(true)}>+ Nova capacitação</Button></Card>{error ? <p className="text-sm text-error">{error}</p> : null}<section className="grid gap-4">{trainings.map((training) => <Card key={training.id} className="grid gap-4"><div><h3 className="font-headline text-xl font-bold">{training.title}</h3><p className="mt-2 text-sm text-text-secondary"><strong className="text-text-primary">Equipe responsável:</strong> {training.responsible}</p></div><div className="flex flex-wrap gap-2">{training.audience.map((team) => <span key={team} className="rounded-full bg-primary-light px-3 py-2 text-sm font-semibold text-primary">{team}</span>)}</div></Card>)}</section><Modal open={open} onClose={() => { setOpen(false); reset(); }} title="Nova capacitação" className="max-w-3xl px-6 py-6" footer={<div className="flex justify-end gap-3"><Button variant="ghost" onClick={() => { setOpen(false); reset(); }}>Cancelar</Button><Button type="submit" form="training-form" disabled={saving}>{saving ? "Criando..." : "Criar capacitação"}</Button></div>}><form id="training-form" onSubmit={save} className="grid gap-5"><label className="grid gap-1.5 text-xs font-bold uppercase tracking-wide text-text-muted">Nome da capacitação<Input required value={form.title} onChange={(event) => update("title", event.target.value)} placeholder="Ex.: Comunicação inclusiva" /></label><div className="grid gap-4 sm:grid-cols-2"><TeamSelection label="Equipe responsável" value={form.responsible} onChange={(value) => update("responsible", value)} /><TeamSelection label="Equipe que precisa assistir" value={form.audience} onChange={(value) => update("audience", value)} /></div></form></Modal></ManagementWorkspacePage>;
}
