import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { PrismaModule } from "../prisma/prisma.module";
import {
  MaintenanceAdminController,
  SystemStatusController,
} from "./maintenance.controller";
import { MaintenanceGuard } from "./maintenance.guard";
import { MaintenanceService } from "./maintenance.service";

@Module({
  imports: [ConfigModule, PrismaModule],
  controllers: [SystemStatusController, MaintenanceAdminController],
  providers: [MaintenanceService, MaintenanceGuard],
  exports: [MaintenanceService, MaintenanceGuard],
})
export class MaintenanceModule {}
