import { Box, Button, Page, Text } from "zmp-ui";
import { useNavigate, useParams } from "zmp-ui";
import { EmptyState } from "@/components/feedback";
import { displayRouteParam } from "@/utils/route";

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  return <Page className="mini-page"><Box className="section-card"><Text.Title size="large">Chi tiết sản phẩm</Text.Title><Text size="small">Mã sản phẩm: {displayRouteParam(id)}</Text><EmptyState title="Nội dung đang được hoàn thiện" message="Thông tin sản phẩm sẽ có trong Phase 2." /><Button variant="secondary" fullWidth onClick={() => navigate(-1)}>Quay lại</Button></Box></Page>;
}
