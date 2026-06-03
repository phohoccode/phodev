import type { Announcement } from "@/types/admin";
import { apiRequest } from "./api";

export type PublicAnnouncement = Pick<
  Announcement,
  "id" | "title" | "content" | "type" | "startsAt" | "endsAt" | "createdAt"
>;

export const announcementsApi = {
  active() {
    return apiRequest<{ items: PublicAnnouncement[] }>("/announcements/active");
  },
};
