export type AnalyticsRangeKey = "7d" | "30d" | "90d" | "year" | "custom";

export type AnalyticsRfqStatusFilter =
  | "all"
  | "pending"
  | "quoted"
  | "accepted"
  | "declined"
  | "expired"
  | "cancelled";

export interface KpiMetric {
  value: number;
  previous_value: number | null;
  change_pct: number | null;
}

export interface ActivitySeriesPoint {
  key: string;
  label: string;
  profile_views: number;
  quotation_requests: number;
}

export interface CategoryOption {
  slug: string;
  name: string;
}

export interface ProductPerformancePoint {
  product_id: string;
  name: string;
  category_slug: string;
  category_name: string;
  image_url: string | null;
  views: number;
  rfqs_count: number;
  accepted_quotations_count: number;
}

export interface ReturnReasonBreakdown {
  incorrect_specifications: number;
  incorrect_quantities: number;
  damaged_products: number;
  buyer_requirement_changes: number;
  other: number;
}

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
  share_pct: number;
}

export interface SupplierAnalyticsData {
  supplier_name: string;
  supplier_slug: string;
  range_key: string;
  period_start: string;
  period_end: string;
  period_label: string;
  comparison_label: string;
  view_tracking_active: boolean;
  available_categories: CategoryOption[];

  profile_views: KpiMetric;
  quotation_requests: KpiMetric;
  responses_sent: KpiMetric;
  accepted_quotations_kpi: KpiMetric;

  activity_series: ActivitySeriesPoint[];

  total_invitations: number;
  awaiting_response_count: number;
  responded_invitations: number;
  response_rate_pct: number;
  submitted_quotations: number;
  accepted_quotations: number;
  rejected_quotations: number;
  expired_or_unanswered_count: number;
  conversion_rate_pct: number;
  accepted_volume_mad: string;

  avg_response_hours: number | null;
  pending_rfqs_count: number;
  on_time_quotations_count: number;
  quotations_with_deadline_count: number;

  product_performance: ProductPerformancePoint[];
  top_cities: CityDemandPoint[];

  total_returns: number;
  open_returns: number;
  resolved_returns: number;
  cancellation_requests_count: number;
  return_reasons: ReturnReasonBreakdown;

  monthly_activity: MonthlyActivityPoint[];
  invitation_status_counts: Record<string, number>;
  quotation_status_counts: Record<string, number>;
}

