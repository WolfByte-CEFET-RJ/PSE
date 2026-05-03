import { useNavigate } from "react-router-dom";
import MainLayout from "../layouts/MainLayout";
import Header from "../components/Header";

export default function Home() {
  const navigate = useNavigate();

  return (
    <MainLayout>
      <Header title="PSE" />

      <div className="p-4 space-y-3">
        <button
          onClick={() => navigate("/dinamicas")}
          className="w-full bg-blue-600 p-3 rounded"
        > 
          Dinâmicas
        </button>

        <button
          onClick={() => navigate("/entrevistas")}
          className="w-full bg-blue-600 p-3 rounded"
        >
          Entrevistas
        </button>

        <button
          onClick={() => navigate("/candidatos")}
          className="w-full bg-blue-600 p-3 rounded"
        >
          Candidatos
        </button>
      </div>
    </MainLayout>
  );
}