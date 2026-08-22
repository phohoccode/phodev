import "server-only";
import { redirect } from "next/navigation";
import { MaintenanceModeError } from "@/lib/api";

export async function redirectOnMaintenance<T>(request: Promise<T>) {
  try {
    return await request;
  } catch (error) {
    if (error instanceof MaintenanceModeError && error.mode === "HARD") {
      redirect("/maintenance");
    }
    throw error;
  }
}

export async function fallbackUnlessMaintenance<T>(
  request: Promise<T>,
  fallback: T,
) {
  try {
    return await request;
  } catch (error) {
    if (error instanceof MaintenanceModeError && error.mode === "HARD") {
      redirect("/maintenance");
    }
    return fallback;
  }
}
