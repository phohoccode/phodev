import { Icon, Input } from "zmp-ui";

export function SearchBar({ value, onChange, onSubmit }: { value: string; onChange: (value: string) => void; onSubmit?: () => void }) {
  return <div className="market-search"><Icon icon="zi-search" /><Input placeholder="Tìm sản phẩm..." value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") onSubmit?.(); }} allowClear /></div>;
}
