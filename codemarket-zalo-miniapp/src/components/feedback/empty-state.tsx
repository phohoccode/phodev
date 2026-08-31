import { Box, Icon, Text } from "zmp-ui";

export function EmptyState({ title, message }: { title: string; message?: string }) {
  return (
    <Box className="feedback-state" textAlign="center">
      <span className="feedback-state__icon" aria-hidden="true"><Icon icon="zi-inbox" /></span>
      <Text.Title size="normal">{title}</Text.Title>
      {message ? <Text size="small" className="feedback-state__label">{message}</Text> : null}
    </Box>
  );
}
