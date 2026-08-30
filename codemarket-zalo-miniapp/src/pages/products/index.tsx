import { Box, Button, Page, Text, useNavigate } from "zmp-ui";
import { EmptyState } from "@/components/feedback";
import { ROUTES } from "@/constants/routes";

export default function ProductsPage() {
  const navigate = useNavigate();
  return <Page className="mini-page"><Box className="section-card"><Text.Title size="large">Sản phẩm</Text.Title><Text size="small">Danh mục sản phẩm số sẽ được kết nối ở Phase 2.</Text></Box><EmptyState title="Chưa có sản phẩm để hiển thị" message="Hãy quay lại sau nhé." /><Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.productDetail("demo"))}>Xem route chi tiết mẫu</Button></Page>;
}
