import { Page, Text } from "zmp-ui";
import { EmptyState } from "@/components/feedback";

export default function CartPage() { return <Page className="mini-page"><Text.Title size="large">Giỏ hàng</Text.Title><EmptyState title="Giỏ hàng đang trống" message="Tính năng giỏ hàng sẽ được triển khai ở Phase 2." /></Page>; }
