import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../../../components/ui/Button/Button";
import { Input } from "../../../../components/ui/Input/Input";
import { Modal } from "../../../../components/ui/Modal/Modal";
import { RemovableChip } from "../../../../components/ui/RemovableChip/RemovableChip";
import { Select } from "../../../../components/ui/Select/Select";

const trainingTypeOptions = [
  { label: "Presencial", value: "presential" },
  { label: "Online (Ao vivo)", value: "online" },
  { label: "Gravada (Assincrona)", value: "recorded" },
];

const trainingOptions = [
  "Analise de dados com Pandas",
  "Apresentacao Canva",
  "Apresentacao Pessoal",
  "Arte e Som",
  "Comunicacao Eficaz",
  "Criacao de Planilhas",
];

const instructorOptions = [
  "Alessandro Silva De Souza",
  "Alice Nascimento de Souza",
  "Allan Magar Teixeira",
  "Alana Veras Marins Rosa",
  "Alexandre Miguel Schramm Galvao Valadares",
];

const roomOptions = [
  { label: "E-206 (LAFOT)", value: "E-206 (LAFOT)" },
  { label: "E-209 - Lab", value: "E-209 - Lab" },
  { label: "E-210 - Lab", value: "E-210 - Lab" },
  { label: "E-211 - Lab", value: "E-211 - Lab" },
  { label: "E-212 - Lab", value: "E-212 - Lab" },
  { label: "E-213 - Sala do Ramo", value: "E-213 - Sala do Ramo" },
  { label: "E-301", value: "E-301" },
  { label: "E-309", value: "E-309" },
  { label: "E-311", value: "E-311" },
  { label: "E-322", value: "E-322" },
];

function FieldLabel({ children, hint }) {
  return (
    <div className="grid gap-1">
      <label className="block text-xs font-bold uppercase tracking-[0.04em] text-text-muted">
        {children}
      </label>
      {hint ? <p className="text-sm text-text-secondary">{hint}</p> : null}
    </div>
  );
}

function FormSection({ title, description, children }) {
  return (
    <section className="grid gap-3 rounded-[24px] border border-border/70 bg-background/60 p-4 sm:p-5">
      <div>
        <h3 className="font-headline text-lg font-bold text-text-primary">{title}</h3>
        {description ? (
          <p className="mt-1 text-sm text-text-secondary">{description}</p>
        ) : null}
      </div>
      <div className="grid gap-4">{children}</div>
    </section>
  );
}

