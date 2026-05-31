import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

interface RatingStarsProps {
  rating: number;
  reviewCount?: number;
  compact?: boolean;
}

export function RatingStars({ rating, reviewCount, compact }: RatingStarsProps) {
  return (
    <div className="flex items-center gap-1.5 text-sm font-black text-black">
      <div className="flex items-center gap-0.5">
        {Array.from({ length: 5 }).map((_, index) => (
          <Star
            key={index}
            className={cn(
              compact ? 'h-3.5 w-3.5' : 'h-4 w-4',
              index < Math.round(rating) ? 'fill-amber-500 text-black' : 'fill-white text-black',
            )}
          />
        ))}
      </div>
      <span>{rating.toFixed(1)}</span>
      {typeof reviewCount === 'number' ? <span className="text-muted">({reviewCount})</span> : null}
    </div>
  );
}
