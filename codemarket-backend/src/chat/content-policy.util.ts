export type BlockedContactReason = "CONTACT" | "EXTERNAL_LINK";

const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_PATTERN = /(?:\+?84|0)(?:[\s.-]?\d){8,10}\b/;
const EXPLICIT_URL_PATTERN = /\b(?:https?:\/\/|www\.)\S+/i;

// A domain match must end at a host boundary. Without the lookahead,
// `next.config.js` is incorrectly matched as the `next.co` prefix.
const DOMAIN_PATTERN =
  /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|vn|net|org|io|dev|xyz|store|shop|me|co|info|biz|app|site|online|tech|cloud)(?=$|[^a-z0-9-])/i;

const SOCIAL_PATTERN =
  /\b(?:facebook|fb\.me|messenger|zalo|telegram|discord|skype|whatsapp|instagram|tiktok|linkedin|github)\b/i;
const SHORT_LINK_PATTERN =
  /\b(?:m\.me|wa\.me|t\.me|bit\.ly|tinyurl|linktr\.ee)\b/i;

function normalizeContactPolicyText(content: string) {
  return (
    content
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      // Keep Vietnamese đ as an ASCII word character before matching obfuscated
      // "at"; otherwise "đặt" becomes "đ@" and can look like an email after
      // compacting punctuation.
      .replace(/đ/g, "d")
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\b(cham|dot)\b/g, ".")
      .replace(/\b(a cong|at)\b/g, "@")
      .replace(/\(\s*\.\s*\)/g, ".")
      .replace(/\s*\.\s*/g, ".")
  );
}

/**
 * Returns the policy category that blocks a chat or quick-reply body.
 * Technical identifiers are deliberately not treated as domains unless a
 * valid domain suffix is present at a host boundary.
 */
export function detectBlockedContactReason(
  content: string,
): BlockedContactReason | null {
  const normalized = normalizeContactPolicyText(content);
  const compact = normalized.replace(/[^a-z0-9@.+]/g, "");
  const digitsOnly = normalized.replace(/\D/g, "");

  const hasPhoneLikeNumber =
    digitsOnly.length >= 9 &&
    (digitsOnly.startsWith("0") || digitsOnly.startsWith("84"));

  if (
    hasPhoneLikeNumber ||
    EMAIL_PATTERN.test(normalized) ||
    PHONE_PATTERN.test(normalized) ||
    SOCIAL_PATTERN.test(normalized) ||
    SHORT_LINK_PATTERN.test(normalized) ||
    EMAIL_PATTERN.test(compact) ||
    SOCIAL_PATTERN.test(compact) ||
    SHORT_LINK_PATTERN.test(compact)
  ) {
    return "CONTACT";
  }

  if (
    EXPLICIT_URL_PATTERN.test(normalized) ||
    DOMAIN_PATTERN.test(normalized) ||
    EXPLICIT_URL_PATTERN.test(compact) ||
    DOMAIN_PATTERN.test(compact)
  ) {
    return "EXTERNAL_LINK";
  }

  return null;
}

export function containsBlockedContact(content: string) {
  return detectBlockedContactReason(content) !== null;
}
