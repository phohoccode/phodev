import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Code2, Construction, ShieldCheck } from "lucide-react";
import { MaintenanceRetry } from "@/components/maintenance/maintenance-retry";
import { APP_NAME } from "@/lib/constants";
import { maintenanceApi } from "@/lib/maintenance";
import type { MaintenanceStatus } from "@/types/maintenance";

export const metadata: Metadata = {
  title: "Hệ thống đang bảo trì",
  description: "Hệ thống đang được nâng cấp và sẽ sớm hoạt động trở lại.",
  robots: { index: false, follow: false },
};

const fallbackStatus: MaintenanceStatus = {
  enabled: true,
  active: true,
  mode: "HARD",
  configuredMode: "HARD",
  state: "ACTIVE_HARD",
  message: null,
  startsAt: null,
  endsAt: null,
  blockedScopes: [],
  nextTransitionAt: null,
};

async function getMaintenanceStatus() {
  try {
    return (await maintenanceApi.publicStatus()).maintenance;
  } catch {
    return null;
  }
}

export default async function MaintenancePage() {
  const status = await getMaintenanceStatus();
  if (status && !status.enabled) redirect("/");

  return (
    <div className="relative grid min-h-dvh overflow-hidden bg-canvas px-4 py-8 sm:px-6 lg:px-8">
      <div
        aria-hidden="true"
        className="absolute -left-8 top-12 h-28 w-28 rotate-6 border-2 border-black bg-cyber shadow-brutal-lg sm:h-40 sm:w-40"
      />
      <div
        aria-hidden="true"
        className="absolute -right-10 bottom-10 h-28 w-28 -rotate-6 border-2 border-black bg-punch shadow-brutal-lg sm:h-44 sm:w-44"
      />

      <main className="relative z-10 m-auto w-full max-w-3xl">
        <div className="border-2 border-black bg-white p-5 shadow-brutal-lg sm:p-8">
          <div className="flex flex-col gap-5 border-b-2 border-black pb-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
                <Code2 aria-hidden="true" className="h-6 w-6" />
              </span>
              <p className="break-words text-lg font-black uppercase text-black sm:text-xl">
                {APP_NAME}
              </p>
            </div>
            <span className="inline-flex w-fit items-center gap-2 border-2 border-black bg-acid px-3 py-2 text-xs font-black uppercase shadow-brutal-sm">
              <Construction aria-hidden="true" className="h-4 w-4" />
              Đang nâng cấp
            </span>
          </div>

          <div className="py-7 sm:py-10">
            <p className="text-xs font-black uppercase tracking-widest text-muted">
              Thông báo hệ thống
            </p>
            <h1 className="mt-3 break-words text-3xl font-black uppercase leading-tight text-black sm:text-5xl">
              Hệ thống đang bảo trì
            </h1>
            <p className="mt-4 max-w-2xl text-base font-semibold leading-7 text-muted sm:text-lg">
              Chúng tôi đang thực hiện nâng cấp để mang đến trải nghiệm ổn định
              hơn. Vui lòng quay lại sau.
            </p>

            <MaintenanceRetry initialStatus={status ?? fallbackStatus} />
          </div>

          <div className="flex items-start gap-3 border-t-2 border-black pt-5">
            <ShieldCheck
              aria-hidden="true"
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <p className="text-sm font-bold leading-6 text-muted">
              Phiên đăng nhập và dữ liệu trong giỏ hàng của bạn được giữ nguyên.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