export interface AnalyticsExportContext {
  categoryLabel: string;
  statusLabel: string;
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

/** Format integer with plain ASCII spaces so jsPDF built-in Helvetica renders cleanly. */
function formatNumberAscii(raw: string | number): string {
  const value = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value);
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function formatDeltaAscii(metric: KpiMetric, comparisonLabel: string): string {
  if (metric.change_pct === null || metric.previous_value === null) {
    return `No prior baseline (${comparisonLabel})`;
  }
  const sign = metric.change_pct > 0 ? "+" : "";
  return `${sign}${metric.change_pct}% ${comparisonLabel} (prev: ${metric.previous_value})`;
}

function formatAvgResponse(hours: number | null): string {
  if (hours === null) return "N/A";
  if (hours < 1) {
    const mins = Math.max(1, Math.round(hours * 60));
    return `${mins} min`;
  }
  if (hours < 24) return `${hours} h`;
  const days = (hours / 24).toFixed(1);
  return `${days} d (${hours} h)`;
}

function sanitizePdfText(value: string): string {
  // Replace non-Latin-1 dashes/spaces that Helvetica cannot render cleanly
  return value.replace(/\u202f|\u00a0/g, " ").replace(/[\u2013\u2014]/g, "-");
}

export function downloadAnalyticsCsv(
  data: SupplierAnalyticsData,
  context: AnalyticsExportContext,
): void {
  const rows: (string | number | null)[][] = [
    ["BatiMatch AI - Supplier Analytics Report", dateStamp()],
    ["Supplier", data.supplier_name || data.supplier_slug || "Supplier"],
    ["Reporting Period", `${data.period_label} (${data.period_start} to ${data.period_end})`],
    ["Category Filter", context.categoryLabel],
    ["RFQ Status Filter", context.statusLabel],
    [],
    ["KEY PERFORMANCE INDICATORS", "Current Value", "Previous Period", "Change (%)"],
    [
      "Profile Views",
      data.profile_views.value,
      data.profile_views.previous_value ?? "N/A",
      data.profile_views.change_pct !== null ? `${data.profile_views.change_pct}%` : "N/A",
    ],
    [
      "Quotation Requests",
      data.quotation_requests.value,
      data.quotation_requests.previous_value ?? "N/A",
      data.quotation_requests.change_pct !== null ? `${data.quotation_requests.change_pct}%` : "N/A",
    ],
    [
      "Responses Sent",
      data.responses_sent.value,
      data.responses_sent.previous_value ?? "N/A",
      data.responses_sent.change_pct !== null ? `${data.responses_sent.change_pct}%` : "N/A",
    ],
    [
      "Accepted Quotations",
      data.accepted_quotations_kpi.value,
      data.accepted_quotations_kpi.previous_value ?? "N/A",
      data.accepted_quotations_kpi.change_pct !== null
        ? `${data.accepted_quotations_kpi.change_pct}%`
        : "N/A",
    ],
    [],
    ["ACTIVITY OVERVIEW", "Period", "Profile Views", "Quotation Requests"],
    ...data.activity_series.map((pt) => [
      pt.key,
      pt.label,
      pt.profile_views,
      pt.quotation_requests,
    ]),
    [],
    ["RFQ & QUOTATION PERFORMANCE", "Value"],
    ["Total RFQs Received", data.total_invitations],
    ["RFQs Awaiting Response", data.awaiting_response_count],
    ["Quotations Submitted", data.submitted_quotations],
    ["Accepted Quotations (not verified completed sales)", data.accepted_quotations],
    ["Rejected Quotations", data.rejected_quotations],
    ["Expired or Unanswered RFQs", data.expired_or_unanswered_count],
    ["Response Rate (%)", data.response_rate_pct],
    ["Quotation Acceptance Rate (%)", data.conversion_rate_pct],
    ["Accepted Quotation Volume TTC (MAD)", Number(data.accepted_volume_mad) || 0],
    [],
    ["RESPONSE PERFORMANCE", "Value"],
    ["Average Response Time (hours)", data.avg_response_hours ?? "N/A"],
    ["Pending RFQs", data.pending_rfqs_count],
    ["Quotations Submitted Within Deadline", data.on_time_quotations_count],
    ["Quotations With Requested Deadline", data.quotations_with_deadline_count],
    [],
    ["PRODUCT PERFORMANCE", "Category", "Views", "RFQs", "Accepted Quotations"],
    ...data.product_performance.map((p) => [
      p.name,
      p.category_name,
      p.views,
      p.rfqs_count,
      p.accepted_quotations_count,
    ]),
    [],
    ["GEOGRAPHIC INSIGHTS (TOP CITIES)", "RFQs", "Accepted Quotations", "Share (%)"],
    ...data.top_cities.map((c) => [c.city, c.invitations, c.accepted, c.share_pct]),
    [],
    ["RETURNS & CANCELLATIONS", "Count"],
    ["Return Requests", data.total_returns],
    ["Open Return Requests", data.open_returns],
    ["Resolved Return Requests", data.resolved_returns],
    ["Cancellation Requests (Cancelled RFQs)", data.cancellation_requests_count],
    ["Reason: Incorrect product specifications", data.return_reasons.incorrect_specifications],
    ["Reason: Incorrect quantities", data.return_reasons.incorrect_quantities],
    ["Reason: Damaged products", data.return_reasons.damaged_products],
    ["Reason: Buyer changes of requirements", data.return_reasons.buyer_requirement_changes],
    ["Reason: Other reported reasons", data.return_reasons.other],
  ];

  const csvBody =
    "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");

