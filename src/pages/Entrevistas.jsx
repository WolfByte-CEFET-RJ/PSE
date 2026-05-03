import MainLayout from "../layouts/MainLayout";
import Header from "../components/Header";

export default function Entrevistas() {
  return (
    <MainLayout>
      <Header title="Entrevistas" />

      <div className="p-4 space-y-3">
        <div className="bg-zinc-900 p-4 rounded">
          Em desenvolvimento...
        </div>
      </div>
    </MainLayout>
  );
}