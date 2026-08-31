import { useState } from "react";
import { Box, Button, Icon, Input, Text } from "zmp-ui";
import { ConfirmModal, ErrorState } from "@/components/feedback";
import { useMiniAppAuth } from "@/services/auth";

export function AuthPrompt() {
  const { state, error, login, linkAccount } = useMiniAppAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [linkConfirmVisible, setLinkConfirmVisible] = useState(false);
  const [linkPending, setLinkPending] = useState(false);

  const confirmLink = async () => {
    if (linkPending) return;
    setLinkPending(true);
    try {
      await linkAccount(email, password);
      setLinkConfirmVisible(false);
    } catch {
      // AuthContext keeps the form open and exposes the user-facing error.
    } finally {
      setLinkPending(false);
    }
  };

  if (state === "AUTHENTICATING") return <Box className="mb-3.5 rounded-mini-lg border border-line bg-surface px-4 py-5 shadow-mini-soft"><span className="mb-3.5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-base font-bold text-white">P</span><Text.Title size="normal">Đang kết nối tài khoản</Text.Title><Text size="small" className="mt-2 block leading-relaxed text-ink-soft">Vui lòng chờ trong giây lát.</Text></Box>;

  if (state === "LINK_REQUIRED") {
    return (
      <Box className="mb-3.5 rounded-mini-lg border border-line bg-surface px-4 py-5 shadow-mini-soft">
        <span className="mb-3.5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-base font-bold text-white">P</span>
        <Text.Title size="normal">Liên kết tài khoản CodeMarket</Text.Title>
        <Text size="small" className="mt-2 mb-5 block leading-relaxed text-ink-soft">Tài khoản Zalo này chưa được liên kết. Đăng nhập CodeMarket để liên kết an toàn.</Text>
        <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); setLinkConfirmVisible(true); }}>
          <Input label="Email CodeMarket" type="text" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <Input.Password label="Mật khẩu" value={password} onChange={(event) => setPassword(event.target.value)} visibilityToggle required />
          <Button htmlType="submit" fullWidth loading={linkPending} disabled={linkPending} prefixIcon={linkPending ? undefined : <Icon icon="zi-link" size={18} />}>Liên kết tài khoản</Button>
        </form>
        {error ? <Text className="mt-3 block break-words text-sm leading-normal text-danger">{error}</Text> : null}
        <ConfirmModal
          visible={linkConfirmVisible}
          title="Liên kết tài khoản?"
          description={`Tài khoản Zalo hiện tại sẽ được liên kết với tài khoản CodeMarket ${email.trim()}. Hãy kiểm tra lại email trước khi tiếp tục.`}
          cancelText="Kiểm tra lại"
          confirmText="Liên kết tài khoản"
          loading={linkPending}
          error={linkConfirmVisible ? error ?? undefined : undefined}
          onCancel={() => setLinkConfirmVisible(false)}
          onConfirm={() => void confirmLink()}
        />
      </Box>
    );
  }

  return (
    <Box className="mb-3.5 rounded-mini-lg border border-line bg-surface px-4 py-5 shadow-mini-soft">
      <span className="mb-3.5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-base font-bold text-white">P</span>
      <Text.Title size="normal">Đăng nhập để tiếp tục</Text.Title>
      <Text size="small" className="mt-2 mb-5 block leading-relaxed text-ink-soft">Sử dụng tài khoản Zalo để truy cập các tính năng cá nhân của CodeMarket.</Text>
      {error ? <ErrorState message={error} onRetry={() => void login()} /> : <Button fullWidth onClick={() => void login()}>Tiếp tục với Zalo</Button>}
    </Box>
  );
}
