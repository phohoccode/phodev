import { Icon, Input } from "zmp-ui";

export function SearchBar({ value, onChange, onSubmit }: { value: string; onChange: (value: string) => void; onSubmit?: () => void }) {
  return <div className="mb-3 flex min-h-12 min-w-0 items-center gap-2 rounded-[14px] border border-brand/15 bg-white/90 px-3 shadow-[0_5px_15px_rgba(30,74,130,0.05)]"><Icon icon="zi-search" className="shrink-0 text-brand" /><Input className="min-w-0 flex-1" placeholder="Tìm sản phẩm..." value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") onSubmit?.(); }} allowClear={{ clearIcon: <span aria-label="Xóa tìm kiếm"><Icon icon="zi-close" size={16} /></span> }} /></div>;
}
