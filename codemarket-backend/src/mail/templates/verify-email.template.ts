import { renderBaseEmailTemplate } from "./base-email.template";

export type VerifyEmailTemplateParams = {
  name?: string | null;
  verifyUrl: string;
  appName?: string;
  expiresInLabel?: string;
};

export function renderVerifyEmailTemplate(params: VerifyEmailTemplateParams) {
  const name = params.name?.trim() || "bạn";
  const note = params.expiresInLabel
    ? `Liên kết xác minh sẽ hết hạn sau ${params.expiresInLabel}.`
    : "Liên kết xác minh sẽ hết hạn sau một thời gian ngắn.";

  return renderBaseEmailTemplate({
    appName: params.appName,
    title: "Xác minh tài khoản PHODEV.STORE",
    preheader: "Xác minh tài khoản để bắt đầu sử dụng PHODEV.STORE.",
    heading: "Xác minh tài khoản",
    intro: `Chào ${name}, cảm ơn bạn đã đăng ký tài khoản tại PHODEV.STORE.`,
    body: "Vui lòng bấm nút bên dưới để xác minh tài khoản và hoàn tất quá trình đăng ký.",
    ctaLabel: "Xác minh tài khoản",
    ctaUrl: params.verifyUrl,
    note,
  });
}

export function renderVerifyEmailText(params: VerifyEmailTemplateParams) {
  const name = params.name?.trim() || "bạn";
  return [
    `Chào ${name},`,
    "Cảm ơn bạn đã đăng ký tài khoản tại PHODEV.STORE.",
    "Vui lòng bấm vào liên kết sau để xác minh tài khoản:",
    params.verifyUrl,
    params.expiresInLabel
      ? `Liên kết sẽ hết hạn sau ${params.expiresInLabel}.`
      : "Liên kết sẽ hết hạn sau một thời gian ngắn.",
    "Đây là email tự động, vui lòng không trả lời.",
  ].join("\n");
}
