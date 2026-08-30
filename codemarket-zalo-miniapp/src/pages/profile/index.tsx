import { Page, Text } from "zmp-ui";
import { EmptyState } from "@/components/feedback";

export default function ProfilePage() { return <Page className="mini-page"><Text.Title size="large">Tài khoản</Text.Title><EmptyState title="Chưa đăng nhập" message="Đăng nhập Zalo và liên kết CodeMarket sẽ được triển khai ở Phase 2." /></Page>; }
