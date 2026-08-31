import { useState } from "react";
import { Box, Button, Input, Text } from "zmp-ui";
import { ErrorState } from "@/components/feedback";
import { useMiniAppAuth } from "@/services/auth";

export function AuthPrompt() {
  const { state, error, login, linkAccount } = useMiniAppAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  if (state === "AUTHENTICATING") return <Box className="auth-card auth-card--loading"><span className="auth-card__brand">P</span><Text.Title size="normal">Đang kết nối tài khoản</Text.Title><Text size="small" className="auth-card__copy">Vui lòng chờ trong giây lát.</Text></Box>;

  if (state === "LINK_REQUIRED") {
    return (
      <Box className="auth-card">
        <span className="auth-card__brand">P</span>
        <Text.Title size="normal">Liên kết tài khoản CodeMarket</Text.Title>
        <Text size="small" className="auth-card__copy">Tài khoản Zalo này chưa được liên kết. Đăng nhập CodeMarket để liên kết an toàn.</Text>
        <form className="auth-form" onSubmit={(event) => { event.preventDefault(); void linkAccount(email, password); }}>
          <Input label="Email CodeMarket" type="text" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <Input label="Mật khẩu" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          <Button htmlType="submit" fullWidth>Liên kết tài khoản</Button>
        </form>
        {error ? <Text className="auth-card__error">{error}</Text> : null}
      </Box>
    );
  }

  return (
    <Box className="auth-card">
      <span className="auth-card__brand">P</span>
      <Text.Title size="normal">Đăng nhập để tiếp tục</Text.Title>
      <Text size="small" className="auth-card__copy">Sử dụng tài khoản Zalo để truy cập các tính năng cá nhân của CodeMarket.</Text>
      {error ? <ErrorState message={error} onRetry={() => void login()} /> : <Button fullWidth onClick={() => void login()}>Tiếp tục với Zalo</Button>}
    </Box>
  );
}
