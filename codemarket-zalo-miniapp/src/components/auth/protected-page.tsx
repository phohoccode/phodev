import type { PropsWithChildren } from "react";
import { Page } from "zmp-ui";
import { AuthPrompt } from "./auth-prompt";
import { AuthInitializing, useMiniAppAuth } from "@/services/auth";

export function ProtectedPage({ children }: PropsWithChildren) {
  const { state } = useMiniAppAuth();
  if (state === "INITIALIZING")
    return (
      <Page className="min-h-page w-full min-w-0">
        <AuthInitializing />
      </Page>
    );
  if (state === "AUTHENTICATED") return <>{children}</>;
  return (
    <Page className="min-h-page w-full min-w-0">
      <AuthPrompt />
    </Page>
  );
}
