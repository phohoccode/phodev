import { Page, Text } from "zmp-ui";
import { EmptyState } from "@/components/feedback";

export default function OrdersPage() { return <Page className="mini-page"><Text.Title size="large">Đơn mua</Text.Title><EmptyState title="Chưa có đơn hàng" message="Đơn mua sẽ được hiển thị sau khi kết nối tài khoản." /></Page>; }
