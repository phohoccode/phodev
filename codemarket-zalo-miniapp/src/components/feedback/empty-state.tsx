import { Box, Text } from "zmp-ui";

export function EmptyState({ title, message }: { title: string; message?: string }) {
  return (
    <Box className="feedback-state" textAlign="center">
      <Text.Title size="normal">{title}</Text.Title>
      {message ? <Text size="small" className="feedback-state__label">{message}</Text> : null}
    </Box>
  );
}
