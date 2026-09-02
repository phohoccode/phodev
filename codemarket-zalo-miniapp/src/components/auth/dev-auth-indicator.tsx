import { Text } from "zmp-ui";
import { DEV_AUTH_ENABLED } from "@/services/auth";

export function DevAuthIndicator() {
  if (!DEV_AUTH_ENABLED) return null;
  return (
    <Text className="pointer-events-none fixed bottom-20 right-2.5 z-30 max-w-full rounded-full border border-[#e3bd65] bg-[#fff0c7] px-2 py-1 text-mini-caption font-semibold leading-tight tracking-wide text-[#7a4a00]">
      Môi trường thử nghiệm
    </Text>
  );
}
