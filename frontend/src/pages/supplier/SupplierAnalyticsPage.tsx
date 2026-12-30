import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Clock,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Inbox,
  MapPin,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Label,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import { SupplierLayout } from "@/components/layout/SupplierLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import {
  downloadAnalyticsCsv,
  downloadAnalyticsPdf,
  type SupplierAnalyticsData,
} from "@/lib/analyticsExport";
import { apiFetch } from "@/lib/api";

const activityChartConfig = {
  invitations: { label: "Demandes reçues", color: "#0F172A" },
  quotations: { label: "Devis soumis", color: "#EB7215" },
  accepted: { label: "Devis acceptés", color: "#26865B" },
} satisfies ChartConfig;

const volumeChartConfig = {
  volume: { label: "Volume accepté (MAD)", color: "#EB7215" },
} satisfies ChartConfig;

const funnelChartConfig = {
  count: { label: "Nombre", color: "#EB7215" },
} satisfies ChartConfig;

const quoteStatusChartConfig = {
  accepted: { label: "Acceptés", color: "#26865B" },
  submitted: { label: "Soumis", color: "#EB7215" },
  declined: { label: "Déclinés", color: "#D9534F" },
  other: { label: "Expirés / Retirés", color: "#94A3B8" },
} satisfies ChartConfig;

const cityChartConfig = {
  invitations: { label: "Demandes", color: "#0F172A" },
  accepted: { label: "Devis acceptés", color: "#EB7215" },
} satisfies ChartConfig;

function formatMad(raw: string | number): string {
  const value = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(value)) return "0 MAD";
  return `${value.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} MAD`;
}

