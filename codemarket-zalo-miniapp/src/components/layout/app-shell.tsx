import { App, SnackbarProvider, ZMPRouter } from "zmp-ui";
import { getZaloTheme } from "@/services/zalo/runtime";
import { AppErrorBoundary } from "@/components/feedback/app-error-boundary";
import { BottomNav } from "./bottom-nav";
import { MobileHeader } from "./mobile-header";
import { AppRouter } from "@/app/router";

export function AppShell() {
  return (
    <App theme={getZaloTheme()}>
      <SnackbarProvider>
        <ZMPRouter>
          <AppErrorBoundary>
            <div className="mini-app-shell">
              <MobileHeader />
              <main className="mini-app-main"><AppRouter /></main>
              <BottomNav />
            </div>
          </AppErrorBoundary>
        </ZMPRouter>
      </SnackbarProvider>
    </App>
  );
}