  const blob = new Blob([csvBody], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `batimatch-analytics-${data.period_start}-to-${data.period_end}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function downloadAnalyticsPdf(
  data: SupplierAnalyticsData,
  context: AnalyticsExportContext,
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const todayLabel = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const drawFooter = () => {
    const footerY = pageHeight - 10;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, footerY - 3.5, pageWidth - margin, footerY - 3.5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "Calculated from verified BatiMatch AI records. Accepted quotations do not represent verified completed transactions.",
      margin,
      footerY,
    );
  };

  let y = 0;
  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      drawFooter();
      doc.addPage();
      y = 16;
    }
  };

  // Header Banner
  doc.setFillColor(12, 6, 0);
  doc.rect(0, 0, pageWidth, 32, "F");
  doc.setFillColor(235, 114, 21);
  doc.rect(0, 30.5, pageWidth, 1.5, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("BatiMatch AI - Supplier Analytics", margin, 12.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(246, 190, 147);
  doc.text(
    sanitizePdfText(data.supplier_name || data.supplier_slug || "Supplier Account"),
    margin,
    19.5,
  );

  doc.setFontSize(8.2);
  doc.setTextColor(226, 232, 240);
  doc.text(
    sanitizePdfText(
      `Period: ${data.period_label} (${data.period_start} to ${data.period_end})  |  Category: ${context.categoryLabel}  |  Status: ${context.statusLabel}`,
    ),
    margin,
    26.2,
  );
  doc.text(`Generated ${todayLabel}`, pageWidth - margin, 12.5, { align: "right" });

  y = 40;

  // 1. Primary KPI Cards (2x2)
  const kpis = [
    {
      label: "Profile Views",
      value: formatNumberAscii(data.profile_views.value),
      sub: formatDeltaAscii(data.profile_views, data.comparison_label),
    },
    {
      label: "Quotation Requests",
      value: formatNumberAscii(data.quotation_requests.value),
      sub: formatDeltaAscii(data.quotation_requests, data.comparison_label),
    },
    {
      label: "Responses Sent",
      value: formatNumberAscii(data.responses_sent.value),
      sub: formatDeltaAscii(data.responses_sent, data.comparison_label),
    },
    {
      label: "Accepted Quotations",
      value: formatNumberAscii(data.accepted_quotations_kpi.value),
      sub: formatDeltaAscii(data.accepted_quotations_kpi, data.comparison_label),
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
    doc.roundedRect(x, cy, cardW, cardH, 2.5, 2.5, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 4, cy + 6.2);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13.5);
    doc.setTextColor(15, 23, 42);
    doc.text(kpi.value, x + 4, cy + 13.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(kpi.sub), x + 4, cy + 18.8);
  });

  y += cardH * 2 + cardGap + 9;

  // 2. Activity Overview Vector Line Chart
  ensureSpace(48);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(12, 6, 0);
  doc.text("Activity Overview (Profile Views vs. Quotation Requests)", margin, y);
  y += 4;

  const chartBoxH = 34;
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, chartBoxH, 2.5, 2.5, "S");

  const series = data.activity_series;
  if (series.length > 0) {
    const plotLeft = margin + 8;
    const plotRight = margin + contentWidth - 6;
    const plotTop = y + 5;
    const plotBottom = y + chartBoxH - 9;
    const plotW = plotRight - plotLeft;
    const plotH = plotBottom - plotTop;

    const maxSeriesVal = Math.max(
      1,
      ...series.map((p) => Math.max(p.profile_views, p.quotation_requests)),
    );

    // Light grid lines
    doc.setDrawColor(241, 245, 249);
    doc.line(plotLeft, plotTop, plotRight, plotTop);
    doc.line(plotLeft, plotTop + plotH / 2, plotRight, plotTop + plotH / 2);
    doc.line(plotLeft, plotBottom, plotRight, plotBottom);

    const xAt = (i: number) =>
      series.length === 1 ? plotLeft + plotW / 2 : plotLeft + (i / (series.length - 1)) * plotW;
    const yAt = (v: number) => plotBottom - (v / maxSeriesVal) * plotH;

    // Profile views line (slate dark)
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.5);
    for (let i = 1; i < series.length; i++) {
      doc.line(
        xAt(i - 1),
        yAt(series[i - 1].profile_views),
        xAt(i),
        yAt(series[i].profile_views),
      );
    }

    // Quotation requests line (brand orange)
    doc.setDrawColor(235, 114, 21);
    doc.setLineWidth(0.6);
    for (let i = 1; i < series.length; i++) {
      doc.line(
        xAt(i - 1),
        yAt(series[i - 1].quotation_requests),
        xAt(i),
        yAt(series[i].quotation_requests),
      );
    }
    doc.setLineWidth(0.2);

    // X-axis sample labels (up to 6 evenly spaced)
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    const labelCount = Math.min(6, series.length);
    for (let k = 0; k < labelCount; k++) {
      const idx =
        labelCount === 1
          ? 0
          : Math.round((k / (labelCount - 1)) * (series.length - 1));
      doc.text(series[idx].label, xAt(idx), y + chartBoxH - 3, { align: "center" });
    }
  }

  y += chartBoxH + 4.5;

  // Legend
  doc.setFontSize(7.5);
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y - 2.3, 3.2, 2.2, "F");
  doc.setTextColor(71, 85, 105);
  doc.text("Profile Views", margin + 4.5, y);

  doc.setFillColor(235, 114, 21);
  doc.rect(margin + 32, y - 2.3, 3.2, 2.2, "F");
  doc.text("Quotation Requests", margin + 36.5, y);
  y += 8;

  // 3. RFQ & Quotation Performance + Response Performance (side-by-side)
  ensureSpace(46);
  const halfW = (contentWidth - 6) / 2;
  const rightX = margin + halfW + 6;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(12, 6, 0);
  doc.text("RFQ & Quotation Performance", margin, y);
  doc.text("Response Performance", rightX, y);
  y += 4.5;

  const leftRows: [string, string][] = [
    ["Total RFQs received", String(data.total_invitations)],
    ["Awaiting response", String(data.awaiting_response_count)],
    ["Quotations submitted", String(data.submitted_quotations)],
    ["Accepted quotations", String(data.accepted_quotations)],
    ["Rejected quotations", String(data.rejected_quotations)],
    ["Expired / unanswered RFQs", String(data.expired_or_unanswered_count)],
  ];

  const rightRows: [string, string][] = [
    ["Average response time", formatAvgResponse(data.avg_response_hours)],
    ["Response rate", `${data.response_rate_pct}%`],
    ["Pending RFQs", String(data.pending_rfqs_count)],
    [
      "Submitted within deadline",
      data.quotations_with_deadline_count > 0
        ? `${data.on_time_quotations_count} / ${data.quotations_with_deadline_count}`
        : "No deadlines set",
    ],
    ["Quotation acceptance rate", `${data.conversion_rate_pct}%`],
    ["Accepted quote volume", `${formatNumberAscii(data.accepted_volume_mad)} MAD`],
  ];

  doc.setFontSize(8.2);
  for (let i = 0; i < leftRows.length; i++) {
    const ry = y + i * 6;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text(leftRows[i][0], margin, ry + 3.8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(leftRows[i][1], margin + halfW - 1, ry + 3.8, { align: "right" });
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, ry + 5.5, margin + halfW, ry + 5.5);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text(rightRows[i][0], rightX, ry + 3.8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(rightRows[i][1], rightX + halfW - 1, ry + 3.8, { align: "right" });
    doc.line(rightX, ry + 5.5, rightX + halfW, ry + 5.5);
  }

  y += leftRows.length * 6 + 8;

  // 4. Product Performance Table
  ensureSpace(32);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(12, 6, 0);
  doc.text("Product Performance (Top Products)", margin, y);
  y += 4.5;

  const pCols = [margin, margin + 76, margin + 122, margin + 144, margin + 166];
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 6.8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text("Product", pCols[0] + 2, y + 4.5);
  doc.text("Category", pCols[1], y + 4.5);
  doc.text("Views", pCols[2], y + 4.5);
  doc.text("RFQs", pCols[3], y + 4.5);
  doc.text("Accepted", pCols[4], y + 4.5);
  y += 6.8;

  const topProducts = data.product_performance.slice(0, 10);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  if (topProducts.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.text("No product performance data for the selected filters.", margin + 2, y + 4.5);
    y += 7;
  } else {
    for (const p of topProducts) {
      ensureSpace(7);
      doc.setTextColor(15, 23, 42);
      const nameClip = sanitizePdfText(p.name).slice(0, 38);
      const catClip = sanitizePdfText(p.category_name).slice(0, 22);
      doc.text(nameClip, pCols[0] + 2, y + 4.3);
      doc.setTextColor(100, 116, 139);
      doc.text(catClip, pCols[1], y + 4.3);
      doc.setTextColor(15, 23, 42);
      doc.text(String(p.views), pCols[2], y + 4.3);
      doc.text(String(p.rfqs_count), pCols[3], y + 4.3);
      doc.text(String(p.accepted_quotations_count), pCols[4], y + 4.3);
      doc.setDrawColor(241, 245, 249);
      doc.line(margin, y + 6, margin + contentWidth, y + 6);
      y += 6.2;
    }
  }

  y += 7;

  // 5. Geographic Insights + Returns & Cancellations (side-by-side)
  ensureSpace(44);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(12, 6, 0);
  doc.text("Geographic Insights (Top Cities)", margin, y);
  doc.text("Returns & Cancellations", rightX, y);
  y += 4.5;

  let leftY = y;
  doc.setFontSize(8.2);
  if (data.top_cities.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text("No city RFQ data for this period.", margin, leftY + 4);
    leftY += 6;
  } else {
    for (const c of data.top_cities.slice(0, 6)) {
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text(sanitizePdfText(c.city), margin, leftY + 3.8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(`${c.invitations} RFQs (${c.share_pct}%)`, margin + halfW - 1, leftY + 3.8, {
        align: "right",
      });
      doc.setDrawColor(241, 245, 249);
      doc.line(margin, leftY + 5.5, margin + halfW, leftY + 5.5);
      leftY += 6;
    }
  }

  const returnRows: [string, string][] = [
    ["Return requests", String(data.total_returns)],
    ["Cancellation requests", String(data.cancellation_requests_count)],
    ["Incorrect specifications", String(data.return_reasons.incorrect_specifications)],
    ["Incorrect quantities", String(data.return_reasons.incorrect_quantities)],
    ["Damaged products", String(data.return_reasons.damaged_products)],
    ["Buyer requirement changes", String(data.return_reasons.buyer_requirement_changes)],
    ["Other reported reasons", String(data.return_reasons.other)],
  ];

  let rightY = y;
  for (const [label, val] of returnRows) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text(label, rightX, rightY + 3.8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(val, rightX + halfW - 1, rightY + 3.8, { align: "right" });
    doc.setDrawColor(241, 245, 249);
    doc.line(rightX, rightY + 5.5, rightX + halfW, rightY + 5.5);
    rightY += 6;
  }

  drawFooter();
  doc.save(`batimatch-analytics-${data.period_start}-to-${data.period_end}.pdf`);
}
