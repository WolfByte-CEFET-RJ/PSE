import { useNavigate } from "react-router-dom";
import MainLayout from "../../../layouts/MainLayout";
import Header from "../../../components/Header";

export default function ListaDinamicas() {
  const navigate = useNavigate();

  return (
    <MainLayout>
      <Header title="Dinâmicas" />

      <div className="p-4 space-y-3">
        <div
          onClick={() => navigate("/dinamicas")}
          className="bg-zinc-900 p-4 rounded cursor-pointer"
        >
          Dinâmica 1
        </div>

        <div
          onClick={() => navigate("/dinamicasDetalhe")}
          className="bg-zinc-900 p-4 rounded cursor-pointer"
        >
          Dinâmica 2
        </div>
      </div>
    </MainLayout>
  );
}