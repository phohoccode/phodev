"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function TopSellersError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-3xl px-3 py-12 sm:px-6 lg:px-8">
      <div className="border-2 border-black bg-punch p-6 text-black shadow-brutal-lg">
        <AlertTriangle aria-hidden="true" className="h-8 w-8" />
        <h1 className="mt-4 text-xl font-black uppercase">
          Không thể tải bảng xếp hạng
        </h1>
        <p className="mt-2 font-semibold">Vui lòng thử lại sau giây lát.</p>
        <Button type="button" className="mt-5" onClick={reset}>
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          Thử lại
        </Button>
      </div>
    </main>
  );
}
