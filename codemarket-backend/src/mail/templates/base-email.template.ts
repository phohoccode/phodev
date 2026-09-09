export type BaseEmailTemplateParams = {
  title: string;
  preheader: string;
  heading: string;
  intro: string;
  body: string;
  bodyHtml?: string;
  ctaLabel: string;
  ctaUrl: string;
  note?: string;
  footerReason?: string;
  secondaryLink?: { label: string; url: string };
  appName?: string;
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function renderBaseEmailTemplate(params: BaseEmailTemplateParams) {
  const appName = params.appName ?? "PHODEV.STORE";
  const fontFamily =
    "'Plus Jakarta Sans','Segoe UI',Arial,'Noto Sans',Helvetica,sans-serif";
  const safeTitle = escapeHtml(params.title);
  const safePreheader = escapeHtml(params.preheader);
  const safeHeading = escapeHtml(params.heading);
  const safeIntro = escapeHtml(params.intro);
  const safeBody = escapeHtml(params.body).replace(/\r?\n/g, "<br>");
  const bodyContent =
    params.bodyHtml ??
    `<p style="margin:0 0 22px 0;font-family:${fontFamily};font-size:16px;line-height:1.6;color:#2b2b2b;">${safeBody}</p>`;
  const safeCtaLabel = escapeHtml(params.ctaLabel);
  const safeCtaUrl = escapeHtml(params.ctaUrl);
  const safeNote = params.note ? escapeHtml(params.note) : "";
  const safeFooterReason = params.footerReason
    ? escapeHtml(params.footerReason)
    : "";
  const safeSecondaryLabel = params.secondaryLink
    ? escapeHtml(params.secondaryLink.label)
    : "";
  const safeSecondaryUrl = params.secondaryLink
    ? escapeHtml(params.secondaryLink.url)
    : "";
  const safeAppName = escapeHtml(appName);

  return `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${safeTitle}</title>
  </head>
  <body style="margin:0;padding:0;background:#f7f1df;color:#111111;font-family:${fontFamily};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${safePreheader}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f7f1df;padding:24px 12px;font-family:${fontFamily};">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;">
            <tr>
              <td style="padding:0 0 14px 0;">
                <div style="display:inline-block;border:3px solid #111111;background:#ffd84d;padding:12px 16px;box-shadow:6px 6px 0 #111111;font-family:${fontFamily};font-size:20px;font-weight:900;letter-spacing:.02em;">
                  &lt;/&gt; ${safeAppName}
                </div>
              </td>
            </tr>
            <tr>
              <td style="border:3px solid #111111;background:#ffffff;box-shadow:8px 8px 0 #111111;padding:28px;font-family:${fontFamily};">
                <h1 style="margin:0 0 14px 0;font-family:${fontFamily};font-size:30px;line-height:1.08;font-weight:900;text-transform:uppercase;color:#111111;">${safeHeading}</h1>
                <p style="margin:0 0 14px 0;font-family:${fontFamily};font-size:16px;line-height:1.6;font-weight:700;color:#111111;">${safeIntro}</p>
                ${bodyContent}
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 22px 0;">
                  <tr>
                    <td style="border:3px solid #111111;background:#ffd84d;box-shadow:5px 5px 0 #111111;">
                      <a href="${safeCtaUrl}" style="display:inline-block;padding:14px 20px;color:#111111;text-decoration:none;font-family:${fontFamily};font-size:15px;font-weight:900;text-transform:uppercase;">
                        ${safeCtaLabel}
                      </a>
                    </td>
                  </tr>
                </table>
                ${safeNote ? `<p style="margin:0 0 18px 0;border:2px solid #111111;background:#ffe5df;padding:12px;font-family:${fontFamily};font-size:14px;line-height:1.5;font-weight:700;color:#111111;">${safeNote}</p>` : ""}
                <p style="margin:0 0 8px 0;font-family:${fontFamily};font-size:13px;line-height:1.5;font-weight:700;color:#555555;">Nếu nút không hoạt động, hãy mở liên kết bên dưới:</p>
                <p style="margin:0;word-break:break-all;font-family:${fontFamily};font-size:13px;line-height:1.5;color:#111111;">
                  <a href="${safeCtaUrl}" style="color:#111111;text-decoration:underline;font-family:${fontFamily};">${safeCtaUrl}</a>
                </p>
                ${safeFooterReason ? `<p style="margin:22px 0 8px 0;border-top:2px solid #111111;padding-top:18px;font-family:${fontFamily};font-size:13px;line-height:1.5;color:#555555;">${safeFooterReason}</p>` : ""}
                ${safeSecondaryUrl ? `<p style="margin:0;font-family:${fontFamily};font-size:13px;line-height:1.5;"><a href="${safeSecondaryUrl}" style="color:#111111;text-decoration:underline;font-weight:800;">${safeSecondaryLabel}</a></p>` : ""}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 4px 0 4px;text-align:center;font-family:${fontFamily};font-size:12px;line-height:1.6;color:#555555;font-weight:700;">
                © ${safeAppName}. Đây là email tự động, vui lòng không trả lời.<br>
                Không chia sẻ liên kết này cho người khác.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
