import { Box, Button, Icon, Text } from "zmp-ui";

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Box className="feedback-state" textAlign="center">
      <span className="feedback-state__icon feedback-state__icon--error" aria-hidden="true"><Icon icon="zi-warning" /></span>
      <Text.Title size="normal">Không thể tải dữ liệu</Text.Title>
      <Text size="small" className="feedback-state__label">{message}</Text>
      {onRetry ? <Button size="small" onClick={onRetry}>Thử lại</Button> : null}
    </Box>
  );
}
