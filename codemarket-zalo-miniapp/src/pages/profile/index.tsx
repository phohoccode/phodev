import { Box, Icon, Page, Text, useNavigate } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { useMiniAppAuth } from "@/services/auth";
import { ROUTES } from "@/constants/routes";
import { ProfileAvatar } from "@/components/profile-avatar";

function ProfileContent() {
  const { user, logout } = useMiniAppAuth();
  const navigate = useNavigate();
  const displayName = user?.fullName || user?.username || "Tài khoản CodeMarket";
  const menuItem = (icon: "zi-list-1" | "zi-clock-1" | "zi-warning-circle" | "zi-user", label: string, onClick: () => void) => <button className="profile-menu__item" type="button" onClick={onClick}><span><Icon icon={icon} />{label}</span><span className="profile-menu__arrow" aria-hidden="true"><Icon icon="zi-arrow-right" /></span></button>;
  return <Page className="mini-page"><div className="profile-hero"><ProfileAvatar src={user?.avatarUrl} name={displayName} /><div><span className="profile-hero__name">{displayName}</span><span className="profile-hero__meta">{user?.email}</span></div></div><Box className="section-card profile-menu"><span className="profile-menu__label">Mua hàng</span>{menuItem("zi-list-1", "Đơn mua", () => navigate(ROUTES.orders))}{menuItem("zi-clock-1", "Hoàn tiền", () => navigate(ROUTES.refunds))}{menuItem("zi-warning-circle", "Tranh chấp", () => navigate(ROUTES.disputes))}</Box><Box className="section-card profile-menu"><span className="profile-menu__label">Tài khoản</span><div className="profile-menu__item profile-menu__item--static"><span><Icon icon="zi-user" />{user?.role.name === "user" ? "Tài khoản CodeMarket" : `Tài khoản ${user?.role.name}`}</span></div><button className="profile-menu__item" type="button" onClick={() => void logout()}><span><Icon icon="zi-leave" />Đăng xuất</span><span className="profile-menu__arrow" aria-hidden="true"><Icon icon="zi-arrow-right" /></span></button></Box></Page>;
}

export default function ProfilePage() { return <ProtectedPage><ProfileContent /></ProtectedPage>; }
