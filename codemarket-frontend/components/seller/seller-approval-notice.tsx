import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock3, ShieldX } from "lucide-react";
import { StatusBadge } from "@/components/admin/status-badge";
import { buttonClassName } from "@/components/ui/button";
import {
  getSellerStatusDescription,
  getSellerStatusLabel,
} from "@/lib/seller-status";
import type { SellerStatus } from "@/types/seller";

const statusIcons = {
  pending: Clock3,
  approved: CheckCircle2,
  rejected: ShieldX,
  suspended: AlertTriangle,
} satisfies Record<SellerStatus, typeof Clock3>;

const statusBackgrounds: Record<SellerStatus, string> = {
  pending: "bg-acid",
  approved: "bg-grass",
  rejected: "bg-punch",
  suspended: "bg-punch",
};

export function SellerApprovalNotice({
  status,
  showProfileLink = false,
}: {
  status: SellerStatus;
  showProfileLink?: boolean;
}) {
  const Icon = statusIcons[status];

  return (
    <section
      className={`neo-card mb-6 ${statusBackgrounds[status]} p-5 sm:p-6`}
      aria-labelledby="seller-approval-status-title"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="grid h-12 w-12 shrink-0 place-items-center border-2 border-black bg-white shadow-brutal-sm">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <StatusBadge value={status} label={getSellerStatusLabel(status)} />
          <h2
            id="seller-approval-status-title"
            className="mt-3 text-xl font-black uppercase text-black"
          >
            Trạng thái hồ sơ người bán
          </h2>
          <p className="mt-2 max-w-3xl font-semibold text-black">
            {getSellerStatusDescription(status)}
          </p>
          {showProfileLink ? (
            <Link
              href="/seller/profile"
              className={buttonClassName("secondary", "mt-4 w-full sm:w-auto")}
            >
              Xem và cập nhật hồ sơ
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