export function SupplierAnalyticsPage() {
  const [trendMode, setTrendMode] = useState<"activity" | "volume">("activity");
  const [exportingPdf, setExportingPdf] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["supplier", "analytics"],
    queryFn: () => apiFetch<SupplierAnalyticsData>("/api/supplier/analytics"),
  });

  const handleExportCsv = () => {
    if (!data) return;
    downloadAnalyticsCsv(data);
  };

  const handleExportPdf = async () => {
    if (!data || exportingPdf) return;
    setExportingPdf(true);
    try {
      await downloadAnalyticsPdf(data);
    } finally {
      setExportingPdf(false);
    }
  };

  const monthlyData = (data?.monthly_activity ?? []).map((pt) => ({
    label: pt.label,
    invitations: pt.invitations,
    quotations: pt.quotations,
    accepted: pt.accepted,
    volume: Number(pt.accepted_volume_mad) || 0,
  }));

  const funnelData = data
    ? [
        { stage: "Reçues", count: data.total_invitations, fill: "#0F172A" },
        { stage: "Répondues", count: data.responded_invitations, fill: "#475569" },
        { stage: "Devis soumis", count: data.submitted_quotations, fill: "#EB7215" },
        { stage: "Acceptés", count: data.accepted_quotations, fill: "#26865B" },
      ]
    : [];

  const quoteCounts = data?.quotation_status_counts ?? {};
  const quotePieData = [
    { key: "accepted", name: "Acceptés", value: quoteCounts.accepted ?? 0, fill: "#26865B" },
    { key: "submitted", name: "Soumis", value: quoteCounts.submitted ?? 0, fill: "#EB7215" },
    { key: "declined", name: "Déclinés", value: quoteCounts.declined ?? 0, fill: "#D9534F" },
    {
      key: "other",
      name: "Expirés / Retirés",
      value: (quoteCounts.expired ?? 0) + (quoteCounts.withdrawn ?? 0),
      fill: "#94A3B8",
    },
  ].filter((slice) => slice.value > 0);

  const totalQuotesForPie = quotePieData.reduce((acc, s) => acc + s.value, 0);
  const topCities = data?.top_cities ?? [];

  return (
    <SupplierLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
              Analytique fournisseur
            </h1>
            <p className="mt-1 text-sm text-muted">
              Indicateurs et graphiques calculés en direct à partir de vos demandes, devis et
              retours enregistrés.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!data || isLoading}
              onClick={handleExportCsv}
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#26865B]" aria-hidden="true" />
              Exporter CSV
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!data || isLoading || exportingPdf}
              onClick={() => void handleExportPdf()}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {exportingPdf ? "Génération PDF..." : "Exporter PDF"}
            </Button>
            <Link
              to="/supplier/requests"
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0C0600] hover:border-[#EB7215]/70 transition-colors"
            >
              Demandes reçues
              <ArrowUpRight className="h-3.5 w-3.5 text-[#EB7215]" />
            </Link>
            <Link
              to="/supplier/returns"
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0C0600] hover:border-[#EB7215]/70 transition-colors"
            >
              Retours
              <ArrowUpRight className="h-3.5 w-3.5 text-[#EB7215]" />
            </Link>
          </div>
        </div>

        {isLoading && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
            <Skeleton className="h-80 w-full rounded-2xl" />
            <div className="grid gap-4 lg:grid-cols-12">
              <Skeleton className="h-72 w-full rounded-2xl lg:col-span-7" />
              <Skeleton className="h-72 w-full rounded-2xl lg:col-span-5" />
            </div>
          </div>
        )}

        {isError && (
          <ErrorState
            message={error instanceof Error ? error.message : "Erreur de chargement."}
            onRetry={() => void refetch()}
          />
        )}

        {data && (
          <>
            {/* Top KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted">Demandes reçues</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-tint text-[#0F172A]">
                      <Inbox className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="mt-3 font-heading text-2xl font-bold tabular-nums text-[#0C0600]">
                    {data.total_invitations}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-muted">
                    <Badge variant="neutral">{data.response_rate_pct}% répondues</Badge>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted">Devis acceptés</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#26865B]/10 text-[#26865B]">
                      <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="mt-3 font-heading text-2xl font-bold tabular-nums text-[#0C0600]">
                    {data.accepted_quotations}
                    <span className="ml-1.5 text-sm font-medium text-muted">
                      / {data.submitted_quotations}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-muted">
                    <Badge variant="verified">{data.conversion_rate_pct}% conversion</Badge>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted">Volume accepté (TTC)</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF1E8] text-[#EB7215]">
                      <TrendingUp className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="mt-3 font-heading text-2xl font-bold tabular-nums text-[#0C0600]">
                    {formatMad(data.accepted_volume_mad)}
                  </div>
                  <div className="mt-1.5 text-xs text-muted">
                    Cumul des devis validés par les acheteurs
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted">Temps moyen de réponse</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-tint text-[#475569]">
                      <Clock className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="mt-3 font-heading text-2xl font-bold tabular-nums text-[#0C0600]">
                    {data.avg_response_hours !== null ? `${data.avg_response_hours} h` : "—"}
                  </div>
                  <div className="mt-1.5 text-xs text-muted">
                    Entre réception du RFQ et réponse envoyée
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Primary 6-Month Trend Chart */}
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-black/[0.06] pb-4">
                <div>
                  <CardTitle>Évolution sur les 6 derniers mois</CardTitle>
                  <CardDescription>
                    {trendMode === "activity"
                      ? "Suivi mensuel des demandes reçues, devis soumis et devis acceptés"
                      : "Montant TTC mensuel des devis acceptés (en MAD)"}
                  </CardDescription>
                </div>
                <div
                  className="inline-flex rounded-xl bg-tint p-1 ring-1 ring-black/[0.06] self-start sm:self-auto"
                  role="tablist"
                  aria-label="Mode du graphique mensuel"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={trendMode === "activity"}
                    onClick={() => setTrendMode("activity")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      trendMode === "activity"
                        ? "bg-white text-[#0C0600] shadow-xs"
                        : "text-muted hover:text-[#0C0600]"
                    }`}
                  >
                    Activité
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={trendMode === "volume"}
                    onClick={() => setTrendMode("volume")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      trendMode === "volume"
                        ? "bg-white text-[#0C0600] shadow-xs"
                        : "text-muted hover:text-[#0C0600]"
                    }`}
                  >
                    Volume (MAD)
                  </button>
                </div>
              </CardHeader>

              <CardContent className="pt-5">
                {trendMode === "activity" ? (
                  <ChartContainer
                    config={activityChartConfig}
                    className="aspect-auto h-[280px] w-full"
                  >
                    <AreaChart
                      data={monthlyData}
                      margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="fillInvitations" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0F172A" stopOpacity={0.18} />
                          <stop offset="95%" stopColor="#0F172A" stopOpacity={0.01} />
                        </linearGradient>
                        <linearGradient id="fillQuotations" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#EB7215" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#EB7215" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="fillAccepted" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#26865B" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#26865B" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tickMargin={10}
                      />
                      <YAxis
                        allowDecimals={false}
                        tickLine={false}
                        axisLine={false}
                        tickMargin={8}
                      />
                      <ChartTooltip content={<ChartTooltipContent indicator="dot" />} />
                      <Area
                        dataKey="invitations"
                        type="monotone"
                        fill="url(#fillInvitations)"
                        stroke="var(--color-invitations)"
                        strokeWidth={2}
                      />
                      <Area
                        dataKey="quotations"
                        type="monotone"
                        fill="url(#fillQuotations)"
                        stroke="var(--color-quotations)"
                        strokeWidth={2}
                      />
                      <Area
                        dataKey="accepted"
                        type="monotone"
                        fill="url(#fillAccepted)"
                        stroke="var(--color-accepted)"
                        strokeWidth={2}
                      />
                      <ChartLegend content={<ChartLegendContent />} />
                    </AreaChart>
                  </ChartContainer>
                ) : (
                  <ChartContainer
                    config={volumeChartConfig}
                    className="aspect-auto h-[280px] w-full"
                  >
                    <BarChart
                      data={monthlyData}
                      margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                    >
                      <CartesianGrid vertical={false} strokeDasharray="3 3" />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tickMargin={10}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tickMargin={8}
                        tickFormatter={(v: number) =>
                          v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                        }
                      />
                      <ChartTooltip
                        content={
                          <ChartTooltipContent
                            indicator="dashed"
                            formatter={(val) => (
                              <div className="flex w-full items-center justify-between gap-4">
                                <span className="text-[#64748B]">Volume accepté</span>
                                <span className="font-mono font-semibold tabular-nums text-[#0C0600]">
                                  {formatMad(val)}
                                </span>
                              </div>
                            )}
                          />
                        }
                      />
                      <Bar
                        dataKey="volume"
                        fill="var(--color-volume)"
                        radius={[8, 8, 0, 0]}
                        maxBarSize={48}
                      />
                    </BarChart>
                  </ChartContainer>
                )}
              </CardContent>
            </Card>

            {/* Middle Grid: Conversion Funnel + Quotation Status Donut */}
            <div className="grid gap-4 lg:grid-cols-12">
              <Card className="lg:col-span-7 flex flex-col">
                <CardHeader>
                  <CardTitle>Entonnoir de conversion RFQ</CardTitle>
                  <CardDescription>
                    Passage des demandes reçues jusqu&apos;aux devis acceptés
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex-1">
                  <ChartContainer
                    config={funnelChartConfig}
                    className="aspect-auto h-[240px] w-full"
                  >
                    <BarChart
                      data={funnelData}
                      margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid vertical={false} strokeDasharray="3 3" />
                      <XAxis
                        dataKey="stage"
                        tickLine={false}
                        axisLine={false}
                        tickMargin={10}
                      />
                      <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                      <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
                      <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={54}>
                        {funnelData.map((entry) => (
                          <Cell key={entry.stage} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ChartContainer>
                </CardContent>
                <CardFooter className="text-xs text-muted">
                  <span>
                    Réponse : <strong className="text-ink">{data.response_rate_pct}%</strong>
                  </span>
                  <span>
                    Conversion devis :{" "}
                    <strong className="text-success">{data.conversion_rate_pct}%</strong>
                  </span>
                </CardFooter>
              </Card>

              <Card className="lg:col-span-5 flex flex-col">
                <CardHeader>
                  <CardTitle>Répartition des devis</CardTitle>
                  <CardDescription>Statut actuel de l&apos;ensemble des offres soumises</CardDescription>
                </CardHeader>
                <CardContent className="flex-1 flex items-center justify-center">
                  {totalQuotesForPie === 0 ? (
                    <div className="py-10 text-center text-xs text-muted">
                      Aucun devis soumis pour le moment.
                    </div>
                  ) : (
                    <ChartContainer
                      config={quoteStatusChartConfig}
                      className="aspect-square max-h-[240px] w-full"
                    >
                      <PieChart>
                        <ChartTooltip
                          cursor={false}
                          content={<ChartTooltipContent hideLabel />}
                        />
                        <Pie
                          data={quotePieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={58}
                          outerRadius={86}
                          strokeWidth={3}
                          stroke="#ffffff"
                        >
                          {quotePieData.map((slice) => (
                            <Cell key={slice.key} fill={slice.fill} />
                          ))}
                          <Label
                            content={({ viewBox }) => {
                              if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                                return (
                                  <text
                                    x={viewBox.cx}
                                    y={viewBox.cy}
                                    textAnchor="middle"
                                    dominantBaseline="middle"
                                  >
                                    <tspan
                                      x={viewBox.cx}
                                      y={viewBox.cy}
                                      className="fill-[#0C0600] text-2xl font-bold"
                                    >
                                      {totalQuotesForPie}
                                    </tspan>
                                    <tspan
                                      x={viewBox.cx}
                                      y={(viewBox.cy || 0) + 20}
                                      className="fill-[#64748B] text-[11px]"
                                    >
                                      devis
                                    </tspan>
                                  </text>
                                );
                              }
                              return null;
                            }}
                          />
                        </Pie>
                      </PieChart>
                    </ChartContainer>
                  )}
                </CardContent>
                {totalQuotesForPie > 0 && (
                  <CardFooter className="flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
                    {quotePieData.map((slice) => (
                      <div key={slice.key} className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-[3px]"
                          style={{ backgroundColor: slice.fill }}
                        />
                        <span>{slice.name}</span>
                        <strong className="font-mono tabular-nums text-ink">{slice.value}</strong>
                      </div>
                    ))}
                  </CardFooter>
                )}
              </Card>
            </div>

            {/* Bottom Grid: Demand by City + Performance & Returns Health */}
            <div className="grid gap-4 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[#EB7215]" aria-hidden="true" />
                    <CardTitle>Demandes par ville de chantier</CardTitle>
                  </div>
                  <CardDescription>
                    Villes générant le plus de sollicitations et de devis acceptés
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {topCities.length === 0 ? (
                    <div className="py-10 text-center text-xs text-muted">
                      Aucune donnée géographique disponible pour l&apos;instant.
                    </div>
                  ) : (
                    <ChartContainer
                      config={cityChartConfig}
                      className="aspect-auto h-[230px] w-full"
                    >
                      <BarChart
                        data={topCities}
                        layout="vertical"
                        margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
                      >
                        <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                        <XAxis
                          type="number"
                          allowDecimals={false}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          dataKey="city"
                          type="category"
                          tickLine={false}
                          axisLine={false}
                          width={100}
                        />
                        <ChartTooltip content={<ChartTooltipContent indicator="dot" />} />
                        <Bar
                          dataKey="invitations"
                          fill="var(--color-invitations)"
                          radius={[0, 6, 6, 0]}
                          barSize={14}
                        />
                        <Bar
                          dataKey="accepted"
                          fill="var(--color-accepted)"
                          radius={[0, 6, 6, 0]}
                          barSize={14}
                        />
                        <ChartLegend content={<ChartLegendContent />} />
                      </BarChart>
                    </ChartContainer>
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-5 flex flex-col">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <RotateCcw className="h-4 w-4 text-[#EB7215]" aria-hidden="true" />
                    <CardTitle>Qualité &amp; suivi des retours</CardTitle>
                  </div>
                  <CardDescription>
                    Synthèse de réactivité et signalements après acceptation
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex-1 space-y-5">
                  <div className="space-y-3">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-ink">Taux de réponse aux RFQs</span>
                        <span className="font-mono font-semibold tabular-nums text-ink">
                          {data.response_rate_pct}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-tint">
                        <div
                          className="h-full rounded-full bg-[#0F172A] transition-all"
                          style={{ width: `${Math.min(100, Math.max(0, data.response_rate_pct))}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-ink">Taux de conversion devis</span>
                        <span className="font-mono font-semibold tabular-nums text-success">
                          {data.conversion_rate_pct}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-tint">
                        <div
                          className="h-full rounded-full bg-[#26865B] transition-all"
                          style={{
                            width: `${Math.min(100, Math.max(0, data.conversion_rate_pct))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-black/[0.06]">
                    <div className="rounded-xl bg-tint p-3 text-center">
                      <div className="text-[11px] text-muted">Total retours</div>
                      <div className="mt-1 font-heading text-lg font-bold tabular-nums text-ink">
                        {data.total_returns}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#FDF1E8]/70 p-3 text-center">
                      <div className="text-[11px] text-[#A7510F]">À traiter</div>
                      <div className="mt-1 font-heading text-lg font-bold tabular-nums text-[#EB7215]">
                        {data.open_returns}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#26865B]/10 p-3 text-center">
                      <div className="text-[11px] text-[#26865B]">Résolus</div>
                      <div className="mt-1 font-heading text-lg font-bold tabular-nums text-[#26865B]">
                        {data.resolved_returns}
                      </div>
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="text-xs">
                  <span className="text-muted">Conditions claires = moins de retours</span>
                  <Link
                    to="/supplier/returns"
                    className="font-semibold text-[#EB7215] hover:underline"
                  >
                    Gérer les retours →
                  </Link>
                </CardFooter>
              </Card>
            </div>
          </>
        )}
      </div>
    </SupplierLayout>
  );
}
