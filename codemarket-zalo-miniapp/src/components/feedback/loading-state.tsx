import { Box, Spinner, Text } from "zmp-ui";

export function LoadingState({ label = "Đang tải..." }: { label?: string }) {
  return (
    <Box className="feedback-state" textAlign="center">
      <Spinner visible />
      <Text size="small" className="feedback-state__label">{label}</Text>
    </Box>
  );
}
