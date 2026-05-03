import { useNavigate } from "react-router-dom";
import MainLayout from "../../../layouts/MainLayout";
import Header from "../../../components/Header";

export default function Grupo() {
  const navigate = useNavigate();

  return (
    <MainLayout>
      <Header title="Grupo" />

      <div className="p-4 space-y-3">
        <div
          onClick={() => navigate("/candidato")}
          className="bg-zinc-900 p-4 rounded cursor-pointer"
        >
          Integrante 1
        </div>

        <div
          onClick={() => navigate("/candidato")}
          className="bg-zinc-900 p-4 rounded cursor-pointer"
        >
          Integrante 2
        </div>
      </div>
    </MainLayout>
  );
}