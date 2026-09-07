"use client";

import { FormEvent, useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface InputDialogProps {
  open: boolean;
  title: string;
  fields: Array<{
    name: string;
    label: string;
    value?: string;
    placeholder?: string;
    required?: boolean;
  }>;
  confirmText?: string;
  cancelText?: string;
  loading?: boolean;
  onConfirm: (values: Record<string, string>) => void | Promise<void>;
  onClose: () => void;
}

export function InputDialog({
  open,
  title,
  fields,
  confirmText = "Lưu",
  cancelText = "Hủy",
  loading = false,
  onConfirm,
  onClose,
}: InputDialogProps) {
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setValues(Object.fromEntries(fields.map((field) => [field.name, field.value ?? ""])));
  }, [fields, open]);

  if (!open) return null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onConfirm(values);
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onClose();
      }}
    >
      <form
        onSubmit={submit}
        className="w-full max-w-md border-2 border-black bg-white p-5 shadow-brutal-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="input-dialog-title"
      >
        <div className="flex items-center justify-between gap-4 border-b-2 border-black pb-3">
          <h2 id="input-dialog-title" className="text-lg font-black uppercase text-black sm:text-xl">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="grid h-10 w-10 place-items-center border-2 border-black bg-surface text-black shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-punch disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="Đóng"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid gap-4">
          {fields.map((field) => (
            <label key={field.name} className="grid gap-2">
              <span className="neo-label">{field.label}</span>
              <Input
                required={field.required}
                value={values[field.name] ?? ""}
                placeholder={field.placeholder}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [field.name]: event.target.value,
                  }))
                }
              />
            </label>
          ))}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            {cancelText}
          </Button>
          <Button type="submit" variant="yellow" disabled={loading}>
            {loading ? "Đang lưu..." : confirmText}
          </Button>
        </div>
      </form>
    </div>
  );
}
