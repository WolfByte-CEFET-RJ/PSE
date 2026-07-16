import { ManagementWorkspacePage } from "../components/ManagementWorkspacePage";

export function AdminTrainingPage() {
  return (
    <ManagementWorkspacePage
      title="Capacitacao"
      description="Espaco para administrar capacitacoes, cronogramas, conteudos e recursos usados em treinamentos internos da plataforma."
      helperText="A partir daqui voces podem evoluir para cards de treinamento, agenda de turmas, materiais e acompanhamento de execucao."
    />
  );
}
