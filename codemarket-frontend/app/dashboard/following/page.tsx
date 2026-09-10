import { redirect } from "next/navigation";

/** Preserve old bookmarks while consolidating follow notification settings. */
export default function FollowingPage() {
  redirect("/dashboard/settings/notifications");
}
