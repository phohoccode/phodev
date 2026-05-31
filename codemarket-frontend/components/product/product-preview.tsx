import type { Product } from '@/types/product';
import { cn } from '@/lib/utils';

const toneClasses: Record<Product['previewTone'], string> = {
  blue: 'bg-cyber',
  green: 'bg-grass',
  amber: 'bg-amber-500',
  rose: 'bg-punch',
  slate: 'bg-gray-200',
  violet: 'bg-grape',
};

export function ProductPreview({ product }: { product: Product }) {
  return (
    <div className={cn('relative h-44 overflow-hidden border-2 border-black p-3', toneClasses[product.previewTone])}>
      <div className="h-full border-2 border-black bg-white p-2 shadow-brutal-sm">
        <div className="flex items-center gap-1.5 border-b-2 border-black pb-2">
          <span className="h-3 w-3 border-2 border-black bg-punch" />
          <span className="h-3 w-3 border-2 border-black bg-acid" />
          <span className="h-3 w-3 border-2 border-black bg-grass" />
          <span className="ml-auto h-3 w-14 border-2 border-black bg-gray-100" />
        </div>
        <div className="mt-3 grid grid-cols-[0.75fr_1.25fr] gap-2">
          <div className="space-y-2">
            <span className="block h-4 border-2 border-black bg-black" />
            <span className="block h-4 border-2 border-black bg-white" />
            <span className="block h-4 border-2 border-black bg-white" />
            <span className="block h-10 border-2 border-black bg-acid" />
          </div>
          <div className="border-2 border-black bg-paper p-2">
            <span className="block h-4 w-2/3 border-2 border-black bg-punch" />
            <span className="mt-2 block h-10 border-2 border-black bg-white" />
            <div className="mt-2 grid grid-cols-3 gap-1">
              <span className="h-7 border-2 border-black bg-cyber" />
              <span className="h-7 border-2 border-black bg-acid" />
              <span className="h-7 border-2 border-black bg-grass" />
            </div>
          </div>
        </div>
      </div>
      <span className="absolute bottom-3 right-3 border-2 border-black bg-black px-2 py-1 text-xs font-black uppercase text-white">
        {product.category.name}
      </span>
    </div>
  );
}
