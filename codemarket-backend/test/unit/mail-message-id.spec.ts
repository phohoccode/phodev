import { createTransport } from "nodemailer";
import { MailService } from "../../src/auth/mail.service";

jest.mock("nodemailer", () => ({ createTransport: jest.fn() }));

const config = {
  get: jest.fn((key: string) => {
    const values: Record<string, string> = {
      NODE_ENV: "test",
      SMTP_HOST: "smtp.example.test",
      SMTP_PORT: "587",
      SMTP_USER: "smtp-user",
      SMTP_PASS: "smtp-password",
      MAIL_FROM: "PHODEV.STORE <no-reply@phodev.store>",
      FRONTEND_URL: "https://phodev.store",
      APP_NAME: "PHODEV.STORE",
    };
    return values[key];
  }),
};

describe("MailService delivery identity", () => {
  beforeEach(() => jest.clearAllMocks());

  it("persists the send-start callback before passing a stable Message-ID to SMTP", async () => {
    const order: string[] = [];
    const sendMail = jest.fn(async (payload: any) => {
      order.push("smtp");
      return {
        messageId: payload.messageId,
        accepted: [payload.to],
        rejected: [],
      };
    });
    (createTransport as jest.Mock).mockReturnValue({ sendMail });
    const mail = new MailService(config as never);
    const messageId = "<user-email-delivery.delivery-1@phodev.store>";

    const result = await mail.sendNotificationEmail(
      {
        to: "buyer@example.com",
        subject: "Update",
        heading: "Update",
        intro: "A new update is available.",
        body: "Details",
      },
      {
        messageId,
        beforeSend: async () => {
          order.push("persist");
        },
      },
    );

    expect(order).toEqual(["persist", "smtp"]);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ messageId, to: "buyer@example.com" }),
    );
    expect(result).toEqual({
      messageId,
      acceptedCount: 1,
      rejectedCount: 0,
    });
  });

  it("marks an explicit SMTP rejection as definitely not accepted", async () => {
    const rejection = Object.assign(new Error("Mailbox unavailable"), {
      code: "ESMTP",
      responseCode: 450,
      command: "DATA",
    });
    (createTransport as jest.Mock).mockReturnValue({
      sendMail: jest.fn().mockRejectedValue(rejection),
    });
    const mail = new MailService(config as never);

    await expect(
      mail.sendNotificationEmail(
        {
          to: "buyer@example.com",
          subject: "Update",
          heading: "Update",
          intro: "A new update is available.",
          body: "Details",
        },
        { beforeSend: async () => undefined },
      ),
    ).rejects.toMatchObject({ deliveryOutcome: "NOT_ACCEPTED" });
  });
});
