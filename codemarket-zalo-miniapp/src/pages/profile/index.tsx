import { useState, type ReactNode } from "react";
import { Box, Icon, List, Page, useNavigate } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { ConfirmModal } from "@/components/feedback";
import { useMiniAppAuth } from "@/services/auth";
import { ROUTES } from "@/constants/routes";
import { FallbackAvatar } from "@/components/fallback-avatar";

type ProfileIcon =
  | "zi-list-1"
  | "zi-clock-1"
  | "zi-warning-circle"
  | "zi-user"
  | "zi-leave";

function ProfileAction({
  icon,
  label,
  onClick,
  showChevron = true,
}: {
  icon: ProfileIcon;
  label: string;
  onClick: () => void;
  showChevron?: boolean;
}) {
  return (
    <List.Item className="border-t border-line p-0 text-ink">
      <button
        className="flex min-h-12 w-full items-center justify-between px-4 text-left"
        type="button"
        onClick={onClick}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2.5 break-words text-sm font-medium leading-tight">
          <Icon className="shrink-0 text-brand" icon={icon} size={18} />
          {label}
        </span>
        {showChevron ? (
          <span className="shrink-0 text-lg text-muted" aria-hidden="true">
            <Icon icon="zi-chevron-right" size={18} />
          </span>
        ) : null}
      </button>
    </List.Item>
  );
}

function ProfileStaticRow({ icon, label }: { icon: ProfileIcon; label: string }) {
  return (
    <List.Item className="border-t border-line p-0 text-ink">
      <div className="flex min-h-12 w-full items-center px-4 text-left">
        <span className="flex min-w-0 flex-1 items-center gap-2.5 break-words text-sm font-medium leading-tight">
          <Icon className="shrink-0 text-brand" icon={icon} size={18} />
          {label}
        </span>
      </div>
    </List.Item>
  );
}

function ProfileSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Box className="mb-3.5 overflow-hidden rounded-mini-lg border border-line bg-surface p-0 shadow-mini-soft">
      <span className="block px-4 pb-2 pt-4 text-xs font-semibold uppercase tracking-wide text-muted">
        {title}
      </span>
      <List className="p-0" divider={false} noSpacing>
        {children}
      </List>
    </Box>
  );
}

function ProfileContent() {
  const { user, logout } = useMiniAppAuth();
  const navigate = useNavigate();
  const [logoutConfirmVisible, setLogoutConfirmVisible] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const displayName = user?.fullName || user?.username || "Tài khoản CodeMarket";

  const confirmLogout = async () => {
    if (logoutPending) return;
    setLogoutPending(true);
    await logout();
    setLogoutConfirmVisible(false);
    setLogoutPending(false);
  };

  return (
    <Page className="min-h-page w-full min-w-0">
      <div className="mb-3.5 flex min-w-0 items-center gap-3 rounded-mini-lg bg-gradient-to-br from-[#155fc5] to-[#1d7be4] p-[18px] text-white shadow-[0_10px_22px_rgba(18,100,216,0.18)]">
        <FallbackAvatar
          className="shrink-0"
          src={user?.avatarUrl}
          name={displayName}
          size={56}
        />
        <div className="min-w-0 flex-1">
          <span className="block break-words text-lg font-semibold leading-tight">
            {displayName}
          </span>
          <span className="mt-1 block break-words text-xs leading-tight text-white/80">
            {user?.email}
          </span>
        </div>
      </div>

      <ProfileSection title="Mua hàng">
        <ProfileAction
          icon="zi-list-1"
          label="Đơn mua"
          onClick={() => navigate(ROUTES.orders)}
        />
        <ProfileAction
          icon="zi-clock-1"
          label="Hoàn tiền"
          onClick={() => navigate(ROUTES.refunds)}
        />
        <ProfileAction
          icon="zi-warning-circle"
          label="Tranh chấp"
          onClick={() => navigate(ROUTES.disputes)}
        />
      </ProfileSection>

      <ProfileSection title="Tài khoản">
        <ProfileStaticRow
          icon="zi-user"
          label={
            user?.role.name === "user"
              ? "Tài khoản CodeMarket"
              : `Tài khoản ${user?.role.name}`
          }
        />
        <ProfileAction
          icon="zi-leave"
          label="Đăng xuất"
          showChevron={false}
          onClick={() => setLogoutConfirmVisible(true)}
        />
      </ProfileSection>
      <ConfirmModal
        visible={logoutConfirmVisible}
        title="Đăng xuất?"
        description="Bạn sẽ cần đăng nhập lại để truy cập giỏ hàng, đơn mua và thông tin tài khoản."
        cancelText="Ở lại"
        confirmText="Đăng xuất"
        loading={logoutPending}
        onCancel={() => setLogoutConfirmVisible(false)}
        onConfirm={() => void confirmLogout()}
      />
    </Page>
  );
}

export default function ProfilePage() {
  return (
    <ProtectedPage>
      <ProfileContent />
    </ProtectedPage>
  );
}
