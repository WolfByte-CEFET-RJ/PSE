import { useEffect, useId, useState } from "react";
import { Button } from "../../../../components/ui/Button/Button";
import { Input } from "../../../../components/ui/Input/Input";
import { Modal } from "../../../../components/ui/Modal/Modal";
import { Select } from "../../../../components/ui/Select/Select";

const modalityOptions = [
  { label: "Online", value: "online" },
  { label: "Presencial", value: "presential" },
];

export function AgendaTrainingModal({ open = false, eventToEdit = null, trainingOptions = [], onClose, onSubmit }) {
  const formId = useId();
  const [trainingId, setTrainingId] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [modality, setModality] = useState("presential");
  const [locationOrLink, setLocationOrLink] = useState("");
  const [instructor, setInstructor] = useState("");

  function resetForm() {
    setTrainingId("");
    setDate("");
    setStartTime("");
    setModality("presential");
    setLocationOrLink("");
    setInstructor("");
  }

  useEffect(() => {
    if (!open) return;
    if (eventToEdit) {
      const isOnline = eventToEdit.modality === "online";
      setTrainingId(eventToEdit.trainingId ?? "");
      setDate(eventToEdit.dateKey ?? "");
      setStartTime(eventToEdit.startTime ?? "");
      setModality(isOnline ? "online" : "presential");
      setLocationOrLink(isOnline ? eventToEdit.meetingLink ?? "" : eventToEdit.room ?? "");
      setInstructor(eventToEdit.instructors?.join(", ") ?? "");
      return;
    }
    resetForm();
  }, [open, eventToEdit]);

  function handleSubmit(event) {
    event.preventDefault();
    const isOnline = modality === "online";
    const trainingName = trainingOptions.find((training) => training.value === trainingId)?.label ?? eventToEdit?.title;
    onSubmit?.({ trainingId, trainingName, date, startTime, trainingType: modality, room: isOnline ? "" : locationOrLink, meetingLink: isOnline ? locationOrLink : "", instructors: instructor.split(",").map((name) => name.trim()).filter(Boolean) });
    resetForm();
  }

  const hasTrainings = trainingOptions.length > 0;
  return <Modal open={open} title={eventToEdit ? "Editar compromisso" : "Novo compromisso"} onClose={() => { resetForm(); onClose?.(); }} position="bottom" className="max-w-2xl border-none bg-surface px-6 pt-6 pb-4 sm:rounded-[32px] sm:p-8" footer={<Button type="submit" form={formId} fullWidth disabled={!eventToEdit && !hasTrainings} className="rounded-[20px] text-lg">{eventToEdit ? "Salvar alterações" : "Agendar"}</Button>} footerClassName="bg-surface"><form id={formId} className="grid gap-5 pb-1" onSubmit={handleSubmit}><label className="grid gap-2"><span className="text-xs font-bold uppercase tracking-[0.04em] text-text-muted">Capacitação ou evento</span><Select required placeholder={hasTrainings ? "Selecione uma capacitação..." : "Nenhuma capacitação cadastrada"} value={trainingId} onChange={(event) => setTrainingId(event.target.value)} options={trainingOptions} disabled={!!eventToEdit || !hasTrainings} /></label>{!eventToEdit && !hasTrainings ? <p className="-mt-3 text-xs text-text-secondary">Crie uma capacitação na área administrativa antes de agendar um evento.</p> : null}<label className="grid gap-2"><span className="text-xs font-bold uppercase tracking-[0.04em] text-text-muted">Data</span><Input required type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label><label className="grid gap-2"><span className="text-xs font-bold uppercase tracking-[0.04em] text-text-muted">Horário</span><Input required type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label><label className="grid gap-2"><span className="text-xs font-bold uppercase tracking-[0.04em] text-text-muted">Modalidade</span><Select required placeholder="Selecione..." value={modality} onChange={(event) => setModality(event.target.value)} options={modalityOptions} /></label><label className="grid gap-2"><span className="text-xs font-bold uppercase tracking-[0.04em] text-text-muted">{modality === "online" ? "Link" : "Sala"}</span><Input required type={modality === "online" ? "url" : "text"} placeholder={modality === "online" ? "https://..." : "Ex.: Sala E-206"} value={locationOrLink} onChange={(event) => setLocationOrLink(event.target.value)} /></label><label className="grid gap-2"><span className="text-xs font-bold uppercase tracking-[0.04em] text-text-muted">Ministrante</span><Input required value={instructor} placeholder="Nome do ministrante" onChange={(event) => setInstructor(event.target.value)} /></label></form></Modal>;
}
