// ============================================================
// AdminDemandsPage.jsx
// Subpágina de Demandas da Equipe na área de Gestão (/admin/demandas).
//
// Como funciona a lógica para iniciantes:
//   1. Mantém a navegação de voltar para a página de Gestão/Admin.
//   2. Exibe o título "Demandas da Equipe" com cards brancos e checkboxes azuis.
//   3. Permite marcar e desmarcar tarefas interativamente em tempo real!
// ============================================================

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DashboardHeader } from '../../../../components/composed/DashboardHeader/DashboardHeader';
import { Card } from '../../../../components/ui/Card/Card';
import { Checkbox } from '../../../../components/ui/Checkbox/Checkbox';
import { IconButton } from '../../../../components/ui/IconButton/IconButton';
import { BottomNavigation } from '../../../../components/ui/BottomNavigation/BottomNavigation';
import { navigationItems } from '../../home/mocks/home.data';

export function AdminDemandsPage() {
  const navigate = useNavigate();

  // Lista inicial de demandas da equipe (conforme layout enviado)
  const [demandas, setDemandas] = useState([
    { id: 1, titulo: 'Análise de dados com Pandas', concluido: false },
    { id: 2, titulo: 'Apresentação Canva', concluido: true },
    { id: 3, titulo: 'Apresentação Pessoal', concluido: true },
    { id: 4, titulo: 'Arte e Som', concluido: false },
    { id: 5, titulo: 'Conexões e cordas em recuperação', concluido: false },
    { id: 6, titulo: 'Didática e Impacto Social', concluido: false },
    { id: 7, titulo: 'Elaboração de Relatório de Projeto', concluido: false },
    { id: 8, titulo: 'Eletrônica Teórica', concluido: false },
    { id: 9, titulo: 'Energias Renováveis', concluido: false },
    { id: 10, titulo: 'Equipe e grupo de Afinidade – WIE', concluido: true },
    { id: 11, titulo: 'Eventos', concluido: false },
  ]);

  // Função para alternar o estado de marcado/desmarcado
  function toggleDemanda(id) {
    setDemandas((listaAnterior) =>
      listaAnterior.map((item) =>
        item.id === id ? { ...item, concluido: !item.concluido } : item
      )
    );
  }

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">
        
        {/* Botão de Voltar para a área de Gestão */}
        <div className="flex items-center gap-2 text-primary -mb-2">
          <IconButton onClick={() => navigate(-1)} variant="ghost" className="h-10 w-10" aria-label="Voltar">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </IconButton>
          <span className="font-medium cursor-pointer" onClick={() => navigate(-1)}>
            Voltar
          </span>
        </div>

        {/* Cabeçalho */}
        <DashboardHeader title="Demandas" initials="RF" />

        {/* Título principal */}
        <h2 className="text-xl font-bold text-text-primary mt-2">
          Demandas da Equipe
        </h2>

        {/* Lista de Cards com Checkboxes */}
        <div className="flex flex-col gap-3">
          {demandas.map((demanda) => (
            <Card
              key={demanda.id}
              className={`flex items-center justify-between p-4 transition-all duration-200 cursor-pointer ${
                demanda.concluido
                  ? 'border-primary/40 bg-blue-50/30'
                  : 'bg-surface hover:border-border-hover'
              }`}
              onClick={() => toggleDemanda(demanda.id)}
            >
              {/* Título da Demanda */}
              <span className="text-sm font-semibold text-text-primary">
                {demanda.titulo}
              </span>

              {/* Checkbox interativo */}
              <div onClick={(e) => e.stopPropagation()}>
                <Checkbox
                  checked={demanda.concluido}
                  onChange={() => toggleDemanda(demanda.id)}
                />
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Navegação Inferior */}
      <BottomNavigation items={navigationItems} />
    </main>
  );
}

