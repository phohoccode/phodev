import { Box, Button, Icon, Text } from "zmp-ui";

export function ErrorState({
  title = "Không thể tải nội dung",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Box className="flex flex-col items-center gap-2.5 px-5 py-10 text-center text-muted">
      <span
        className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-danger-soft text-2xl text-danger"
        aria-hidden="true"
      >
        <Icon icon="zi-warning" />
      </span>
      <Text.Title size="normal">{title}</Text.Title>
      <Text size="small" className="w-full max-w-sm break-words leading-normal">
        {message}
      </Text>
      {onRetry ? (
        <Button
          size="small"
          prefixIcon={<Icon icon="zi-retry" size={18} />}
          onClick={onRetry}
        >
          Thử lại
        </Button>
      ) : null}
    </Box>
  );
}
