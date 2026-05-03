import { useNavigate } from "react-router-dom";
import MainLayout from "../../../layouts/MainLayout";
import Header from "../../../components/Header";

export default function Dinamicas() {
  const navigate = useNavigate();

  return (
    <MainLayout>
      <Header title="Dinâmicas" />

      <div className="p-4 space-y-3">
        <div
          onClick={() => navigate("/grupo")}
          className="bg-zinc-900 p-4 rounded cursor-pointer"
        >
          Grupo 1
        </div>

        <div
          onClick={() => navigate("/grupo")}
          className="bg-zinc-900 p-4 rounded cursor-pointer"
        >
          Grupo 2
        </div>

        <div
          onClick={() => navigate("/candidato")}
          className="bg-zinc-900 p-4 rounded cursor-pointer"
        >
          João
        </div>
      </div>
    </MainLayout>
  );
}