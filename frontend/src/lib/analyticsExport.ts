export interface MonthlyActivityPoint {
  month: string;
  label: string;
  invitations: number;
  quotations: number;
  accepted: number;
  accepted_volume_mad: string;
}

export interface CityDemandPoint {
  city: string;
  invitations: number;
  accepted: number;
}

export interface SupplierAnalyticsData {
  total_invitations: number;
  responded_invitations: number;
  response_rate_pct: number;
  avg_response_hours: number | null;
  submitted_quotations: number;
  accepted_quotations: number;
  conversion_rate_pct: number;
  accepted_volume_mad: string;
  total_returns: number;
  open_returns: number;
  resolved_returns: number;
  monthly_activity: MonthlyActivityPoint[];
  invitation_status_counts: Record<string, number>;
  quotation_status_counts: Record<string, number>;
  top_cities: CityDemandPoint[];
}

function dateStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Escape a CSV cell and prevent spreadsheet formula injection on text cells. */
function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",;\n\r]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

function formatNumberAscii(raw: string | number): string {
  const value = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value);
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function downloadAnalyticsCsv(data: SupplierAnalyticsData): void {
  const rows: (string | number | null)[][] = [
    ["Rapport analytique fournisseur - BatiMatch AI", dateStamp()],
    [],
    ["SYNTHESE", "Valeur"],
    ["Demandes recues", data.total_invitations],
    ["Demandes repondues", data.responded_invitations],
    ["Taux de reponse (%)", data.response_rate_pct],
    [
      "Temps moyen de reponse (h)",
      data.avg_response_hours !== null ? data.avg_response_hours : "N/A",
    ],
    ["Devis soumis", data.submitted_quotations],
    ["Devis acceptes", data.accepted_quotations],
    ["Taux de conversion (%)", data.conversion_rate_pct],
    ["Volume accepte TTC (MAD)", Number(data.accepted_volume_mad) || 0],
    ["Total retours", data.total_returns],
    ["Retours a traiter", data.open_returns],
    ["Retours resolus", data.resolved_returns],
    [],
    [
      "EVOLUTION MENSUELLE (6 DERNIERS MOIS)",
      "Mois",
      "Demandes recues",
      "Devis soumis",
      "Devis acceptes",
      "Volume accepte TTC (MAD)",
    ],
    ...data.monthly_activity.map((pt) => [
      pt.month,
      pt.label,
      pt.invitations,
      pt.quotations,
      pt.accepted,
      Number(pt.accepted_volume_mad) || 0,
    ]),
    [],
    ["STATUT DES DEVIS", "Nombre"],
    ["Acceptes", data.quotation_status_counts.accepted ?? 0],
    ["Soumis", data.quotation_status_counts.submitted ?? 0],
    ["Declines", data.quotation_status_counts.declined ?? 0],
    ["Expires", data.quotation_status_counts.expired ?? 0],
    ["Retires", data.quotation_status_counts.withdrawn ?? 0],
    [],
    ["DEMANDES PAR VILLE", "Demandes", "Devis acceptes"],
    ...data.top_cities.map((c) => [c.city, c.invitations, c.accepted]),
  ];

  // UTF-8 BOM + semicolon separator opens cleanly in French Excel while remaining valid CSV.
  const csvBody =
    "\uFEFF" + rows.map((row) => row.map(csvCell).join(";")).join("\r\n");

  const blob = new Blob([csvBody], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `batimatch-analytique-${dateStamp()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function downloadAnalyticsPdf(data: SupplierAnalyticsData): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const todayLabel = new Date().toLocaleDateString("fr-FR");

  // Branded Header Banner
  doc.setFillColor(12, 6, 0);
  doc.rect(0, 0, pageWidth, 30, "F");
  doc.setFillColor(235, 114, 21);
  doc.rect(0, 28.5, pageWidth, 1.5, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("BatiMatch AI", margin, 13);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(246, 190, 147);
  doc.text("Rapport analytique fournisseur", margin, 21);

  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9);
  doc.text(`Généré le ${todayLabel}`, pageWidth - margin, 21, { align: "right" });

  let y = 39;

  // Section 1: KPI Cards (2x2 grid)
  const kpis = [
    {
      label: "Demandes reçues",
      value: String(data.total_invitations),
      sub: `Taux de réponse : ${data.response_rate_pct}%`,
    },
    {
      label: "Devis acceptés",
      value: `${data.accepted_quotations} / ${data.submitted_quotations}`,
      sub: `Conversion : ${data.conversion_rate_pct}%`,
    },
    {
      label: "Volume accepté (TTC)",
      value: `${formatNumberAscii(data.accepted_volume_mad)} MAD`,
      sub: "Montant cumulé confirmé",
    },
    {
      label: "Temps moyen de réponse",
      value: data.avg_response_hours !== null ? `${data.avg_response_hours} h` : "-",
      sub: `Retours : ${data.total_returns} (${data.open_returns} à traiter)`,
    },
  ];

  const cardGap = 4;
  const cardW = (contentWidth - cardGap) / 2;
  const cardH = 22;

  kpis.forEach((kpi, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = margin + col * (cardW + cardGap);
    const cy = y + row * (cardH + cardGap);

    doc.setFillColor(248, 249, 250);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, cy, cardW, cardH, 3, 3, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 4, cy + 6.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(kpi.value, x + 4, cy + 14);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.sub, x + 4, cy + 19.2);
  });

  y += cardH * 2 + cardGap + 10;

  // Section 2: 6-Month Activity Table + Mini Bar Chart
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(12, 6, 0);
  doc.text("Évolution sur les 6 derniers mois", margin, y);
  y += 5;

  const colX = [margin, margin + 32, margin + 68, margin + 102, margin + 136];
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 7.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text("Mois", colX[0] + 2, y + 5);
  doc.text("Demandes", colX[1], y + 5);
  doc.text("Devis soumis", colX[2], y + 5);
  doc.text("Acceptés", colX[3], y + 5);
  doc.text("Volume TTC (MAD)", colX[4], y + 5);
  y += 7.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  for (const pt of data.monthly_activity) {
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + 6.5, margin + contentWidth, y + 6.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pt.label, colX[0] + 2, y + 4.5);
    doc.text(String(pt.invitations), colX[1], y + 4.5);
    doc.text(String(pt.quotations), colX[2], y + 4.5);
    doc.text(String(pt.accepted), colX[3], y + 4.5);
    doc.text(`${formatNumberAscii(pt.accepted_volume_mad)} MAD`, colX[4], y + 4.5);
    y += 6.8;
  }

  // Vector Bar Chart of Monthly Activity
  y += 5;
  const chartH = 28;
  const maxVal = Math.max(
    1,
    ...data.monthly_activity.map((p) => Math.max(p.invitations, p.quotations, p.accepted)),
  );
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, chartH + 10, 2.5, 2.5, "S");

  const slotW = contentWidth / Math.max(1, data.monthly_activity.length);
  data.monthly_activity.forEach((pt, idx) => {
    const baseX = margin + idx * slotW + slotW / 2;
    const baseY = y + chartH + 2;
    const barW = 4.5;

    const invH = (pt.invitations / maxVal) * (chartH - 6);
    const quoH = (pt.quotations / maxVal) * (chartH - 6);
    const accH = (pt.accepted / maxVal) * (chartH - 6);

    doc.setFillColor(15, 23, 42);
    doc.rect(baseX - barW * 1.6, baseY - invH, barW, invH, "F");
    doc.setFillColor(235, 114, 21);
    doc.rect(baseX - barW * 0.5, baseY - quoH, barW, quoH, "F");
    doc.setFillColor(38, 134, 91);
    doc.rect(baseX + barW * 0.6, baseY - accH, barW, accH, "F");

    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(pt.label, baseX, y + chartH + 7.5, { align: "center" });
  });

  y += chartH + 15;

  // Legend row
  doc.setFontSize(7.5);
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y - 2.5, 3, 3, "F");
  doc.setTextColor(71, 85, 105);
  doc.text("Demandes reçues", margin + 4.5, y);

  doc.setFillColor(235, 114, 21);
  doc.rect(margin + 40, y - 2.5, 3, 3, "F");
  doc.text("Devis soumis", margin + 44.5, y);

  doc.setFillColor(38, 134, 91);
  doc.rect(margin + 74, y - 2.5, 3, 3, "F");
  doc.text("Devis acceptés", margin + 78.5, y);

  y += 9;

  // Section 3: Side-by-side Quotation Breakdown & Top Cities
  const halfW = (contentWidth - 6) / 2;
  const rightX = margin + halfW + 6;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(12, 6, 0);
  doc.text("Répartition des devis", margin, y);
  doc.text("Demandes par ville", rightX, y);
  y += 5;

  const qCounts = data.quotation_status_counts ?? {};
  const quoteRows: [string, number][] = [
    ["Acceptés", qCounts.accepted ?? 0],
    ["Soumis (en attente)", qCounts.submitted ?? 0],
    ["Déclinés", qCounts.declined ?? 0],
    ["Expirés / Retirés", (qCounts.expired ?? 0) + (qCounts.withdrawn ?? 0)],
  ];

  let leftY = y;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  for (const [label, val] of quoteRows) {
    doc.setTextColor(71, 85, 105);
    doc.text(label, margin, leftY + 4);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(String(val), margin + halfW - 2, leftY + 4, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, leftY + 6, margin + halfW, leftY + 6);
    leftY += 6.5;
  }

  let rightY = y;
  if (data.top_cities.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.text("Aucune donnée par ville disponible.", rightX, rightY + 4);
    rightY += 6.5;
  } else {
    for (const c of data.top_cities) {
      doc.setTextColor(71, 85, 105);
      doc.text(c.city, rightX, rightY + 4);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(`${c.invitations} dem. / ${c.accepted} acc.`, rightX + halfW - 2, rightY + 4, {
        align: "right",
      });
      doc.setFont("helvetica", "normal");
      doc.setDrawColor(241, 245, 249);
      doc.line(rightX, rightY + 6, rightX + halfW, rightY + 6);
      rightY += 6.5;
    }
  }

  // Footer
  const footerY = doc.internal.pageSize.getHeight() - 11;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerY - 4, pageWidth - margin, footerY - 4);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "Données calculées exclusivement à partir des demandes, devis et retours vérifiés dans BatiMatch AI.",
    margin,
    footerY,
  );

  doc.save(`batimatch-analytique-${dateStamp()}.pdf`);
}
