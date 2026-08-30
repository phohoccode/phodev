import { Box, Button, Page, Text } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { useMiniAppAuth } from "@/services/auth";

function ProfileContent() {
  const { user, logout } = useMiniAppAuth();
  return <Page className="mini-page"><Text.Title size="large">Tài khoản</Text.Title><Box className="section-card"><Text.Title size="normal">{user?.fullName || user?.username || "Tài khoản CodeMarket"}</Text.Title><Text size="small">{user?.email}</Text><Button className="auth-logout" onClick={() => void logout()}>Đăng xuất</Button></Box></Page>;
}

export default function ProfilePage() { return <ProtectedPage><ProfileContent /></ProtectedPage>; }
