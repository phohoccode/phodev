import { Page, Text } from "zmp-ui";
import { EmptyState } from "@/components/feedback";
import { ProtectedPage } from "@/components/auth/protected-page";

export default function OrdersPage() { return <ProtectedPage><Page className="mini-page"><Text.Title size="large">Đơn mua</Text.Title><EmptyState title="Chưa có đơn hàng" message="Đơn mua sẽ được hiển thị tại đây." /></Page></ProtectedPage>; }
