"use client";

import { useState } from "react";
import { Filter } from "lucide-react";
import { Button } from "../ui/button";
import { useRouter } from "next/navigation";

interface FilterBarsProps {
  query: {
    q?: string;
    categoryId?: string;
    sortBy?: string;
  };
  categories: { id: string; name: string }[];
}

const FilterBars = ({ query, categories }: FilterBarsProps) => {
  const [formState, setFormState] = useState({
    q: query.q ?? "",
    categoryId: query.categoryId ?? "",
    sortBy: query.sortBy ?? "latest",
  });
  const router = useRouter();

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;
    setFormState((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = () => {
    const searchParams = new URLSearchParams();
    if (formState.q) searchParams.set("q", formState.q);
    if (formState.categoryId)
      searchParams.set("categoryId", formState.categoryId);
    if (formState.sortBy && formState.sortBy !== "latest")
      searchParams.set("sortBy", formState.sortBy);
    router.push(`?${searchParams.toString()}`);
  };

  return (
    <section className="mt-6 neo-card bg-white p-5">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px_220px_auto]">
        <input
          name="q"
          value={formState.q ?? ""}
          onChange={handleInputChange}
          placeholder="Tìm trong gian hàng..."
          className="neo-input"
        />
        <select
          name="categoryId"
          value={formState.categoryId ?? ""}
          onChange={handleInputChange}
          className="neo-select"
        >
          <option value="">Tất cả danh mục</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <select
          name="sortBy"
          value={formState.sortBy ?? "latest"}
          onChange={handleInputChange}
          className="neo-select"
        >
          <option value="latest">Mới nhất</option>
          <option value="price_asc">Giá thấp đến cao</option>
          <option value="price_desc">Giá cao đến thấp</option>
          <option value="best_selling">Bán chạy</option>
          <option value="highest_rating">Đánh giá cao</option>
        </select>
        <Button variant="yellow" onClick={handleSubmit}>
          <Filter aria-hidden="true" className="h-4 w-4 shrink-0" />
          Lọc
        </Button>
      </div>
    </section>
  );
};

export default FilterBars;
