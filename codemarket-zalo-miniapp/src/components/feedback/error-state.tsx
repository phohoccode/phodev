import { Box, Button, Text } from "zmp-ui";

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Box className="feedback-state" textAlign="center">
      <Text.Title size="normal">Không thể tải dữ liệu</Text.Title>
      <Text size="small" className="feedback-state__label">{message}</Text>
      {onRetry ? <Button size="small" onClick={onRetry}>Thử lại</Button> : null}
    </Box>
  );
}
