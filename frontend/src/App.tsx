import { lazy, Suspense } from "react";
import { MotionConfig } from "motion/react";
import { Navigate, Route, Routes } from "react-router-dom";
import { RequireRole } from "@/components/auth/RequireRole";
import { AuthProvider } from "@/lib/auth";
import { HomePage } from "@/pages/public/HomePage";
import { HowItWorksPage } from "@/pages/public/HowItWorksPage";
import { LoginPage } from "@/pages/public/LoginPage";
import { MaterialsPage } from "@/pages/public/MaterialsPage";
import { SupplierProfilePage as PublicSupplierProfilePage } from "@/pages/public/SupplierProfilePage";
import { SuppliersPage } from "@/pages/public/SuppliersPage";
import { BecomeSupplierPage } from "@/pages/public/BecomeSupplierPage";
import { AuthCallbackPage } from "@/pages/public/AuthCallbackPage";

const ChatWorkspacePage = lazy(() =>
  import("@/pages/app/ChatWorkspacePage").then((m) => ({ default: m.ChatWorkspacePage })),
);
const BuyerSupplierMapPage = lazy(() =>
  import("@/pages/app/BuyerSupplierMapPage").then((m) => ({ default: m.BuyerSupplierMapPage })),
);
const BuyerRfqsPage = lazy(() =>
  import("@/pages/app/BuyerRfqsPage").then((m) => ({ default: m.BuyerRfqsPage })),
);
const BuyerRfqDetailPage = lazy(() =>
  import("@/pages/app/BuyerRfqDetailPage").then((m) => ({ default: m.BuyerRfqDetailPage })),
);

const SupplierBuildingPhotosPage = lazy(() =>
  import("@/pages/supplier/SupplierBuildingPhotosPage").then((m) => ({ default: m.SupplierBuildingPhotosPage })),
);
const SupplierDashboardPage = lazy(() =>
  import("@/pages/supplier/SupplierDashboardPage").then((m) => ({
    default: m.SupplierDashboardPage,
  })),
);
const SupplierProfilePage = lazy(() =>
  import("@/pages/supplier/SupplierProfilePage").then((m) => ({
    default: m.SupplierProfilePage,
  })),
);
const SupplierProductsPage = lazy(() =>
  import("@/pages/supplier/SupplierProductsPage").then((m) => ({
    default: m.SupplierProductsPage,
  })),
);
const SupplierRequestsPage = lazy(() =>
  import("@/pages/supplier/SupplierRequestsPage").then((m) => ({
    default: m.SupplierRequestsPage,
  })),
);
const SupplierRequestDetailPage = lazy(() =>
  import("@/pages/supplier/SupplierRequestDetailPage").then((m) => ({
    default: m.SupplierRequestDetailPage,
  })),
);
const SupplierQuotationsPage = lazy(() =>
  import("@/pages/supplier/SupplierQuotationsPage").then((m) => ({
    default: m.SupplierQuotationsPage,
  })),
);
const SupplierReturnsPage = lazy(() =>
  import("@/pages/supplier/SupplierReturnsPage").then((m) => ({
    default: m.SupplierReturnsPage,
  })),
);
const SupplierAnalyticsPage = lazy(() =>
  import("@/pages/supplier/SupplierAnalyticsPage").then((m) => ({
    default: m.SupplierAnalyticsPage,
  })),
);

const AdminOverviewPage = lazy(() =>
  import("@/pages/admin/AdminOverviewPage").then((m) => ({ default: m.AdminOverviewPage })),
);
const AdminVerificationPage = lazy(() =>
  import("@/pages/admin/AdminVerificationPage").then((m) => ({
    default: m.AdminVerificationPage,
  })),
);
const AdminBuildingModelsPage = lazy(() =>
  import("@/pages/admin/AdminBuildingModelsPage").then((m) => ({ default: m.AdminBuildingModelsPage })),
);
const AdminSuppliersPage = lazy(() =>
  import("@/pages/admin/AdminSuppliersPage").then((m) => ({ default: m.AdminSuppliersPage })),
);
const AdminUsersPage = lazy(() =>
  import("@/pages/admin/AdminUsersPage").then((m) => ({ default: m.AdminUsersPage })),
);
const AdminCatalogPage = lazy(() =>
  import("@/pages/admin/AdminCatalogPage").then((m) => ({ default: m.AdminCatalogPage })),
);
const AdminRfqsPage = lazy(() =>
  import("@/pages/admin/AdminRfqsLogsPage").then((m) => ({ default: m.AdminRfqsPage })),
);
const AdminAuditLogsPage = lazy(() =>
  import("@/pages/admin/AdminRfqsLogsPage").then((m) => ({
    default: m.AdminAuditLogsPage,
  })),
);

function RouteFallback() {
  return (
    <div className="min-h-screen bg-offwhite flex items-center justify-center text-sm text-navy/65">
      Chargement...
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/suppliers" element={<SuppliersPage />} />
          <Route path="/suppliers/:slug" element={<PublicSupplierProfilePage />} />
          <Route path="/materials" element={<MaterialsPage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/become-a-supplier" element={<BecomeSupplierPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/app/chat" element={<ChatWorkspacePage />} />
          <Route path="/app/chat/:conversationId" element={<ChatWorkspacePage />} />
          <Route path="/app/rfqs" element={<BuyerRfqsPage />} />
          <Route path="/app/rfqs/:rfqId" element={<BuyerRfqDetailPage />} />
          <Route element={<RequireRole roles={["buyer"]} />}>
            <Route path="/app/suppliers/map" element={<BuyerSupplierMapPage />} />
          </Route>
          <Route element={<RequireRole roles={["supplier"]} />}>
            <Route path="/supplier/building-photos" element={<SupplierBuildingPhotosPage />} />
            <Route path="/supplier/dashboard" element={<SupplierDashboardPage />} />
            <Route path="/supplier/profile" element={<SupplierProfilePage />} />
            <Route path="/supplier/products" element={<SupplierProductsPage />} />
            <Route path="/supplier/requests" element={<SupplierRequestsPage />} />
            <Route path="/supplier/requests/:rfqId" element={<SupplierRequestDetailPage />} />
            <Route path="/supplier/quotations" element={<SupplierQuotationsPage />} />
            <Route path="/supplier/returns" element={<SupplierReturnsPage />} />
            <Route path="/supplier/analytics" element={<SupplierAnalyticsPage />} />
          </Route>
          <Route element={<RequireRole roles={["admin"]} />}>
            <Route path="/admin/dashboard" element={<AdminOverviewPage />} />
            <Route path="/admin/verification" element={<AdminVerificationPage />} />
            <Route path="/admin/building-models" element={<AdminBuildingModelsPage />} />
            <Route path="/admin/suppliers" element={<AdminSuppliersPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/catalog" element={<AdminCatalogPage />} />
            <Route path="/admin/rfqs" element={<AdminRfqsPage />} />
            <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </MotionConfig>
  );
}

export default App;
