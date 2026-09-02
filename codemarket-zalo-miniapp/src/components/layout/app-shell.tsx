import { App, SnackbarProvider, ZMPRouter, useLocation } from "zmp-ui";
import { getZaloTheme } from "@/services/zalo/runtime";
import { AppErrorBoundary } from "@/components/feedback/app-error-boundary";
import { BottomNav } from "./bottom-nav";
import { MobileHeader } from "./mobile-header";
import { AppRouter } from "@/app/router";
import { MiniAppAuthProvider } from "@/services/auth";
import { DevAuthIndicator } from "@/components/auth/dev-auth-indicator";
import { ROUTES } from "@/constants/routes";

function AppSurface() {
  const { pathname } = useLocation();
  const isFocusedCheckout = pathname === ROUTES.checkout;

  return (
    <>
      <MobileHeader />
      <main
        className={`safe-area-main mx-auto w-full min-w-0 sm:max-w-mini ${
          isFocusedCheckout
            ? "safe-area-main-without-bottom-nav"
            : "safe-area-main-with-bottom-nav"
        }`}
      >
        <AppRouter />
      </main>
      {!isFocusedCheckout ? <BottomNav /> : null}
    </>
  );
}

export function AppShell() {
  return (
    <App theme={getZaloTheme()}>
      <SnackbarProvider>
        <MiniAppAuthProvider>
          <ZMPRouter>
            <AppErrorBoundary>
              <div className="mini-app-shell min-h-screen min-w-0 bg-canvas font-sans">
                <DevAuthIndicator />
                <AppSurface />
              </div>
            </AppErrorBoundary>
          </ZMPRouter>
        </MiniAppAuthProvider>
      </SnackbarProvider>
    </App>
  );
}
