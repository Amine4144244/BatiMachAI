import { CheckCircle2, RotateCcw, ShieldAlert, Truck } from "lucide-react";
import {
  formatReturnWindow,
  hasCommercialTerms,
  labelForDeliveryCondition,
  labelForReturnCondition,
  RETURN_POLICY_LABELS,
  type CommercialTerms,
} from "@/types/commercial";

interface CommercialTermsSummaryProps {
  terms: CommercialTerms | null | undefined;
  compact?: boolean;
  emptyText?: string;
}

export function CommercialTermsSummary({
  terms,
  compact = false,
  emptyText,
}: CommercialTermsSummaryProps) {
  if (!terms || !hasCommercialTerms(terms)) {
    if (!emptyText) return null;
    return <p className="text-xs text-[#64748B]">{emptyText}</p>;
  }

  const windowText = formatReturnWindow(terms.return_window_days);

  return (
    <div className={compact ? "space-y-2.5 text-xs" : "space-y-4 text-[13px]"}>
      {(terms.return_policy ||
        windowText ||
        terms.return_conditions.length > 0 ||
        terms.return_restrictions) && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
            <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[#EB7215]" aria-hidden="true" />
            <span>Politique &amp; conditions de retour</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {terms.return_policy && (
              <span className="inline-flex items-center rounded-full border border-[#F6BE93] bg-[#FDF1E8] px-2.5 py-0.5 text-[11.5px] font-medium text-[#A7510F]">
                {RETURN_POLICY_LABELS[terms.return_policy]}
              </span>
            )}
            {windowText && (
              <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11.5px] font-medium text-[#334155]">
                Délai : {windowText}
              </span>
            )}
          </div>

          {terms.return_conditions.length > 0 && (
            <ul className="space-y-1 text-[#334155]">
              {terms.return_conditions.map((cond) => (
                <li key={cond} className="flex items-start gap-1.5">
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#26865B]"
                    aria-hidden="true"
                  />
                  <span>{labelForReturnCondition(cond)}</span>
                </li>
              ))}
            </ul>
          )}

          {terms.return_restrictions && (
            <div className="flex items-start gap-1.5 rounded-lg border border-[#F3E2C7] bg-[#FFFBF5] px-3 py-2 text-xs text-[#7C4A12]">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D99A32]" aria-hidden="true" />
              <span>
                <strong>Restrictions :</strong> {terms.return_restrictions}
              </span>
            </div>
          )}
        </div>
      )}

      {(terms.delivery_conditions.length > 0 || terms.delivery_notes) && (
        <div className="space-y-2 border-t border-black/[0.06] pt-3">
          <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
            <Truck className="h-3.5 w-3.5 shrink-0 text-[#EB7215]" aria-hidden="true" />
            <span>Conditions de livraison &amp; déchargement</span>
          </div>

          {terms.delivery_conditions.length > 0 && (
            <ul className="space-y-1 text-[#334155]">
              {terms.delivery_conditions.map((cond) => (
                <li key={cond} className="flex items-start gap-1.5">
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#26865B]"
                    aria-hidden="true"
                  />
                  <span>{labelForDeliveryCondition(cond)}</span>
                </li>
              ))}
            </ul>
          )}

          {terms.delivery_notes && (
            <p className="rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569] ring-1 ring-black/[0.05]">
              {terms.delivery_notes}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
