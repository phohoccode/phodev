import { Injectable, Logger } from "@nestjs/common";
import type { Server } from "socket.io";

export type RealtimeNotification = {
  id: string;
  userId: string;
  createdAt: Date | string;
};

@Injectable()
export class UserNotificationRealtimeService {
  private readonly logger = new Logger(UserNotificationRealtimeService.name);
  private server?: Server;

  attachServer(server: Server) {
    this.server = server;
  }

  emitCreated(notification: RealtimeNotification) {
    if (!this.server) return;
    try {
      this.server.to(`user:${notification.userId}`).emit("notification:new", {
        notificationId: notification.id,
        createdAt: new Date(notification.createdAt).toISOString(),
      });
    } catch (error) {
      this.logger.warn(
        JSON.stringify({
          event: "user_notification_realtime_emit_failed",
          notificationId: notification.id,
          userId: notification.userId,
          reason: error instanceof Error ? error.message : "unknown",
        }),
      );
    }
  }

  emitCreatedMany(notifications: RealtimeNotification[] = []) {
    for (const notification of notifications) this.emitCreated(notification);
  }
}
