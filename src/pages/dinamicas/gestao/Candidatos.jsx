import { useNavigate } from "react-router-dom";
import MainLayout from "../../../layouts/MainLayout";
import Header from "../../../components/Header";

export default function Candidatos() {
  const navigate = useNavigate();

  return (
    <MainLayout>
      <Header title="Candidatos" />

      <div className="p-4 space-y-3">
        <div
          onClick={() => navigate("/candidato")}
          className="bg-zinc-900 p-4 rounded cursor-pointer"
        >
          João
        </div>

        <div
          onClick={() => navigate("/candidato")}
          className="bg-zinc-900 p-4 rounded cursor-pointer"
        >
          Maria
        </div>
      </div>
    </MainLayout>
  );
}