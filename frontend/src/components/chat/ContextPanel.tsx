import { MapPin, Plus, Save, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { MaterialRequirement, ProcurementContext } from "@/types/chat";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

interface ContextPanelProps {
  context: ProcurementContext;
  onSave: (updated: ProcurementContext) => Promise<void>;
  onClose?: () => void;
}

export function ContextPanel({ context, onSave, onClose }: ContextPanelProps) {
  const [city, setCity] = useState(context.city ?? "");
  const [deliveryAddress, setDeliveryAddress] = useState(context.delivery_address ?? "");
  const [deliveryRequired, setDeliveryRequired] = useState(
    context.delivery_required ?? true,
  );
  const [budget, setBudget] = useState(context.budget ?? "");
  const [deadline, setDeadline] = useState(context.deadline ?? "");
  const [materials, setMaterials] = useState<MaterialRequirement[]>(context.materials ?? []);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCity(context.city ?? "");
    setDeliveryAddress(context.delivery_address ?? "");
    setDeliveryRequired(context.delivery_required ?? true);
    setBudget(context.budget ?? "");
    setDeadline(context.deadline ?? "");
    setMaterials(context.materials ?? []);
  }, [context]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({
        city: city.trim() || null,
        delivery_address: deliveryAddress.trim() || null,
        delivery_required: deliveryRequired,
        budget: budget.trim() || null,
        deadline: deadline.trim() || null,
        materials: materials.filter((m) => m.name.trim()),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-white border-l border-concrete w-[300px]">
      <div className="flex items-center justify-between border-b border-concrete px-4 h-14 shrink-0">
        <div className="flex items-center gap-2 font-heading text-sm font-bold text-navy">
          <MapPin className="h-4 w-4 text-orange" />
          Modifier les besoins
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-navy/60 hover:bg-offwhite hover:text-navy"
            aria-label="Fermer le panneau"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
        <div className="space-y-2.5">
          <div className="font-semibold uppercase tracking-wide text-navy/60">
            Localisation &amp; Livraison
          </div>
          <div>
            <label className="block text-navy/80 mb-1">Ville</label>
            <Input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ex. Casablanca, Rabat..."
              className="h-8 text-xs"
            />
          </div>
          <div>
            <label className="block text-navy/80 mb-1">Adresse chantier</label>
            <Input
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="Quartier ou route..."
              className="h-8 text-xs"
            />
          </div>
          <label className="flex items-center gap-2 text-navy cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(deliveryRequired)}
              onChange={(e) => setDeliveryRequired(e.target.checked)}
              className="h-4 w-4 accent-orange"
            />
            Livraison sur chantier requise
          </label>
        </div>

        <div className="space-y-2.5 border-t border-concrete pt-4">
          <div className="flex items-center justify-between">
            <span className="font-semibold uppercase tracking-wide text-navy/60">
              Matériaux ({materials.length})
            </span>
            <button
              type="button"
              onClick={() =>
                setMaterials((prev) => [
                  ...prev,
                  { name: "", quantity: undefined, unit: "unité" },
                ])
              }
              className="inline-flex items-center gap-1 text-orange font-semibold hover:underline cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter
            </button>
          </div>

          {materials.length === 0 ? (
            <p className="text-navy/60">
              Les matériaux détectés dans la conversation apparaîtront ici.
            </p>
          ) : (
            <div className="space-y-2.5">
              {materials.map((mat, idx) => (
                <div
                  key={idx}
                  className="rounded-[10px] border border-concrete bg-offwhite p-2.5 space-y-2"
                >
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={mat.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMaterials((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, name: val } : m)),
                        );
                      }}
                      placeholder="Nom du matériau"
                      className="h-7 px-2 text-xs bg-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setMaterials((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-navy/50 hover:text-error"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Input
                      type="number"
                      value={mat.quantity ?? ""}
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : null;
                        setMaterials((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, quantity: val } : m)),
                        );
                      }}
                      placeholder="Qté"
                      className="h-7 px-2 text-xs bg-white tabular-nums"
                    />
                    <Input
                      value={mat.unit ?? ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMaterials((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, unit: val } : m)),
                        );
                      }}
                      placeholder="Unité (sac, t...)"
                      className="h-7 px-2 text-xs bg-white"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2.5 border-t border-concrete pt-4">
          <div className="font-semibold uppercase tracking-wide text-navy/60">
            Contraintes
          </div>
          <div>
            <label className="block text-navy/80 mb-1">Budget estimé</label>
            <Input
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="Ex. 45 000 MAD"
              className="h-8 text-xs"
            />
          </div>
          <div>
            <label className="block text-navy/80 mb-1">Délai souhaité</label>
            <Input
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              placeholder="Ex. Sous 48h / 15 déc."
              className="h-8 text-xs"
            />
          </div>
        </div>
      </div>

      <div className="border-t border-concrete p-3">
        <Button
          variant="secondary"
          size="sm"
          className="w-full"
          disabled={saving}
          onClick={() => void handleSave()}
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Enregistrement..." : "Mettre à jour le contexte"}
        </Button>
      </div>
    </div>
  );
}
