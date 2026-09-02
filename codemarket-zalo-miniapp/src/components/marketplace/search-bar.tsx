import { Input } from "zmp-ui";

export function SearchBar({
  value,
  onChange,
  onSubmit,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
}) {
  return (
    <Input.Search
      className="mb-3 w-full"
      placeholder="Tìm sản phẩm..."
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onSearch={() => onSubmit?.()}
      allowClear
    />
  );
}
