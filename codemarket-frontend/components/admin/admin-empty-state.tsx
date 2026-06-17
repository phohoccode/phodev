type AdminEmptyStateProps = {
  title?: string;
  description?: string;
};

export function AdminEmptyState({
  title = "CHƯA CÓ DỮ LIỆU.",
  description,
}: AdminEmptyStateProps) {
  return (
    <div className="neo-card bg-white p-6 text-center">
      <p className="font-black uppercase text-black">{title}</p>
      {description ? (
        <p className="mt-2 text-sm font-semibold text-muted">{description}</p>
      ) : null}
    </div>
  );
}
