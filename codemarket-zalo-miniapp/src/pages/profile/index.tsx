import { Box, Icon, Page, Text, useNavigate } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { useMiniAppAuth } from "@/services/auth";
import { ROUTES } from "@/constants/routes";
import { ProfileAvatar } from "@/components/profile-avatar";

function ProfileContent() {
  const { user, logout } = useMiniAppAuth();
  const navigate = useNavigate();
  const displayName = user?.fullName || user?.username || "Tài khoản CodeMarket";
  const menuItem = (icon: "zi-list-1" | "zi-clock-1" | "zi-warning-circle" | "zi-user", label: string, onClick: () => void) => <button className="flex min-h-12 w-full items-center justify-between border-t border-line px-4 text-left text-ink" type="button" onClick={onClick}><span className="flex min-w-0 flex-1 items-center gap-2.5 break-words text-sm font-medium leading-tight"><Icon className="shrink-0 text-brand" icon={icon} />{label}</span><span className="shrink-0 text-lg text-muted" aria-hidden="true"><Icon icon="zi-arrow-right" /></span></button>;
  const menuClass = "mb-3.5 overflow-hidden rounded-mini-lg border border-line bg-surface p-0 shadow-mini-soft";
  return <Page className="min-h-page w-full min-w-0"><div className="mb-3.5 flex min-w-0 items-center gap-3 rounded-mini-lg bg-gradient-to-br from-[#155fc5] to-[#1d7be4] p-[18px] text-white shadow-[0_10px_22px_rgba(18,100,216,0.18)]"><ProfileAvatar src={user?.avatarUrl} name={displayName} /><div className="min-w-0 flex-1"><span className="block break-words text-lg font-semibold leading-tight">{displayName}</span><span className="mt-1 block break-words text-xs leading-tight text-white/80">{user?.email}</span></div></div><Box className={menuClass}><span className="block px-4 pb-2 pt-4 text-xs font-semibold uppercase tracking-wide text-muted">Mua hàng</span>{menuItem("zi-list-1", "Đơn mua", () => navigate(ROUTES.orders))}{menuItem("zi-clock-1", "Hoàn tiền", () => navigate(ROUTES.refunds))}{menuItem("zi-warning-circle", "Tranh chấp", () => navigate(ROUTES.disputes))}</Box><Box className={menuClass}><span className="block px-4 pb-2 pt-4 text-xs font-semibold uppercase tracking-wide text-muted">Tài khoản</span><div className="flex min-h-12 w-full items-center border-t border-line px-4 text-left text-ink"><span className="flex min-w-0 flex-1 items-center gap-2.5 break-words text-sm font-medium leading-tight"><Icon className="shrink-0 text-brand" icon="zi-user" />{user?.role.name === "user" ? "Tài khoản CodeMarket" : `Tài khoản ${user?.role.name}`}</span></div><button className="flex min-h-12 w-full items-center justify-between border-t border-line px-4 text-left text-ink" type="button" onClick={() => void logout()}><span className="flex min-w-0 flex-1 items-center gap-2.5 break-words text-sm font-medium leading-tight"><Icon className="shrink-0 text-brand" icon="zi-leave" />Đăng xuất</span><span className="shrink-0 text-lg text-muted" aria-hidden="true"><Icon icon="zi-arrow-right" /></span></button></Box></Page>;
}

export default function ProfilePage() { return <ProtectedPage><ProfileContent /></ProtectedPage>; }
