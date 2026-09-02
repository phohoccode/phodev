import { Button, Page } from "zmp-ui";
import { useNavigate } from "zmp-ui";
import { EmptyState } from "@/components/feedback";
import { ROUTES } from "@/constants/routes";

export default function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <Page className="min-h-page w-full min-w-0">
      <EmptyState
        title="Không tìm thấy trang"
        message="Đường dẫn này không tồn tại."
      />
      <Button fullWidth onClick={() => navigate(ROUTES.home)}>
        Về trang chủ
      </Button>
    </Page>
  );
}
