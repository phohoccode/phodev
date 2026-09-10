import { Mail, PackagePlus, TicketPercent } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type {
  ShopFollowPreferenceKey,
  ShopFollowPreferences,
} from "@/types/shop-follow";

const SETTINGS = [
  {
    key: "notifyNewProducts" as const,
    label: "Sản phẩm mới",
    description: "Nhận thông báo khi gian hàng đăng sản phẩm mới.",
    icon: PackagePlus,
  },
  {
    key: "notifyVouchers" as const,
    label: "Voucher mới",
    description: "Nhận thông báo khi gian hàng có ưu đãi mới.",
    icon: TicketPercent,
  },
  {
    key: "emailEnabled" as const,
    label: "Email",
    description: "Nhận các thông báo đã bật qua email.",
    icon: Mail,
  },
];

export function ShopFollowPreferenceControls({
  preferences,
  pendingKeys,
  onChange,
  idPrefix,
  compact = false,
  showDescriptions = true,
  showStateLabel = true,
  variant = "card",
}: {
  preferences: ShopFollowPreferences;
  pendingKeys: readonly ShopFollowPreferenceKey[];
  onChange: (key: ShopFollowPreferenceKey, value: boolean) => void;
  idPrefix: string;
  compact?: boolean;
  showDescriptions?: boolean;
  showStateLabel?: boolean;
  variant?: "card" | "dropdown";
}) {
  const hasEnabledEvent =
    preferences.notifyNewProducts || preferences.notifyVouchers;

  return (
    <fieldset className="min-w-0" aria-label="Cài đặt thông báo gian hàng">
      <legend className="sr-only">Cài đặt thông báo gian hàng</legend>
      <div
        className={
          variant === "dropdown"
            ? "space-y-0"
            : compact
              ? "grid gap-2 lg:grid-cols-3"
              : "space-y-2"
        }
      >
        {SETTINGS.map((setting) => {
          const Icon = setting.icon;
          const controlId = `${idPrefix}-${setting.key}`;
          const pending = pendingKeys.includes(setting.key);
          return (
            <div
              key={setting.key}
              className={
                variant === "dropdown"
                  ? "flex min-w-0 items-start justify-between gap-4 border-b border-black/20 px-1 py-3 first:pt-0 last:border-b-0 last:pb-0"
                  : "flex min-w-0 items-start justify-between gap-3 border-2 border-black bg-paper px-3 py-2"
              }
              aria-busy={pending}
            >
              <label
                htmlFor={controlId}
                className="flex min-w-0 flex-1 cursor-pointer gap-2 break-words"
              >
                <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-black">
                    {setting.label}
                  </span>
                  {showDescriptions ? (
                    <span className="block text-xs font-semibold leading-5 text-muted">
                      {setting.description}
                    </span>
                  ) : null}
                </span>
              </label>
              <Switch
                id={controlId}
                aria-label={setting.label}
                checked={preferences[setting.key]}
                disabled={pending}
                showStateLabel={showStateLabel}
                onCheckedChange={(value) => onChange(setting.key, value)}
              />
            </div>
          );
        })}
      </div>
      {preferences.emailEnabled && !hasEnabledEvent ? (
        <p className="mt-2 text-xs font-bold text-muted">
          Email sẽ được gửi khi ít nhất một loại thông báo phía trên được bật.
        </p>
      ) : null}
    </fieldset>
  );
}
