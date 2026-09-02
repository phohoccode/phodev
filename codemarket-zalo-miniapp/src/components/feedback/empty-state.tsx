import { Box, Icon, Text } from "zmp-ui";

export function EmptyState({
  title,
  message,
}: {
  title: string;
  message?: string;
}) {
  return (
    <Box className="flex flex-col items-center gap-2.5 px-5 py-10 text-center text-muted">
      <span
        className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-2xl text-brand"
        aria-hidden="true"
      >
        <Icon icon="zi-inbox" />
      </span>
      <Text.Title size="normal">{title}</Text.Title>
      {message ? (
        <Text
          size="small"
          className="w-full max-w-sm break-words leading-normal"
        >
          {message}
        </Text>
      ) : null}
    </Box>
  );
}
