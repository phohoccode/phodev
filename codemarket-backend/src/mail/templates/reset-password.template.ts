import { renderBaseEmailTemplate } from "./base-email.template";

export type ResetPasswordTemplateParams = {
  name?: string | null;
  resetUrl: string;
  appName?: string;
  expiresInLabel?: string;
};

export function renderResetPasswordTemplate(params: ResetPasswordTemplateParams) {
  const name = params.name?.trim() || "bạn";
  const note = params.expiresInLabel
    ? `Liên kết sẽ hết hạn sau ${params.expiresInLabel}. Nếu bạn không yêu cầu, hãy bỏ qua email này.`
    : "Liên kết sẽ hết hạn sau một thời gian ngắn. Nếu bạn không yêu cầu, hãy bỏ qua email này.";

  return renderBaseEmailTemplate({
    appName: params.appName,
    title: "Đặt lại mật khẩu PHODEV.STORE",
    preheader: "Yêu cầu đặt lại mật khẩu cho tài khoản PHODEV.STORE.",
    heading: "Đặt lại mật khẩu",
    intro: `Chào ${name}, chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn.`,
    body: "Bấm nút bên dưới để tạo mật khẩu mới. Không chia sẻ liên kết này cho người khác.",
    ctaLabel: "Đặt lại mật khẩu",
    ctaUrl: params.resetUrl,
    note,
  });
}

export function renderResetPasswordText(params: ResetPasswordTemplateParams) {
  const name = params.name?.trim() || "bạn";
  return [
    `Chào ${name},`,
    "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn.",
    "Bấm vào liên kết sau để đặt lại mật khẩu:",
    params.resetUrl,
    params.expiresInLabel
      ? `Liên kết sẽ hết hạn sau ${params.expiresInLabel}.`
      : "Liên kết sẽ hết hạn sau một thời gian ngắn.",
    "Nếu bạn không yêu cầu, hãy bỏ qua email này.",
    "Đây là email tự động, vui lòng không trả lời.",
  ].join("\n");
}
