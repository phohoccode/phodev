import { Box, Button, Page, Text } from "zmp-ui";
import { useNavigate } from "zmp-ui";
import { ROUTES } from "@/constants/routes";
import { env } from "@/config/env";

export default function HomePage() {
  const navigate = useNavigate();
  return (
    <Page className="mini-page">
      <Box className="hero-card">
        <Text.Title size="xLarge">{env.appName}</Text.Title>
        <Text className="hero-card__copy">Khám phá sản phẩm số chất lượng cho công việc và học tập.</Text>
        <Button fullWidth onClick={() => navigate(ROUTES.products)}>Khám phá sản phẩm</Button>
      </Box>
      <Box className="section-card">
        <Text.Title size="normal">Bắt đầu ngay</Text.Title>
        <Text size="small">Foundation Mini App đã sẵn sàng để kết nối CodeMarket API.</Text>
      </Box>
    </Page>
  );
}
