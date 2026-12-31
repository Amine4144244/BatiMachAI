import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  Info,
  Loader2,
  MapPin,
  MessageSquare,
  Package,
  RotateCcw,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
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
import { Input, Select } from "@/components/ui/Input";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import { Tooltip } from "@/components/ui/tooltip";
import {
  downloadAnalyticsCsv,
  downloadAnalyticsPdf,
  type AnalyticsRangeKey,
  type AnalyticsRfqStatusFilter,
  type KpiMetric,
  type ProductPerformancePoint,
  type SupplierAnalyticsData,
} from "@/lib/analyticsExport";
import { apiFetch } from "@/lib/api";

const RANGE_OPTIONS: { value: AnalyticsRangeKey; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "year", label: "This year" },
  { value: "custom", label: "Custom date range" },
];

const STATUS_OPTIONS: { value: AnalyticsRfqStatusFilter; label: string }[] = [
  { value: "all", label: "All RFQ statuses" },
  { value: "pending", label: "Awaiting response" },
  { value: "quoted", label: "Quoted" },
  { value: "accepted", label: "Accepted" },
  { value: "declined", label: "Declined" },
  { value: "expired", label: "Expired" },
  { value: "cancelled", label: "Cancelled" },
];

const activityChartConfig = {
  profile_views: { label: "Profile Views", color: "#0F172A" },
  quotation_requests: { label: "Quotation Requests", color: "#EB7215" },
} satisfies ChartConfig;

const funnelChartConfig = {
  count: { label: "Count", color: "#EB7215" },
} satisfies ChartConfig;

const cityChartConfig = {
  invitations: { label: "Quotation Requests", color: "#EB7215" },
} satisfies ChartConfig;

type ProductSortKey = "views" | "rfqs_count" | "accepted_quotations_count";

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function defaultCustomStart(): string {
  const d = new Date();
  d.setDate(d.getDate() - 29);
  return toIsoDate(d);
}

function defaultCustomEnd(): string {
  return toIsoDate(new Date());
}

function formatHours(hours: number | null): string {
  if (hours === null) return "—";
  if (hours < 1) {
    const mins = Math.max(1, Math.round(hours * 60));
    return `${mins} min`;
  }
  if (hours < 24) {
    const rounded = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
    return `${rounded} ${Number(rounded) === 1 ? "hour" : "hours"}`;
  }
  const days = (hours / 24).toFixed(1);
  return `${days} days`;
}

function formatMad(raw: string | number): string {
  const value = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(value)) return "0 MAD";
  return `${value.toLocaleString("en-US", { maximumFractionDigits: 0 })} MAD`;
}

function MetricHelp({ text }: { text: string }) {
  return (
    <Tooltip content={text} side="top">
      <button
        type="button"
        aria-label={text}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted/70 hover:text-[#0C0600] focus:outline-none focus:ring-2 focus:ring-[#EB7215]/40"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </Tooltip>
  );
}

function KpiCard({
  title,
  metric,
  comparisonLabel,
  tooltip,
  icon,
  iconClassName,
}: {
  title: string;
  metric: KpiMetric;
  comparisonLabel: string;
  tooltip: string;
  icon: React.ReactNode;
  iconClassName: string;
}) {
  const pct = metric.change_pct;
  const isPositive = pct !== null && pct > 0;
  const isNegative = pct !== null && pct < 0;

  return (
    <Card className="transition-colors hover:border-black/[0.14]">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-muted">{title}</span>
            <MetricHelp text={tooltip} />
          </div>
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconClassName}`}
          >
            {icon}
          </span>
        </div>

        <div className="mt-3 font-heading text-3xl font-bold tracking-tight tabular-nums text-[#0C0600]">
          {metric.value.toLocaleString("en-US")}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
          {pct !== null ? (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold tabular-nums ${
                isPositive
                  ? "bg-[#26865B]/10 text-[#26865B]"
                  : isNegative
                    ? "bg-[#D9534F]/10 text-[#D9534F]"
                    : "bg-tint text-muted"
              }`}
            >
              {isPositive ? (
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
              ) : isNegative ? (
                <TrendingDown className="h-3 w-3" aria-hidden="true" />
              ) : null}
              {isPositive ? `+${pct}%` : `${pct}%`}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-tint px-2 py-0.5 font-medium text-muted">
              No prior baseline
            </span>
          )}
          <span className="text-[11px] text-muted">{comparisonLabel}</span>
        </div>
      </CardContent>
    </Card>
  );
}

