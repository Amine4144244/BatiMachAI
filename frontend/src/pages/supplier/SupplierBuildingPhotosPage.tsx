import { Link } from "react-router-dom";
import { SupplierLayout } from "@/components/layout/SupplierLayout";
import { BuildingPhotosCard } from "@/components/supplier/BuildingPhotosCard";

export function SupplierBuildingPhotosPage() {
  return <SupplierLayout><div className="space-y-6">
    <div><h1 className="font-heading text-2xl font-bold">Présentez votre bâtiment.</h1><p className="mt-2 text-sm text-muted">Complétez votre dossier en ajoutant cinq ou six photos. Votre progression est enregistrée à chaque envoi.</p></div>
    <BuildingPhotosCard />
    <Link to="/supplier/dashboard" className="inline-block text-sm underline">Continuer vers le tableau de bord · compléter plus tard</Link>
  </div></SupplierLayout>;
}