function SuggestionDropdown({
  items,
  onSelect,
  activeIndex,
  onHoverItem,
  emptyMessage = "Nenhum resultado encontrado.",
}) {
  return (
    <div className="absolute left-0 right-0 top-full z-[450] mt-2 overflow-hidden rounded-[24px] border border-border bg-surface shadow-[0_18px_40px_rgba(15,23,42,0.12)]">
      {items.length > 0 ? (
        <div className="max-h-64 overflow-y-auto py-1">
          {items.map((item, index) => {
            const isActive = activeIndex === index;

            return (
              <button
                key={item}
                type="button"
                onClick={() => onSelect(item)}
                onMouseEnter={() => onHoverItem(index)}
                className={`flex w-full items-center px-4 py-3 text-left text-base transition-colors duration-150 ${
                  isActive
                    ? "bg-primary-light text-primary"
                    : "text-text-primary hover:bg-background"
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="px-4 py-4 text-sm text-text-secondary">{emptyMessage}</div>
      )}
    </div>
  );
}

function moveActiveIndex(currentIndex, key, itemsLength) {
  if (itemsLength === 0) {
    return -1;
  }

  if (key === "ArrowDown") {
    return currentIndex < itemsLength - 1 ? currentIndex + 1 : 0;
  }

  if (key === "ArrowUp") {
    return currentIndex > 0 ? currentIndex - 1 : itemsLength - 1;
  }

  return currentIndex;
}

export function AgendaTrainingModal({
  open = false,
  eventToEdit = null,
  onClose,
  onSubmit,
}) {
  const formId = useId();
  const trainingFieldRef = useRef(null);
  const instructorFieldRef = useRef(null);

  const [trainingName, setTrainingName] = useState("");
  const [showTrainingSuggestions, setShowTrainingSuggestions] = useState(false);
  const [activeTrainingIndex, setActiveTrainingIndex] = useState(-1);
  const [date, setDate] = useState("");
  const [trainingType, setTrainingType] = useState("presential");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("23:59");
  const [room, setRoom] = useState("");
  const [meetingLink, setMeetingLink] = useState("");
  const [videoLink, setVideoLink] = useState("");
  const [instructorQuery, setInstructorQuery] = useState("");
  const [selectedInstructors, setSelectedInstructors] = useState([]);
  const [showInstructorSuggestions, setShowInstructorSuggestions] = useState(false);
  const [activeInstructorIndex, setActiveInstructorIndex] = useState(-1);

  const filteredTrainingOptions = trainingOptions.filter((item) =>
    item.toLowerCase().includes(trainingName.toLowerCase()),
  );

  const filteredInstructorOptions = instructorOptions.filter((item) => {
    const matchesQuery = item.toLowerCase().includes(instructorQuery.toLowerCase());
    return matchesQuery && !selectedInstructors.includes(item);
  });

  function resetForm() {
    setTrainingName("");
    setShowTrainingSuggestions(false);
    setActiveTrainingIndex(-1);
    setDate("");
    setTrainingType("presential");
    setStartTime("");
    setEndTime("23:59");
    setRoom("");
    setMeetingLink("");
    setVideoLink("");
    setInstructorQuery("");
    setSelectedInstructors([]);
    setShowInstructorSuggestions(false);
    setActiveInstructorIndex(-1);
  }

  // Preenche o formulário se estiver em modo de edição
  useEffect(() => {
    if (open && eventToEdit) {
      setTrainingName(eventToEdit.title ?? "");
      setDate(eventToEdit.dateKey ?? "");
      setTrainingType(eventToEdit.modality ?? "presential");
      setStartTime(eventToEdit.startTime ?? "");
      setEndTime(eventToEdit.endTime ?? "23:59");
      setRoom(eventToEdit.room ?? "");
      setMeetingLink(eventToEdit.meetingLink ?? "");
      setVideoLink(eventToEdit.videoLink ?? "");
      setSelectedInstructors(eventToEdit.instructors ?? []);
    } else if (open && !eventToEdit) {
      resetForm();
    }
  }, [open, eventToEdit]);

  useEffect(() => {
    if (!open) {
      setShowTrainingSuggestions(false);
      setShowInstructorSuggestions(false);
      setActiveTrainingIndex(-1);
      setActiveInstructorIndex(-1);
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (
        trainingFieldRef.current &&
        !trainingFieldRef.current.contains(event.target)
      ) {
        setShowTrainingSuggestions(false);
        setActiveTrainingIndex(-1);
      }

      if (
        instructorFieldRef.current &&
        !instructorFieldRef.current.contains(event.target)
      ) {
        setShowInstructorSuggestions(false);
        setActiveInstructorIndex(-1);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setShowTrainingSuggestions(false);
        setShowInstructorSuggestions(false);
        setActiveTrainingIndex(-1);
        setActiveInstructorIndex(-1);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  function handleSelectTraining(value) {
    setTrainingName(value);
    setShowTrainingSuggestions(false);
    setActiveTrainingIndex(-1);
  }

  function handleSelectInstructor(value) {
    setSelectedInstructors((items) => [...items, value]);
    setInstructorQuery("");
    setShowInstructorSuggestions(false);
    setActiveInstructorIndex(-1);
  }

  function handleRemoveInstructor(value) {
    setSelectedInstructors((items) => items.filter((item) => item !== value));
  }

  function handleClose() {
    resetForm();
    onClose?.();
  }

  function handleSubmit(event) {
    event.preventDefault();

    const payload = {
      trainingName,
      date,
      trainingType,
      startTime,
      endTime,
      room,
      meetingLink,
      videoLink,
      instructors: selectedInstructors,
    };

    if (onSubmit) {
      onSubmit(payload);
    } else {
      console.log("Agendar treinamento", payload);
    }

    resetForm();
  }

  function handleTrainingKeyDown(event) {
    if (!showTrainingSuggestions && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      setShowTrainingSuggestions(true);
      setActiveTrainingIndex(0);
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActiveTrainingIndex((currentIndex) =>
        moveActiveIndex(currentIndex, event.key, filteredTrainingOptions.length),
      );
      return;
    }

    if (event.key === "Enter" && showTrainingSuggestions && activeTrainingIndex >= 0) {
      event.preventDefault();
      handleSelectTraining(filteredTrainingOptions[activeTrainingIndex]);
    }
  }

  function handleInstructorKeyDown(event) {
    if (!showInstructorSuggestions && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      setShowInstructorSuggestions(true);
      setActiveInstructorIndex(0);
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActiveInstructorIndex((currentIndex) =>
        moveActiveIndex(currentIndex, event.key, filteredInstructorOptions.length),
      );
      return;
    }

    if (event.key === "Enter" && showInstructorSuggestions && activeInstructorIndex >= 0) {
      event.preventDefault();
      handleSelectInstructor(filteredInstructorOptions[activeInstructorIndex]);
    }
  }

  const isPresential = trainingType === "presential";
  const isOnline = trainingType === "online";
  const isRecorded = trainingType === "recorded";

  return (
    <Modal
      open={open}
      title={eventToEdit ? "Editar Compromisso" : "Agendar Treinamento / Reunião"}
      onClose={handleClose}
      position="bottom"
      className="max-w-2xl border-none bg-surface px-6 pt-6 pb-4 sm:rounded-[32px] sm:p-8"
      footer={
        <Button
          type="submit"
          form={formId}
          fullWidth
          className="rounded-[20px] text-lg shadow-[0_16px_34px_rgba(0,98,155,0.20)]"
        >
          {eventToEdit ? "Salvar Alterações" : "Agendar"}
        </Button>
      }
      footerClassName="bg-surface"
    >
      <form id={formId} className="grid gap-5 pb-1" onSubmit={handleSubmit}>
        <FormSection
          title="Detalhes do treinamento"
          description="Defina o tema, data e formato da atividade."
        >
          <div ref={trainingFieldRef} className="relative grid gap-2">
            <FieldLabel hint="Busque um treinamento existente ou digite o nome desejado.">
              Treinamento
            </FieldLabel>
            <Input
              placeholder="Buscar treinamento..."
              value={trainingName}
              onChange={(event) => {
                setTrainingName(event.target.value);
                setShowTrainingSuggestions(true);
                setActiveTrainingIndex(0);
              }}
              onFocus={() => {
                setShowTrainingSuggestions(true);
                setActiveTrainingIndex(filteredTrainingOptions.length > 0 ? 0 : -1);
              }}
              onKeyDown={handleTrainingKeyDown}
              className={showTrainingSuggestions ? "border-primary ring-4 ring-primary/10" : ""}
            />
            {showTrainingSuggestions ? (
              <SuggestionDropdown
                items={filteredTrainingOptions}
                onSelect={handleSelectTraining}
                activeIndex={activeTrainingIndex}
                onHoverItem={setActiveTrainingIndex}
                emptyMessage="Nenhum treinamento corresponde a essa busca."
              />
            ) : null}
          </div>

          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
            <div className="grid gap-2">
              <FieldLabel>Data</FieldLabel>
              <Input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <FieldLabel>Modalidade</FieldLabel>
              <Select
                placeholder=""
                value={trainingType}
                onChange={(event) => setTrainingType(event.target.value)}
                options={trainingTypeOptions}
                className="font-medium"
              />
            </div>
          </div>

          <div className={`grid gap-4 ${isRecorded ? "md:grid-cols-1" : "md:grid-cols-2"}`}>
            <div className="grid gap-2">
              <FieldLabel>Inicio</FieldLabel>
              <Input
                type="time"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
              />
            </div>

            {!isRecorded ? (
              <div className="grid gap-2">
                <FieldLabel>Fim</FieldLabel>
                <Input
                  type="time"
                  value={endTime}
                  onChange={(event) => setEndTime(event.target.value)}
                />
              </div>
            ) : null}
          </div>
        </FormSection>

        <FormSection
          title="Configuracao da modalidade"
          description="Os campos abaixo mudam conforme a modalidade selecionada."
        >
          {isPresential ? (
            <div className="grid gap-2">
              <FieldLabel hint="Selecione a sala ou laboratorio onde o treinamento ocorrera.">
                Sala
              </FieldLabel>
              <Select
                value={room}
                onChange={(event) => setRoom(event.target.value)}
                options={roomOptions}
                placeholder="Selecione..."
              />
            </div>
          ) : null}

          {isOnline ? (
            <div className="grid gap-2">
              <FieldLabel hint="Use preferencialmente o link oficial da reuniao no Teams.">
                Link da reuniao (Teams)
              </FieldLabel>
              <Input
                type="url"
                placeholder="Link"
                value={meetingLink}
                onChange={(event) => setMeetingLink(event.target.value)}
              />
            </div>
          ) : null}

          {isRecorded ? (
            <div className="grid gap-2">
              <FieldLabel hint="Informe o link final do conteudo gravado.">
                Link do video (Drive/YouTube)
              </FieldLabel>
              <Input
                type="url"
                placeholder="Link"
                value={videoLink}
                onChange={(event) => setVideoLink(event.target.value)}
              />
            </div>
          ) : null}
        </FormSection>

        <FormSection
          title="Participantes"
          description="Busque e selecione um ou mais ministrantes para a atividade."
        >
          <div ref={instructorFieldRef} className="relative grid gap-2">
            <FieldLabel>Ministrantes</FieldLabel>
            <Input
              placeholder="Busque e selecione ministrantes"
              value={instructorQuery}
              onChange={(event) => {
                setInstructorQuery(event.target.value);
                setShowInstructorSuggestions(true);
                setActiveInstructorIndex(0);
              }}
              onFocus={() => {
                setShowInstructorSuggestions(true);
                setActiveInstructorIndex(filteredInstructorOptions.length > 0 ? 0 : -1);
              }}
              onKeyDown={handleInstructorKeyDown}
              className={showInstructorSuggestions ? "border-primary ring-4 ring-primary/10" : ""}
            />

            {showInstructorSuggestions ? (
              <SuggestionDropdown
                items={filteredInstructorOptions}
                onSelect={handleSelectInstructor}
                activeIndex={activeInstructorIndex}
                onHoverItem={setActiveInstructorIndex}
                emptyMessage="Nenhum ministrante disponivel para essa busca."
              />
            ) : null}
          </div>

          {selectedInstructors.length > 0 ? (
            <div className="flex flex-wrap gap-3">
              {selectedInstructors.map((item) => (
                <RemovableChip
                  key={item}
                  onRemove={() => handleRemoveInstructor(item)}
                  removeLabel={`Remover ${item}`}
                >
                  {item}
                </RemovableChip>
              ))}
            </div>
          ) : (
            <p className="text-sm text-text-secondary">
              Nenhum ministrante selecionado ainda.
            </p>
          )}
        </FormSection>
      </form>
    </Modal>
  );
}