export function SupplierAnalyticsPage() {
  const [rangeKey, setRangeKey] = useState<AnalyticsRangeKey>("30d");
  const [customStart, setCustomStart] = useState<string>(defaultCustomStart);
  const [customEnd, setCustomEnd] = useState<string>(defaultCustomEnd);
  const [categorySlug, setCategorySlug] = useState<string>("");
  const [rfqStatus, setRfqStatus] = useState<AnalyticsRfqStatusFilter>("all");

  const [sortKey, setSortKey] = useState<ProductSortKey>("rfqs_count");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<"pdf" | "csv" | null>(null);
  const [exportNotice, setExportNotice] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  const customRangeInvalid =
    rangeKey === "custom" && Boolean(customStart && customEnd && customStart > customEnd);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [exportMenuOpen]);

  useEffect(() => {
    if (!exportNotice) return;
    const timer = window.setTimeout(() => setExportNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [exportNotice]);

  const queryPath = useMemo(() => {
    const params = new URLSearchParams();
    params.set("range", rangeKey);
    if (rangeKey === "custom") {
      if (customStart) params.set("start_date", customStart);
      if (customEnd) params.set("end_date", customEnd);
    }
    if (categorySlug) params.set("category_slug", categorySlug);
    if (rfqStatus !== "all") params.set("rfq_status", rfqStatus);
    return `/api/supplier/analytics?${params.toString()}`;
  }, [rangeKey, customStart, customEnd, categorySlug, rfqStatus]);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["supplier", "analytics", rangeKey, customStart, customEnd, categorySlug, rfqStatus],
    queryFn: () => apiFetch<SupplierAnalyticsData>(queryPath),
    enabled: !customRangeInvalid,
    placeholderData: (prev) => prev,
  });

  const hasActiveFilters =
    rangeKey !== "30d" || categorySlug !== "" || rfqStatus !== "all";

  const resetFilters = () => {
    setRangeKey("30d");
    setCustomStart(defaultCustomStart());
    setCustomEnd(defaultCustomEnd());
    setCategorySlug("");
    setRfqStatus("all");
  };

  const activeCategoryLabel = useMemo(() => {
    if (!categorySlug) return "All categories";
    const found = data?.available_categories.find((c) => c.slug === categorySlug);
    return found ? found.name : categorySlug;
  }, [categorySlug, data?.available_categories]);

  const activeStatusLabel = useMemo(() => {
    return STATUS_OPTIONS.find((s) => s.value === rfqStatus)?.label ?? "All RFQ statuses";
  }, [rfqStatus]);

  const handleExport = async (format: "pdf" | "csv") => {
    if (!data || exportingFormat) return;
    setExportMenuOpen(false);
    setExportingFormat(format);
    setExportNotice(null);
    const context = {
      categoryLabel: activeCategoryLabel,
      statusLabel: activeStatusLabel,
    };
    try {
      if (format === "csv") {
        downloadAnalyticsCsv(data, context);
        setExportNotice({
          type: "success",
          message: `CSV report downloaded for ${data.period_label}.`,
        });
      } else {
        await downloadAnalyticsPdf(data, context);
        setExportNotice({
          type: "success",
          message: `PDF report downloaded for ${data.period_label}.`,
        });
      }
    } catch (err) {
      setExportNotice({
        type: "error",
        message:
          err instanceof Error
            ? `Export failed: ${err.message}`
            : "Unable to generate the analytics export. Please try again.",
      });
    } finally {
      setExportingFormat(null);
    }
  };

  const toggleProductSort = (key: ProductSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sortedProducts = useMemo<ProductPerformancePoint[]>(() => {
    const items = [...(data?.product_performance ?? [])];
    items.sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      if (diff !== 0) return sortDir === "desc" ? -diff : diff;
      return a.name.localeCompare(b.name);
    });
    return items;
  }, [data?.product_performance, sortKey, sortDir]);

  const topPerformerIds = useMemo(() => {
    const scored = (data?.product_performance ?? []).filter(
      (p) => p.rfqs_count > 0 || p.accepted_quotations_count > 0 || p.views > 0,
    );
    const ranked = [...scored].sort(
      (a, b) =>
        b.accepted_quotations_count * 5 +
        b.rfqs_count * 3 +
        b.views -
        (a.accepted_quotations_count * 5 + a.rfqs_count * 3 + a.views),
    );
    return new Set(ranked.slice(0, 2).map((p) => p.product_id));
  }, [data?.product_performance]);

  const productInsights = useMemo(() => {
    const list = data?.product_performance ?? [];
    if (list.length === 0) return [];
    const insights: { label: string; detail: string; tone: "neutral" | "orange" | "verified" }[] =
      [];

    const mostViewed = [...list].sort((a, b) => b.views - a.views)[0];
    if (mostViewed && mostViewed.views > 0) {
      insights.push({
        label: "Most viewed",
        detail: `${mostViewed.name} (${mostViewed.views} ${mostViewed.views === 1 ? "view" : "views"})`,
        tone: "neutral",
      });
    }

    const mostRfqs = [...list].sort((a, b) => b.rfqs_count - a.rfqs_count)[0];
    if (mostRfqs && mostRfqs.rfqs_count > 0) {
      insights.push({
        label: "Most RFQs",
        detail: `${mostRfqs.name} (${mostRfqs.rfqs_count} ${mostRfqs.rfqs_count === 1 ? "RFQ" : "RFQs"})`,
        tone: "verified",
      });
    }

    const highViewLowRfq = [...list]
      .filter((p) => p.views >= 3 && (p.rfqs_count === 0 || p.views >= p.rfqs_count * 4))
      .sort((a, b) => b.views - a.views)[0];
    if (highViewLowRfq) {
      insights.push({
        label: "High views, low RFQs",
        detail: `${highViewLowRfq.name} (${highViewLowRfq.views} views, ${highViewLowRfq.rfqs_count} RFQs) — review pricing or specs`,
        tone: "orange",
      });
    }

    return insights;
  }, [data?.product_performance]);

  const activityHasValues = useMemo(
    () =>
      (data?.activity_series ?? []).some(
        (pt) => pt.profile_views > 0 || pt.quotation_requests > 0,
      ),
    [data?.activity_series],
  );

  const funnelData = useMemo(() => {
    if (!data) return [];
    return [
      { stage: "RFQs received", count: data.total_invitations, fill: "#0F172A" },
      { stage: "Quotations submitted", count: data.submitted_quotations, fill: "#EB7215" },
      { stage: "Quotations accepted", count: data.accepted_quotations, fill: "#26865B" },
    ];
  }, [data]);

  const returnReasonsList = useMemo(() => {
    if (!data) return [];
    const r = data.return_reasons;
    return [
      { key: "spec", label: "Incorrect product specifications", count: r.incorrect_specifications },
      { key: "qty", label: "Incorrect quantities", count: r.incorrect_quantities },
      { key: "dmg", label: "Damaged products", count: r.damaged_products },
      { key: "req", label: "Buyer changes of requirements", count: r.buyer_requirement_changes },
      { key: "other", label: "Other reported reasons", count: r.other },
    ];
  }, [data]);

  const renderSortIcon = (key: ProductSortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-muted/60" aria-hidden="true" />;
    }
    return sortDir === "desc" ? (
      <ArrowDown className="h-3.5 w-3.5 text-[#EB7215]" aria-hidden="true" />
    ) : (
      <ArrowUp className="h-3.5 w-3.5 text-[#EB7215]" aria-hidden="true" />
    );
  };

  const submissionRatePct =
    data && data.total_invitations > 0
      ? Math.round((data.submitted_quotations / data.total_invitations) * 1000) / 10
      : 0;

  return (
    <SupplierLayout>
      <div className="space-y-6">
        {/* 1. Page Header, Date Filters & Download Options */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em] text-[#0C0600]">
                Analytics
              </h1>
              {isFetching && !isLoading && (
                <span className="inline-flex items-center gap-1 rounded-full bg-tint px-2.5 py-0.5 text-[11px] font-medium text-muted">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Updating
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-muted">
              Track your business performance and measure your growth on BatiMatch.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Date Range Select */}
            <div className="relative flex items-center">
              <Calendar
                className="pointer-events-none absolute left-3 h-4 w-4 text-muted"
                aria-hidden="true"
              />
              <Select
                aria-label="Date range"
                value={rangeKey}
                onChange={(e) => setRangeKey(e.target.value as AnalyticsRangeKey)}
                className="h-9 w-auto min-w-[175px] pl-9 pr-8 py-1.5 text-sm font-medium"
              >
                {RANGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>

            {/* Download Analytics Dropdown */}
            <div className="relative" ref={exportMenuRef}>
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="h-9"
                disabled={!data || isLoading || customRangeInvalid || exportingFormat !== null}
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => setExportMenuOpen((prev) => !prev)}
              >
                {exportingFormat ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                {exportingFormat === "pdf"
                  ? "Generating PDF..."
                  : exportingFormat === "csv"
                    ? "Exporting CSV..."
                    : "Download Analytics"}
                <ChevronDown className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
              </Button>

              {exportMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-black/[0.1] bg-white p-1.5 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExport("pdf")}
                    className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-tint"
                  >
                    <FileText
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#EB7215]"
                      aria-hidden="true"
                    />
                    <div>
                      <div className="text-xs font-semibold text-[#0C0600]">Download PDF</div>
                      <div className="text-[11px] text-muted">
                        Formatted report for current filters
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExport("csv")}
                    className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-tint"
                  >
                    <FileSpreadsheet
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#26865B]"
                      aria-hidden="true"
                    />
                    <div>
                      <div className="text-xs font-semibold text-[#0C0600]">Download CSV</div>
                      <div className="text-[11px] text-muted">
                        Structured spreadsheet data
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Filter Bar (Custom Date Inputs + Category + RFQ Status + Reset) */}
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-black/[0.08] bg-white px-4 py-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-muted">
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            Filters
          </div>

          {rangeKey === "custom" && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <span>From</span>
                <Input
                  type="date"
                  value={customStart}
                  max={customEnd || undefined}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="h-8 w-auto py-1 text-xs"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <span>To</span>
                <Input
                  type="date"
                  value={customEnd}
                  min={customStart || undefined}
                  max={defaultCustomEnd()}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-8 w-auto py-1 text-xs"
                />
              </label>
            </div>
          )}

          <Select
            aria-label="Filter by product category"
            value={categorySlug}
            onChange={(e) => setCategorySlug(e.target.value)}
            className="h-8 w-auto min-w-[165px] py-1 text-xs font-medium"
          >
            <option value="">All product categories</option>
            {(data?.available_categories ?? []).map((cat) => (
              <option key={cat.slug} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by RFQ status"
            value={rfqStatus}
            onChange={(e) => setRfqStatus(e.target.value as AnalyticsRfqStatusFilter)}
            className="h-8 w-auto min-w-[155px] py-1 text-xs font-medium"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#A7510F] hover:bg-[#FDF1E8] transition-colors"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reset filters
            </button>
          )}

          {data && (
            <span className="ml-auto text-[11px] text-muted tabular-nums">
              {data.period_start} — {data.period_end}
            </span>
          )}
        </div>

        {/* Custom Range Validation Alert */}
        {customRangeInvalid && (
          <div className="flex items-center gap-2 rounded-xl border border-error/25 bg-error/5 px-4 py-3 text-xs font-medium text-error">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            The start date must be earlier than or equal to the end date.
          </div>
        )}

        {/* Export Feedback Banner */}
        {exportNotice && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
              exportNotice.type === "success"
                ? "border-[#26865B]/25 bg-[#26865B]/8 text-[#1C6645]"
                : "border-error/25 bg-error/5 text-error"
            }`}
          >
            <div className="flex items-center gap-2">
              {exportNotice.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{exportNotice.message}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setExportNotice(null)}
              className="rounded p-0.5 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Loading State */}
        {isLoading && !data && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-32 w-full rounded-2xl" />
              <Skeleton className="h-32 w-full rounded-2xl" />
              <Skeleton className="h-32 w-full rounded-2xl" />
              <Skeleton className="h-32 w-full rounded-2xl" />
            </div>
            <Skeleton className="h-80 w-full rounded-2xl" />
            <div className="grid gap-4 lg:grid-cols-12">
              <Skeleton className="h-72 w-full rounded-2xl lg:col-span-7" />
              <Skeleton className="h-72 w-full rounded-2xl lg:col-span-5" />
            </div>
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        )}

        {/* Error State */}
        {isError && !data && (
          <ErrorState
            message={
              error instanceof Error
                ? error.message
                : "Unable to load supplier analytics."
            }
            onRetry={() => void refetch()}
          />
        )}

        {data && (
          <>
            {/* 2. Overview — Four Primary KPI Cards */}
            <section aria-label="Key Performance Indicators">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                  title="Profile Views"
                  metric={data.profile_views}
                  comparisonLabel={data.comparison_label}
                  tooltip="Total visits to your public BatiMatch supplier profile during the selected period."
                  icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                  iconClassName="bg-tint text-[#0F172A]"
                />
                <KpiCard
                  title="Quotation Requests"
                  metric={data.quotation_requests}
                  comparisonLabel={data.comparison_label}
                  tooltip="Total RFQ invitations received from buyers matching your active filters."
                  icon={<FileText className="h-4 w-4" aria-hidden="true" />}
                  iconClassName="bg-[#FDF1E8] text-[#EB7215]"
                />
                <KpiCard
                  title="Responses Sent"
                  metric={data.responses_sent}
                  comparisonLabel={data.comparison_label}
                  tooltip="Number of received quotation requests you answered (quoted or declined)."
                  icon={<MessageSquare className="h-4 w-4" aria-hidden="true" />}
                  iconClassName="bg-sky-500/10 text-sky-700"
                />
                <KpiCard
                  title="Accepted Quotations"
                  metric={data.accepted_quotations_kpi}
                  comparisonLabel={data.comparison_label}
                  tooltip="Quotations accepted by buyers on BatiMatch. Represents accepted offers, not verified completed transactions."
                  icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
                  iconClassName="bg-[#26865B]/10 text-[#26865B]"
                />
              </div>
            </section>

            {/* 3. Activity Overview */}
            <section aria-label="Activity Overview">
              <Card>
                <CardHeader className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <CardTitle>Activity Overview</CardTitle>
                      <MetricHelp text="Compares supplier profile discovery (Profile Views) with incoming commercial demand (Quotation Requests) over the selected date range." />
                    </div>
                    <CardDescription>
                      Profile views and quotation requests over time ({data.period_label.toLowerCase()})
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <Badge variant="neutral">{data.profile_views.value} views</Badge>
                    <Badge variant="orange">{data.quotation_requests.value} RFQs</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  {!activityHasValues ? (
                    <div className="flex h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-black/[0.1] bg-tint/40 px-4 text-center">
                      <p className="text-sm font-semibold text-[#0C0600]">
                        No activity recorded in this period
                      </p>
                      <p className="mt-1 max-w-md text-xs text-muted">
                        Profile views and quotation requests will appear here as buyers discover your
                        profile and send RFQs.
                      </p>
                    </div>
                  ) : (
                    <ChartContainer
                      config={activityChartConfig}
                      className="h-[290px] w-full aspect-auto"
                    >
                      <LineChart
                        data={data.activity_series}
                        margin={{ top: 10, right: 14, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid vertical={false} strokeDasharray="3 3" />
                        <XAxis
                          dataKey="label"
                          tickLine={false}
                          axisLine={false}
                          tickMargin={8}
                          minTickGap={24}
                        />
                        <YAxis
                          tickLine={false}
                          axisLine={false}
                          allowDecimals={false}
                          width={34}
                        />
                        <ChartTooltip
                          content={<ChartTooltipContent indicator="line" />}
                        />
                        <ChartLegend content={<ChartLegendContent />} />
                        <Line
                          type="monotone"
                          dataKey="profile_views"
                          stroke="var(--color-profile_views)"
                          strokeWidth={2.25}
                          dot={{ r: 2.5 }}
                          activeDot={{ r: 5 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="quotation_requests"
                          stroke="var(--color-quotation_requests)"
                          strokeWidth={2.5}
                          dot={{ r: 2.5 }}
                          activeDot={{ r: 5 }}
                        />
                      </LineChart>
                    </ChartContainer>
                  )}
                </CardContent>
              </Card>
            </section>

            {/* 4. RFQ and Quotation Performance */}
            <section aria-label="RFQ and Quotation Performance">
              <Card>
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <CardTitle>RFQ and Quotation Performance</CardTitle>
                      <MetricHelp text="Tracks how incoming RFQs progress from receipt to submitted quotations and buyer-accepted offers." />
                    </div>
                    <CardDescription>
                      Pipeline breakdown and conversion funnel for {data.period_label.toLowerCase()}
                    </CardDescription>
                  </div>
                  {Number(data.accepted_volume_mad) > 0 && (
                    <Badge variant="verified">
                      Accepted quote value: {formatMad(data.accepted_volume_mad)}
                    </Badge>
                  )}
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid gap-6 lg:grid-cols-12">
                    {/* Left: 6 Structured Metrics + Response Rate Progress Bar */}
                    <div className="space-y-5 lg:col-span-7">
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-black/[0.07] bg-tint/40 p-3.5">
                          <div className="text-[11px] font-medium text-muted">
                            Total RFQs received
                          </div>
                          <div className="mt-1 font-heading text-xl font-bold tabular-nums text-[#0C0600]">
                            {data.total_invitations}
                          </div>
                        </div>
                        <div className="rounded-xl border border-black/[0.07] bg-tint/40 p-3.5">
                          <div className="text-[11px] font-medium text-muted">
                            Awaiting response
                          </div>
                          <div className="mt-1 font-heading text-xl font-bold tabular-nums text-[#EB7215]">
                            {data.awaiting_response_count}
                          </div>
                        </div>
                        <div className="rounded-xl border border-black/[0.07] bg-tint/40 p-3.5">
                          <div className="text-[11px] font-medium text-muted">
                            Quotations submitted
                          </div>
                          <div className="mt-1 font-heading text-xl font-bold tabular-nums text-[#0C0600]">
                            {data.submitted_quotations}
                          </div>
                        </div>
                        <div className="rounded-xl border border-black/[0.07] bg-tint/40 p-3.5">
                          <div className="text-[11px] font-medium text-muted">
                            Accepted quotations
                          </div>
                          <div className="mt-1 font-heading text-xl font-bold tabular-nums text-[#26865B]">
                            {data.accepted_quotations}
                          </div>
                        </div>
                        <div className="rounded-xl border border-black/[0.07] bg-tint/40 p-3.5">
                          <div className="text-[11px] font-medium text-muted">
                            Rejected quotations
                          </div>
                          <div className="mt-1 font-heading text-xl font-bold tabular-nums text-[#D9534F]">
                            {data.rejected_quotations}
                          </div>
                        </div>
                        <div className="rounded-xl border border-black/[0.07] bg-tint/40 p-3.5">
                          <div className="text-[11px] font-medium text-muted">
                            Expired / unanswered
                          </div>
                          <div className="mt-1 font-heading text-xl font-bold tabular-nums text-muted">
                            {data.expired_or_unanswered_count}
                          </div>
                        </div>
                      </div>

                      {/* Response-rate Progress Bar */}
                      <div className="rounded-xl border border-black/[0.08] bg-white p-4">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#0C0600]">
                            Response rate
                          </span>
                          <span className="font-heading font-bold tabular-nums text-[#0C0600]">
                            {data.response_rate_pct}%
                            <span className="ml-1.5 font-sans font-normal text-muted">
                              ({data.responded_invitations} of {data.total_invitations} RFQs)
                            </span>
                          </span>
                        </div>
                        <div
                          className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-tint"
                          role="progressbar"
                          aria-valuenow={data.response_rate_pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className="h-full rounded-full bg-[#EB7215] transition-all duration-300"
                            style={{ width: `${Math.min(100, Math.max(0, data.response_rate_pct))}%` }}
                          />
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                          <span>Quotation submission rate: {submissionRatePct}%</span>
                          <span>Acceptance rate (of submitted): {data.conversion_rate_pct}%</span>
                        </div>
                      </div>
                    </div>

                    {/* Right: 3-Step Visual Quotation Conversion Funnel */}
                    <div className="flex flex-col justify-between rounded-xl border border-black/[0.08] bg-tint/30 p-4 lg:col-span-5">
                      <div>
                        <div className="text-xs font-semibold text-[#0C0600]">
                          Quotation Conversion Funnel
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted">
                          RFQs received → Quotations submitted → Quotations accepted
                        </p>
                      </div>

                      {data.total_invitations === 0 ? (
                        <div className="flex h-[175px] items-center justify-center text-xs text-muted">
                          No RFQs recorded in this period.
                        </div>
                      ) : (
                        <ChartContainer
                          config={funnelChartConfig}
                          className="mt-3 h-[185px] w-full aspect-auto"
                        >
                          <BarChart
                            data={funnelData}
                            layout="vertical"
                            margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                          >
                            <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                            <XAxis
                              type="number"
                              tickLine={false}
                              axisLine={false}
                              allowDecimals={false}
                            />
                            <YAxis
                              type="category"
                              dataKey="stage"
                              tickLine={false}
                              axisLine={false}
                              width={126}
                              tick={{ fontSize: 11 }}
                            />
                            <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                            <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={24}>
                              {funnelData.map((entry) => (
                                <Cell key={entry.stage} fill={entry.fill} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ChartContainer>
                      )}
                    </div>
                  </div>

                  {/* Distinction between accepted quotations and completed transactions */}
                  <div className="flex items-start gap-2.5 rounded-xl border border-black/[0.07] bg-tint/40 px-3.5 py-2.5 text-xs text-muted">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F172A]" aria-hidden="true" />
                    <span>
                      <strong className="font-semibold text-[#0C0600]">Commercial note:</strong>{" "}
                      Accepted quotations indicate offers approved by buyers on BatiMatch. They are
                      not recorded as completed commercial transactions or verified revenue unless
                      fulfillment and payment are independently confirmed.
                    </span>
                  </div>
                </CardContent>
              </Card>
            </section>

            {/* 5. Response Performance */}
            <section aria-label="Response Performance">
              <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <CardTitle>Response Performance</CardTitle>
                      <MetricHelp text="Measures how quickly and reliably you respond to buyer RFQs and requested deadlines." />
                    </div>
                    <CardDescription>
                      Speed, reliability, and open actions across your incoming RFQ queue
                    </CardDescription>
                  </div>
                  <Link
                    to="/supplier/requests"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0C0600] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#EB7215]"
                  >
                    {data.pending_rfqs_count > 0
                      ? `Respond to ${data.pending_rfqs_count} pending ${data.pending_rfqs_count === 1 ? "RFQ" : "RFQs"}`
                      : "Open RFQ Management"}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-black/[0.08] bg-white p-4">
                      <div className="flex items-center justify-between text-xs text-muted">
                        <span>Average response time</span>
                        <Clock className="h-4 w-4 text-[#EB7215]" aria-hidden="true" />
                      </div>
                      <div className="mt-2 font-heading text-2xl font-bold tabular-nums text-[#0C0600]">
                        {formatHours(data.avg_response_hours)}
                      </div>
                      <p className="mt-1 text-[11px] text-muted">
                        From RFQ receipt to first response
                      </p>
                    </div>

                    <div className="rounded-xl border border-black/[0.08] bg-white p-4">
                      <div className="flex items-center justify-between text-xs text-muted">
                        <span>Response rate</span>
                        <CheckCircle2 className="h-4 w-4 text-[#26865B]" aria-hidden="true" />
                      </div>
                      <div className="mt-2 font-heading text-2xl font-bold tabular-nums text-[#0C0600]">
                        {data.response_rate_pct}%
                      </div>
                      <p className="mt-1 text-[11px] text-muted">
                        {data.responded_invitations} answered out of {data.total_invitations}
                      </p>
                    </div>

                    <div className="rounded-xl border border-black/[0.08] bg-white p-4">
                      <div className="flex items-center justify-between text-xs text-muted">
                        <span>Pending RFQs</span>
                        <FileText className="h-4 w-4 text-[#0F172A]" aria-hidden="true" />
                      </div>
                      <div className="mt-2 font-heading text-2xl font-bold tabular-nums text-[#0C0600]">
                        {data.pending_rfqs_count}
                      </div>
                      <p className="mt-1 text-[11px] text-muted">
                        Currently awaiting your quotation
                      </p>
                    </div>

                    <div className="rounded-xl border border-black/[0.08] bg-white p-4">
                      <div className="flex items-center justify-between text-xs text-muted">
                        <span>Submitted within deadline</span>
                        <Calendar className="h-4 w-4 text-[#26865B]" aria-hidden="true" />
                      </div>
                      <div className="mt-2 font-heading text-2xl font-bold tabular-nums text-[#0C0600]">
                        {data.quotations_with_deadline_count > 0 ? (
                          <>
                            {data.on_time_quotations_count}
                            <span className="ml-1 text-sm font-medium text-muted">
                              / {data.quotations_with_deadline_count}
                            </span>
                          </>
                        ) : (
                          "—"
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-muted">
                        {data.quotations_with_deadline_count > 0
                          ? "Quotations sent on or before buyer deadline"
                          : "No RFQs with deadlines in this period"}
                      </p>
                    </div>
                  </div>

                  {/* Contextual Actionable Insights */}
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="flex items-center gap-2.5 rounded-xl bg-tint/60 px-3.5 py-2.5 text-xs text-[#0C0600]">
                      <Clock className="h-4 w-4 shrink-0 text-[#EB7215]" aria-hidden="true" />
                      <span>
                        {data.avg_response_hours !== null
                          ? `Your average response time is ${formatHours(data.avg_response_hours)}.`
                          : "Submit responses to incoming RFQs to measure your average response time."}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 rounded-xl bg-tint/60 px-3.5 py-2.5 text-xs text-[#0C0600]">
                      <MessageSquare className="h-4 w-4 shrink-0 text-[#0F172A]" aria-hidden="true" />
                      <span>
                        {data.pending_rfqs_count > 0
                          ? `You have ${data.pending_rfqs_count} quotation ${data.pending_rfqs_count === 1 ? "request" : "requests"} awaiting a response.`
                          : "You have no pending quotation requests awaiting a response."}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </section>

            {/* 6. Product Performance */}
            <section aria-label="Product Performance">
              <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <CardTitle>Product Performance</CardTitle>
                      <MetricHelp text="Shows product page views, quotation requests linked to each product, and buyer-accepted quotations." />
                    </div>
                    <CardDescription>
                      Identify which products attract views, drive RFQs, and convert to accepted
                      offers
                    </CardDescription>
                  </div>
                  <Select
                    aria-label="Filter product performance by category"
                    value={categorySlug}
                    onChange={(e) => setCategorySlug(e.target.value)}
                    className="h-8 w-auto min-w-[175px] py-1 text-xs font-medium"
                  >
                    <option value="">All categories</option>
                    {data.available_categories.map((cat) => (
                      <option key={cat.slug} value={cat.slug}>
                        {cat.name}
                      </option>
                    ))}
                  </Select>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Product Insights Row */}
                  {productInsights.length > 0 && (
                    <div className="grid gap-2.5 md:grid-cols-3">
                      {productInsights.map((insight) => (
                        <div
                          key={insight.label}
                          className="rounded-xl border border-black/[0.07] bg-tint/40 px-3.5 py-2.5"
                        >
                          <Badge variant={insight.tone}>{insight.label}</Badge>
                          <p className="mt-1.5 text-xs font-medium text-[#0C0600]">
                            {insight.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {sortedProducts.length === 0 ? (
                    <EmptyState
                      title="No products to display"
                      description="No active products match your selected category filter. Add catalogue products or clear the category filter."
                      action={
                        categorySlug ? (
                          <Button variant="outline" size="sm" onClick={() => setCategorySlug("")}>
                            Show all categories
                          </Button>
                        ) : (
                          <Link
                            to="/supplier/products"
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#0C0600] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EB7215]"
                          >
                            Manage catalogue
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        )
                      }
                    />
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-black/[0.08]">
                      <table className="w-full min-w-[560px] text-left text-sm">
                        <thead className="border-b border-black/[0.08] bg-tint/60 text-xs font-semibold text-muted">
                          <tr>
                            <th className="px-4 py-3">Product</th>
                            <th className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => toggleProductSort("views")}
                                className="inline-flex items-center gap-1 hover:text-[#0C0600]"
                              >
                                Views
                                {renderSortIcon("views")}
                              </button>
                            </th>
                            <th className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => toggleProductSort("rfqs_count")}
                                className="inline-flex items-center gap-1 hover:text-[#0C0600]"
                              >
                                RFQs
                                {renderSortIcon("rfqs_count")}
                              </button>
                            </th>
                            <th className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => toggleProductSort("accepted_quotations_count")}
                                className="inline-flex items-center gap-1 hover:text-[#0C0600]"
                              >
                                Accepted Quotations
                                {renderSortIcon("accepted_quotations_count")}
                              </button>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06] bg-white">
                          {sortedProducts.map((product) => {
                            const isTop = topPerformerIds.has(product.product_id);
                            const productHref = data.supplier_slug
                              ? `/suppliers/${data.supplier_slug}?product=${product.product_id}#product-${product.product_id}`
                              : null;

                            return (
                              <tr
                                key={product.product_id}
                                className="transition-colors hover:bg-tint/35"
                              >
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-black/[0.07] bg-tint/50">
                                      {product.image_url ? (
                                        <img
                                          src={product.image_url}
                                          alt={product.name}
                                          className="h-full w-full object-contain p-1"
                                          loading="lazy"
                                        />
                                      ) : (
                                        <Package
                                          className="h-4 w-4 text-muted"
                                          aria-hidden="true"
                                        />
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        {productHref ? (
                                          <Link
                                            to={productHref}
                                            className="truncate font-semibold text-[#0C0600] hover:text-[#EB7215] hover:underline"
                                          >
                                            {product.name}
                                          </Link>
                                        ) : (
                                          <span className="truncate font-semibold text-[#0C0600]">
                                            {product.name}
                                          </span>
                                        )}
                                        {isTop && (
                                          <Badge variant="orange">Top performer</Badge>
                                        )}
                                      </div>
                                      <div className="text-xs text-muted">
                                        {product.category_name}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-right font-medium tabular-nums text-[#0C0600]">
                                  {product.views}
                                </td>
                                <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0C0600]">
                                  {product.rfqs_count}
                                </td>
                                <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#26865B]">
                                  {product.accepted_quotations_count}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>

            {/* 7. Geographic Insights */}
            <section aria-label="Geographic Insights">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-[#EB7215]" aria-hidden="true" />
                    <CardTitle>Geographic Insights</CardTitle>
                    <MetricHelp text="Shows delivery cities where your quotation requests originate so you can prioritize logistics and delivery-zone coverage." />
                  </div>
                  <CardDescription>
                    Top cities by RFQ volume and share of demand ({data.period_label.toLowerCase()})
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {data.top_cities.length === 0 ? (
                    <div className="flex h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-black/[0.1] bg-tint/40 px-4 text-center">
                      <p className="text-sm font-semibold text-[#0C0600]">
                        No geographic demand data yet
                      </p>
                      <p className="mt-1 max-w-md text-xs text-muted">
                        City-level RFQ distribution will appear here once buyers send quotation
                        requests for this period.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-6 lg:grid-cols-12">
                      <div className="lg:col-span-7">
                        <ChartContainer
                          config={cityChartConfig}
                          className="h-[250px] w-full aspect-auto"
                        >
                          <BarChart
                            data={data.top_cities}
                            layout="vertical"
                            margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
                          >
                            <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                            <XAxis
                              type="number"
                              tickLine={false}
                              axisLine={false}
                              allowDecimals={false}
                            />
                            <YAxis
                              type="category"
                              dataKey="city"
                              tickLine={false}
                              axisLine={false}
                              width={110}
                              tick={{ fontSize: 12 }}
                            />
                            <ChartTooltip content={<ChartTooltipContent />} />
                            <Bar
                              dataKey="invitations"
                              fill="var(--color-invitations)"
                              radius={[0, 6, 6, 0]}
                              barSize={20}
                            />
                          </BarChart>
                        </ChartContainer>
                      </div>

                      <div className="space-y-2.5 lg:col-span-5">
                        {data.top_cities.map((city, idx) => (
                          <div
                            key={city.city}
                            className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.07] bg-tint/35 px-3.5 py-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-bold text-[#0C0600] ring-1 ring-black/[0.08]">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="truncate text-sm font-semibold text-[#0C0600]">
                                  {city.city}
                                </div>
                                <div className="text-[11px] text-muted">
                                  {city.accepted} accepted{" "}
                                  {city.accepted === 1 ? "quotation" : "quotations"}
                                </div>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-sm font-bold tabular-nums text-[#0C0600]">
                                {city.invitations}{" "}
                                <span className="text-xs font-normal text-muted">
                                  {city.invitations === 1 ? "RFQ" : "RFQs"}
                                </span>
                              </div>
                              <div className="text-[11px] font-semibold tabular-nums text-[#EB7215]">
                                {city.share_pct}%
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>

            {/* 8. Returns and Cancellations (Secondary Section) */}
            <section aria-label="Returns and Cancellations">
              <Card className="border-black/[0.07] bg-white/80">
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <RotateCcw className="h-4 w-4 text-muted" aria-hidden="true" />
                      <CardTitle className="text-base">Returns and Cancellations</CardTitle>
                      <MetricHelp text="Operational tracking of buyer-reported return notices and cancelled RFQs. Reported reasons reflect buyer submissions without attributing fault." />
                    </div>
                    <CardDescription>
                      Secondary operational summary for {data.period_label.toLowerCase()}
                    </CardDescription>
                  </div>
                  <Link
                    to="/supplier/returns"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#A7510F] hover:text-[#EB7215]"
                  >
                    Manage return requests
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </CardHeader>
                <CardContent>
                  {data.total_returns === 0 && data.cancellation_requests_count === 0 ? (
                    <div className="flex items-start gap-3 rounded-xl border border-dashed border-black/[0.1] bg-tint/35 px-4 py-5">
                      <ShieldAlert
                        className="mt-0.5 h-5 w-5 shrink-0 text-muted"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#0C0600]">
                          No returns or cancellations recorded
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          No buyer return notices or cancelled RFQs were logged for the selected
                          date range and filters. Reported return reasons will appear here
                          automatically if any are submitted.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-5 lg:grid-cols-12">
                      <div className="grid gap-3 sm:grid-cols-2 lg:col-span-5">
                        <div className="rounded-xl border border-black/[0.07] bg-tint/40 p-4">
                          <div className="text-xs font-medium text-muted">Return requests</div>
                          <div className="mt-1.5 font-heading text-2xl font-bold tabular-nums text-[#0C0600]">
                            {data.total_returns}
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <Badge variant={data.open_returns > 0 ? "pending" : "neutral"}>
                              {data.open_returns} open
                            </Badge>
                            <Badge variant="verified">{data.resolved_returns} resolved</Badge>
                          </div>
                        </div>

                        <div className="rounded-xl border border-black/[0.07] bg-tint/40 p-4">
                          <div className="text-xs font-medium text-muted">
                            Cancellation requests
                          </div>
                          <div className="mt-1.5 font-heading text-2xl font-bold tabular-nums text-[#0C0600]">
                            {data.cancellation_requests_count}
                          </div>
                          <p className="mt-1.5 text-[11px] text-muted">
                            RFQs cancelled by buyers in period
                          </p>
                        </div>
                      </div>

                      <div className="rounded-xl border border-black/[0.07] bg-white p-4 lg:col-span-7">
                        <div className="text-xs font-semibold text-[#0C0600]">
                          Reported return reasons
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted">
                          Categorized as reported by buyers; does not assign fault to either party.
                        </p>
                        <div className="mt-3 divide-y divide-black/[0.06]">
                          {returnReasonsList.map((item) => (
                            <div
                              key={item.key}
                              className="flex items-center justify-between py-2 text-xs"
                            >
                              <span className="text-muted">{item.label}</span>
                              <span className="font-semibold tabular-nums text-[#0C0600]">
                                {item.count}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>
          </>
        )}
      </div>
    </SupplierLayout>
  );
}
