import { AlertTriangle } from 'lucide-react';

interface ErrorStateProps {
  message?: string;
}

export function ErrorState({ message = 'Khong the tai du lieu.' }: ErrorStateProps) {
  return (
    <div className="border-2 border-black bg-punch p-4 text-black shadow-brutal">
      <div className="flex items-center gap-2 text-sm font-black uppercase">
        <AlertTriangle className="h-5 w-5" />
        Loi
      </div>
      <p className="mt-2 text-sm font-semibold">{message}</p>
    </div>
  );
}
