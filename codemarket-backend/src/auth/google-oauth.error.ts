export type GoogleOAuthStage =
  | "token_exchange"
  | "userinfo"
  | "user_lookup"
  | "user_update"
  | "user_create"
  | "token_issue";

type GoogleOAuthErrorOptions = {
  providerStatus?: number;
  providerCode?: string;
  networkCode?: string;
  cause?: unknown;
};

export class GoogleOAuthFlowError extends Error {
  readonly name = "GoogleOAuthFlowError";
  readonly providerStatus?: number;
  readonly providerCode?: string;
  readonly networkCode?: string;
  readonly originalError?: unknown;

  constructor(
    readonly stage: GoogleOAuthStage,
    message: string,
    options: GoogleOAuthErrorOptions = {},
  ) {
    super(message);
    this.providerStatus = options.providerStatus;
    this.providerCode = options.providerCode;
    this.networkCode = options.networkCode;
    this.originalError = options.cause;
  }
}
