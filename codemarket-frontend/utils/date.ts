import {
  differenceInHours,
  differenceInMinutes,
  format,
  formatDistanceToNowStrict,
  isSameYear,
  isToday,
  isValid,
  isYesterday,
} from "date-fns";
import { vi } from "date-fns/locale";

function parseDate(value?: string | Date | null) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return isValid(date) ? date : null;
}

export function formatChatTime(value?: string | Date | null) {
  const date = parseDate(value);
  if (!date) return "";

  const minutes = differenceInMinutes(new Date(), date);
  if (minutes < 1) return "Vừa xong";

  if (minutes < 60) {
    return formatDistanceToNowStrict(date, {
      addSuffix: true,
      locale: vi,
      unit: "minute",
    });
  }

  if (differenceInHours(new Date(), date) < 24) {
    return formatDistanceToNowStrict(date, {
      addSuffix: true,
      locale: vi,
      unit: "hour",
    });
  }

  if (isYesterday(date)) {
    return format(date, "'Hôm qua' HH:mm", { locale: vi });
  }

  if (isSameYear(date, new Date())) {
    return format(date, "d 'thg' M, HH:mm", { locale: vi });
  }

  return format(date, "d 'thg' M yyyy, HH:mm", { locale: vi });
}

export function formatChatTimeTitle(value?: string | Date | null) {
  const date = parseDate(value);
  if (!date) return "";

  return format(date, "HH:mm, dd/MM/yyyy", { locale: vi });
}

export function formatChatDateDivider(value?: string | Date | null) {
  const date = parseDate(value);
  if (!date) return "";

  if (isToday(date)) return "Hôm nay";
  if (isYesterday(date)) return "Hôm qua";
  if (isSameYear(date, new Date())) {
    return format(date, "d 'thg' M", { locale: vi });
  }

  return format(date, "d 'thg' M yyyy", { locale: vi });
}
