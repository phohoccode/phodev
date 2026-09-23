'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Loader2, Send } from 'lucide-react';
import { productsApi } from '@/lib/products';
import type { ProductReview } from '@/types/product';
import { getUserFacingErrorMessage } from '@/lib/api';
import { RatingStars } from './rating-stars';
import { Button } from '../ui/button';
import { Toast } from '../ui/toast';

interface ReviewPanelProps {
  productId: string;
  initialReviews: ProductReview[];
  totalReviews?: number;
}

export function ReviewPanel({ productId, initialReviews, totalReviews = initialReviews.length }: ReviewPanelProps) {
  const router = useRouter();
  const [reviews, setReviews] = useState(initialReviews);
  const [reviewPage, setReviewPage] = useState(1);
  const [hasMoreReviews, setHasMoreReviews] = useState(totalReviews > initialReviews.length);
  const [loadingMoreReviews, setLoadingMoreReviews] = useState(false);
  const [eligibility, setEligibility] = useState({ canReview: false, hasPurchased: false, hasReviewed: false });
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error'>('success');

  useEffect(() => {
    productsApi.eligibility(productId).then(setEligibility).catch(() => undefined);
  }, [productId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    try {
      const review = await productsApi.createReview(productId, { rating, content });
      setReviews((current) => [review, ...current]);
      setEligibility({ canReview: false, hasPurchased: true, hasReviewed: true });
      setContent('');
      setToastType('success');
      setMessage('Đã gửi đánh giá.');
      router.refresh();
    } catch (error) {
      setToastType('error');
      setMessage(getUserFacingErrorMessage(error, 'Không thể gửi đánh giá. Vui lòng thử lại.'));
    } finally {
      setLoading(false);
    }
  }

  async function loadMoreReviews() {
    setLoadingMoreReviews(true);
    try {
      const result = await productsApi.reviewsPage(productId, reviewPage + 1, 20);
      setReviews((current) => [
        ...current,
        ...result.items.filter((item) => !current.some((existing) => existing.id === item.id)),
      ]);
      setReviewPage(result.page);
      setHasMoreReviews(result.hasNext);
    } catch {
      setHasMoreReviews(false);
    } finally {
      setLoadingMoreReviews(false);
    }
  }

  return (
    <div className="neo-panel mt-6 p-6">
      <h2 className="neo-card-title">Đánh giá</h2>

      {eligibility.canReview ? (
        <form onSubmit={submit} className="mt-4 grid gap-3 border-2 border-black bg-white p-4 shadow-brutal-sm">
          <label className="grid gap-2">
            <span className="neo-label">Xếp hạng</span>
            <select value={rating} onChange={(event) => setRating(Number(event.target.value))} className="neo-select">
              {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} sao</option>)}
            </select>
          </label>
          <label className="grid gap-2">
            <span className="neo-label">Nội dung</span>
            <textarea value={content} onChange={(event) => setContent(event.target.value)} className="neo-input min-h-28 p-3" placeholder="Chia sẻ trải nghiệm của bạn" />
          </label>
        <Button type="submit" disabled={loading}>
          {loading ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <Send aria-hidden="true" className="h-4 w-4 shrink-0" />
          )}
          {loading ? 'Đang gửi...' : 'Gửi đánh giá'}
        </Button>
        </form>
      ) : null}

      {!eligibility.canReview && eligibility.hasPurchased && eligibility.hasReviewed ? (
        <p className="mt-4 border-2 border-black bg-acid p-3 font-black uppercase shadow-brutal-sm">Bạn đã đánh giá sản phẩm này.</p>
      ) : null}

      <div className="mt-4 grid gap-4">
        {reviews.map((review) => (
          <div key={review.id} className="border-2 border-black bg-white p-4 shadow-brutal-sm">
            <div className="flex items-center justify-between gap-3">
              <p className="font-black uppercase text-black">{review.user.fullName ?? review.user.username ?? 'Người mua'}</p>
              <RatingStars rating={review.rating} compact />
            </div>
            <p className="mt-2 text-sm font-semibold text-muted">{review.content ?? '-'}</p>
          </div>
        ))}
        {!reviews.length ? <p className="font-black uppercase text-muted">Chưa có đánh giá</p> : null}
      </div>
      {hasMoreReviews ? (
        <Button type="button" variant="secondary" className="mt-4" disabled={loadingMoreReviews} onClick={() => void loadMoreReviews()}>
          {loadingMoreReviews ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
          )}
          {loadingMoreReviews ? 'Đang tải...' : 'Xem thêm đánh giá'}
        </Button>
      ) : null}
      <Toast message={message} type={toastType} />
    </div>
  );
}
