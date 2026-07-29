// ============================================================
// AdminGestaoPage.jsx
// Tela de Gestão de Catálogo na área de Administração (/admin/gestao).
//
// Como funciona a lógica para iniciantes:
//   1. Mantém um estado (useState) com a lista de itens do catálogo.
//      Cada item tem um 'id' (ex: CAP-001), um 'titulo' e uma 'equipeResponsavel'.
//   2. Disponibiliza a lista de opções de equipes no componente Select.
//   3. Quando o usuário altera a equipe no dropdown, a função 'handleEquipeChange'
//      atualiza o estado daquela capacitação em tempo real!
// ============================================================

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DashboardHeader } from '../../../../components/composed/DashboardHeader/DashboardHeader';
import { Card } from '../../../../components/ui/Card/Card';
import { Select } from '../../../../components/ui/Select/Select';
import { IconButton } from '../../../../components/ui/IconButton/IconButton';
import { BottomNavigation } from '../../../../components/ui/BottomNavigation/BottomNavigation';
import { navigationItems } from '../../home/mocks/home.data';

// Opções de equipes para o menu dropdown (conforme imagem do Portal IEEE)
const equipeOptions = [
  { value: 'Gestão Financeira (Tesouraria Geral) - Geral', label: 'Gestão Financeira (Tesouraria Geral) - Geral' },
  { value: 'Gestão de Pessoas - Geral', label: 'Gestão de Pessoas - Geral' },
  { value: 'Gestão de Projetos (Secretaria Geral) - Geral', label: 'Gestão de Projetos (Secretaria Geral) - Geral' },
  { value: 'Gestão de Recrutamento e Seleção - Geral', label: 'Gestão de Recrutamento e Seleção - Geral' },
  { value: 'IES - Geral', label: 'IES - Geral' },
  { value: 'Marketing - Geral', label: 'Marketing - Geral' },
  { value: 'Presidência - Geral', label: 'Presidência - Geral' },
  { value: 'Rocketwolf (AESS) - Geral', label: 'Rocketwolf (AESS) - Geral' },
  { value: 'Socialwolf (SSIT) - Geral', label: 'Socialwolf (SSIT) - Geral' },
  { value: 'Wie - Geral', label: 'Wie - Geral' },
  { value: 'Wolfbotz (RAS) - Combate', label: 'Wolfbotz (RAS) - Combate' },
  { value: 'Wolfbotz (RAS) - Geral', label: 'Wolfbotz (RAS) - Geral' },
  { value: 'Wolfbotz (RAS) - Seguidor de linha', label: 'Wolfbotz (RAS) - Seguidor de linha' },
  { value: 'Wolfbotz (RAS) - Sumô', label: 'Wolfbotz (RAS) - Sumô' },
  { value: 'Wolfbyte (CS) - Games', label: 'Wolfbyte (CS) - Games' },
  { value: 'Wolfbyte (CS) - Geral', label: 'Wolfbyte (CS) - Geral' },
];

export function AdminGestaoPage() {
  const navigate = useNavigate();

  // Lista inicial do catálogo de capacitações
  const [catalogo, setCatalogo] = useState([
    { idCode: 'CAP-001', titulo: 'Análise de dados com Pandas', equipeResponsavel: 'Wolfbyte (CS) - Geral' },
    { idCode: 'CAP-002', titulo: 'Apresentação Canva', equipeResponsavel: 'Marketing - Geral' },
    { idCode: 'CAP-003', titulo: 'Apresentação Pessoal', equipeResponsavel: 'Gestão de Pessoas - Geral' },
    { idCode: 'CAP-004', titulo: 'Arte e Som', equipeResponsavel: 'Wolfbyte (CS) - Games' },
    { idCode: 'CAP-005', titulo: 'Conexões e cordas em recuperação', equipeResponsavel: 'Rocketwolf (AESS) - Geral' },
    { idCode: 'CAP-006', titulo: 'Didática e Impacto Social', equipeResponsavel: 'Socialwolf (SSIT) - Geral' },
    { idCode: 'CAP-007', titulo: 'Elaboração de Relatório de Projeto', equipeResponsavel: 'Gestão de Projetos (Secretaria Geral) - Geral' },
    { idCode: 'CAP-008', titulo: 'Eletrônica Teórica', equipeResponsavel: 'Wolfbotz (RAS) - Geral' },
    { idCode: 'CAP-009', titulo: 'Energias Renováveis', equipeResponsavel: 'IES - Geral' },
    { idCode: 'CAP-010', titulo: 'Equipe e grupo de Afinidade – WIE', equipeResponsavel: 'Wie - Geral' },
    { idCode: 'CAP-011', titulo: 'Eventos', equipeResponsavel: 'Presidência - Geral' },
  ]);

  // Função para atualizar a equipe responsável por um determinado item do catálogo
  function handleEquipeChange(idCode, novaEquipe) {
    setCatalogo((listaAnterior) =>
      listaAnterior.map((item) =>
        item.idCode === idCode ? { ...item, equipeResponsavel: novaEquipe } : item
      )
    );
  }

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">
        
        {/* Botão de Voltar para o Painel Admin */}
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

        {/* Cabeçalho superior */}
        <DashboardHeader title="Gestão" initials="RF" />

        {/* Título principal da tela */}
        <h2 className="text-xl font-bold text-text-primary mt-2">
          Gestão de Catálogo
        </h2>

        {/* Lista de Cards do Catálogo */}
        <div className="flex flex-col gap-4">
          {catalogo.map((item) => (
            <Card key={item.idCode} className="flex flex-col gap-2 p-5 bg-surface shadow-xs">
              {/* ID da Capacitação (ex: ID: CAP-001) */}
              <span className="text-xs font-semibold text-text-muted tracking-wide">
                ID: {item.idCode}
              </span>

              {/* Título da Capacitação */}
              <h3 className="text-base font-bold text-text-primary">
                {item.titulo}
              </h3>

              {/* Dropdown de Seleção de Equipe Responsável */}
              <div className="mt-1">
                <Select
                  value={item.equipeResponsavel}
                  onChange={(e) => handleEquipeChange(item.idCode, e.target.value)}
                  options={equipeOptions}
                  className="w-full text-sm font-medium border-border/80 focus:border-primary"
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

