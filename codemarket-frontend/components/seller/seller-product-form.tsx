"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FileUploadField } from "@/components/ui/FileUploadField";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { Toast } from "@/components/ui/toast";
import { SellerProductFileSection } from "@/components/seller/seller-product-file-section";
import { ProductSourceUploadProgressView } from "@/components/seller/product-source-upload-progress";
import {
  InitialCouponSection,
  SellerCouponManager,
  validateCouponPayload,
} from "@/components/seller/seller-product-coupons";
import { VI } from "@/lib/i18n/vi";
import {
  MAX_IMAGE_SIZE_MB,
  MAX_PRODUCT_IMAGES,
  MAX_PRODUCT_PRICE,
  MAX_SOURCE_FILE_SIZE_MB,
  MIN_PRODUCT_PRICE,
  mediaUrl,
} from "@/lib/constants";
import { productsApi } from "@/lib/products";
import { sellerApi, type ProductSourceUploadProgress } from "@/lib/seller";
import { formatCurrency } from "@/lib/utils";
import type { Category, ProductCouponPayload } from "@/types/product";
import type { SellerProduct, SellerProductPayload } from "@/types/seller";

interface SellerProductFormProps {
  productId?: string;
}

export function SellerProductForm({ productId }: SellerProductFormProps) {
  const router = useRouter();
  const [product, setProduct] = useState<SellerProduct | null>(null);
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState(String(MIN_PRODUCT_PRICE));
  const [demoUrl, setDemoUrl] = useState("");
  const [technologies, setTechnologies] = useState("Next.js, Tailwind CSS");
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [initialCoupon, setInitialCoupon] =
    useState<ProductCouponPayload | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(Boolean(productId));
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState("");
  const [sourceUploadError, setSourceUploadError] = useState("");
  const [sourceUploadProgress, setSourceUploadProgress] =
    useState<ProductSourceUploadProgress | null>(null);
  const sourceUploadAbortRef = useRef<AbortController | null>(null);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [imageToDelete, setImageToDelete] = useState<string | null>(null);
  const imagePreviews = useMemo(
    () =>
      imageFiles.map((file) => ({
        file,
        url: URL.createObjectURL(file),
      })),
    [imageFiles],
  );
  const priceHelpText = `Giá sản phẩm phải từ ${formatCurrency(
    MIN_PRODUCT_PRICE,
  )} đến ${formatCurrency(MAX_PRODUCT_PRICE)}.`;
  const priceError = useMemo(() => {
    if (!price.trim()) return "Vui lòng nhập giá sản phẩm.";
    const value = Number(price);
    if (!Number.isFinite(value)) return "Giá sản phẩm phải là số hợp lệ.";
    if (value < MIN_PRODUCT_PRICE) {
      return `Giá quá thấp. Vui lòng nhập từ ${formatCurrency(
        MIN_PRODUCT_PRICE,
      )} trở lên.`;
    }
    if (value > MAX_PRODUCT_PRICE) {
      return `Giá quá cao. Vui lòng nhập không quá ${formatCurrency(
        MAX_PRODUCT_PRICE,
      )}.`;
    }
    return "";
  }, [price]);
  const couponError = useMemo(
    () =>
      initialCoupon
        ? validateCouponPayload(initialCoupon, Number(price) || 0)
        : "",
    [initialCoupon, price],
  );

  useEffect(() => {
    return () => {
      imagePreviews.forEach((preview) => URL.revokeObjectURL(preview.url));
    };
  }, [imagePreviews]);

  useEffect(() => () => sourceUploadAbortRef.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadCategories() {
      try {
        const data = await productsApi.categories(controller.signal);
        setCategories(data);
        if (!productId && data[0]) {
          setCategoryId(data[0].id);
        }
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          setToastType("error");
          setMessage(
            error instanceof Error
              ? error.message
              : VI.MESSAGES.SOMETHING_WENT_WRONG,
          );
        }
      } finally {
        setCategoriesLoading(false);
      }
    }

    void loadCategories();
    return () => controller.abort();
  }, [productId]);

  useEffect(() => {
    if (!productId) return;
    const currentProductId = productId;

    async function load() {
      try {
        const data = await sellerApi.getProduct(currentProductId);
        setProduct(data);
        setTitle(data.title);
        setCategoryId(data.category.id);
        setShortDescription(data.shortDescription ?? "");
        setDescription(data.description);
        setPrice(String(data.price));
        setDemoUrl(data.demoUrl ?? "");
        setTechnologies(data.technologies.join(", "));
      } catch (error) {
        setToastType("error");
        setMessage(
          error instanceof Error ? error.message : VI.DASHBOARD.LOADING_PRODUCT,
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [productId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setImageUploadError("");
    setSourceUploadError("");
    setSourceUploadProgress(null);

    if (priceError) {
      setSaving(false);
      setToastType("error");
      setMessage(priceError);
      return;
    }

    if (couponError) {
      setSaving(false);
      setToastType("error");
      setMessage(couponError);
      return;
    }

    if (!productId && !sourceFile) {
      setSaving(false);
      setSourceUploadError(
        "Vui lòng chọn tệp .zip hoặc .rar nguồn sản phẩm trước khi lưu.",
      );
      setToastType("error");
      setMessage(
        "Vui lòng chọn tệp .zip hoặc .rar nguồn sản phẩm trước khi lưu.",
      );
      return;
    }

    if (sourceUploadError || imageUploadError) {
      setSaving(false);
      setToastType("error");
      setMessage(sourceUploadError || imageUploadError);
      return;
    }

    const payload: SellerProductPayload = {
      categoryId,
      title,
      shortDescription,
      description,
      price: Number(price),
      demoUrl: demoUrl || undefined,
      technologies: technologies
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      initialCoupon: !productId ? (initialCoupon ?? undefined) : undefined,
    };

    try {
      const uploadController = !productId ? new AbortController() : null;
      sourceUploadAbortRef.current = uploadController;
      const saved = productId
        ? await sellerApi.updateProduct(productId, payload, {
            sourceFile,
            imageFiles,
          })
        : await sellerApi.createProduct(payload, {
            sourceFile,
            imageFiles,
            upload: {
              onProgress: setSourceUploadProgress,
              signal: uploadController?.signal,
            },
          });

      setToastType("success");
      setMessage(VI.SELLER.PRODUCT_UPDATED);
      router.push("/seller/products");
      router.refresh();
    } catch (error) {
      setSourceUploadProgress(null);
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : VI.MESSAGES.SOMETHING_WENT_WRONG,
      );
    } finally {
      sourceUploadAbortRef.current = null;
      setSaving(false);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  function handleDemoImages(files?: FileList | null) {
    setImageUploadError("");
    if (!files) return;

    const selected = Array.from(files);
    const invalid = selected.find(
      (file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type),
    );
    if (invalid) {
      setImageUploadError("Chỉ hỗ trợ ảnh JPG, PNG hoặc WEBP");
      return;
    }

    const tooLarge = selected.find(
      (file) => file.size > MAX_IMAGE_SIZE_MB * 1024 * 1024,
    );
    if (tooLarge) {
      setImageUploadError(`Tối đa ${MAX_IMAGE_SIZE_MB}MB cho mỗi ảnh demo`);
      return;
    }

    const total =
      (product?.images.length ?? 0) + imageFiles.length + selected.length;
    if (total > MAX_PRODUCT_IMAGES) {
      setImageUploadError(`Tối đa ${MAX_PRODUCT_IMAGES} ảnh cho mỗi sản phẩm`);
      return;
    }

    setImageFiles((current) => [...current, ...selected]);
  }

  function handleSourceFile(file: File | null) {
    setSourceUploadError("");
    if (!file) {
      setSourceFile(null);
      return;
    }
    const fileName = file.name.toLowerCase();
    if (!fileName.endsWith(".zip") && !fileName.endsWith(".rar")) {
      setSourceFile(null);
      setSourceUploadError(
        "Vui lòng chọn tệp .zip hoặc .rar hợp lệ cho mã nguồn sản phẩm.",
      );
      return;
    }
    if (file.size > MAX_SOURCE_FILE_SIZE_MB * 1024 * 1024) {
      setSourceFile(null);
      setSourceUploadError(
        `Tệp sản phẩm vượt quá dung lượng cho phép. Vui lòng chọn tệp .zip hoặc .rar không quá ${MAX_SOURCE_FILE_SIZE_MB} MB.`,
      );
      return;
    }
    setSourceFile(file);
  }

  async function confirmDeleteImage() {
    if (!productId || !imageToDelete) return;
    const imageId = imageToDelete;
    try {
      await sellerApi.deleteImage(productId, imageId);
      setProduct((current) =>
        current
          ? {
              ...current,
              images: current.images.filter((image) => image.id !== imageId),
            }
          : current,
      );
      setToastType("success");
      setMessage("Đã xóa ảnh demo");
      setImageToDelete(null);
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : "Không thể xóa ảnh demo",
      );
    }
  }

  if (loading)
    return (
      <div className="neo-card bg-white p-6 font-black uppercase">
        {VI.DASHBOARD.LOADING_PRODUCT}
      </div>
    );

  return (
    <>
      <form onSubmit={handleSubmit} className="neo-card bg-white p-5">
        <div className="grid gap-4 md:grid-cols-2 items-start">
          <label className="grid gap-2">
            <span className="neo-label">{VI.SELLER.PRODUCT_TITLE}</span>
            <Input
              required
              minLength={3}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">{VI.PRODUCTS.CATEGORY}</span>
            <select
              required
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              disabled={categoriesLoading}
              className="h-12 border-2 border-black bg-white px-3 text-sm font-black uppercase outline-none shadow-brutal-sm focus:bg-acid disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">
                {categoriesLoading
                  ? VI.DASHBOARD.LOADING_CATEGORIES
                  : VI.PRODUCTS.CATEGORY}
              </option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2">
            <span className="neo-label">{VI.PRODUCTS.PRICE}</span>
            <Input
              type="number"
              min={MIN_PRODUCT_PRICE}
              max={MAX_PRODUCT_PRICE}
              step={1000}
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              aria-invalid={Boolean(priceError)}
            />
            <span className="text-xs font-bold text-muted">
              {priceHelpText}
            </span>
            {priceError ? (
              <span className="text-sm font-black text-punch">
                {priceError}
              </span>
            ) : null}
          </label>
          <label className="grid gap-2">
            <span className="neo-label">Liên kết demo (nếu có)</span>
            <Input
              value={demoUrl}
              onChange={(event) => setDemoUrl(event.target.value)}
              placeholder="https://..."
            />
          </label>
        </div>

        <label className="mt-4 grid gap-2">
          <span className="neo-label">{VI.SELLER.PRODUCT_DESCRIPTION}</span>
          <Input
            value={shortDescription}
            onChange={(event) => setShortDescription(event.target.value)}
          />
        </label>

        <label className="mt-4 grid gap-2">
          <span className="neo-label">{VI.PRODUCTS.DESCRIPTION}</span>
          <textarea
            required
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="min-h-40 border-2 border-black bg-white p-3 text-sm font-semibold outline-none shadow-brutal-sm focus:bg-acid"
          />
        </label>

        <label className="mt-4 grid gap-2">
          <span className="neo-label">Công nghệ</span>
          <Input
            value={technologies}
            onChange={(event) => setTechnologies(event.target.value)}
          />
        </label>

        {!productId ? (
          <InitialCouponSection
            value={initialCoupon}
            onChange={setInitialCoupon}
            productPrice={Number(price) || 0}
          />
        ) : null}

        <div
          className={`mt-4 grid items-start gap-4 ${
            productId ? "" : "md:grid-cols-2"
          }`}
        >
          <div className="grid gap-2">
            <span className="neo-label">Hình demo sản phẩm</span>
            <div className="min-h-40 border-2 border-black bg-paper p-3 shadow-brutal-sm">
              <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center border-2 border-dashed border-black bg-white p-4 text-center font-black uppercase transition hover:bg-acid">
                Chọn nhiều hình demo
                <span className="mt-1 text-xs font-semibold normal-case text-muted">
                  PNG, JPG hoặc WEBP, tối đa {MAX_IMAGE_SIZE_MB}MB/hình
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={saving}
                  onChange={(event) => {
                    handleDemoImages(event.target.files);
                    event.currentTarget.value = "";
                  }}
                />
              </label>

              {(product?.images.length ?? 0) + imagePreviews.length > 0 ? (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {(product?.images ?? []).map((image) => (
                    <div
                      key={image.id}
                      className="relative aspect-video overflow-hidden border-2 border-black bg-white"
                    >
                      <ImageWithLoading
                        src={mediaUrl(image.url)}
                        alt={image.altText ?? image.alt ?? title}
                        wrapperClassName="h-full w-full"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        className="absolute z-10 right-1 top-1 grid h-8 w-8 place-items-center border-2 border-black bg-punch shadow-brutal-sm"
                        onClick={() => setImageToDelete(image.id)}
                        aria-label="Xóa ảnh demo"
                      >
                        <X aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  {imagePreviews.map((preview, index) => (
                    <div
                      key={preview.url}
                      className="relative aspect-video overflow-hidden border-2 border-black bg-white"
                    >
                      <ImageWithLoading
                        src={preview.url}
                        alt={preview.file.name}
                        wrapperClassName="h-full w-full"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        className="absolute z-10 right-1 top-1 grid h-8 w-8 place-items-center border-2 border-black bg-punch shadow-brutal-sm"
                        onClick={() =>
                          setImageFiles((current) =>
                            current.filter(
                              (_, fileIndex) => fileIndex !== index,
                            ),
                          )
                        }
                        aria-label="Xóa ảnh đã chọn"
                      >
                        <X aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
              {uploadingImage ? (
                <p className="mt-2 text-sm font-black">Đang tải ảnh...</p>
              ) : null}
              {imageUploadError ? (
                <p className="mt-2 text-sm font-black text-punch">
                  {imageUploadError}
                </p>
              ) : null}
            </div>
          </div>
          {!productId ? (
            <div className="grid gap-3">
              <FileUploadField
                label="Tệp nguồn sản phẩm"
                accept=".zip,.rar"
                className="!h-auto"
                value={sourceFile}
                onChange={handleSourceFile}
                helperText={`Chỉ hỗ trợ .zip hoặc .rar, tối đa ${MAX_SOURCE_FILE_SIZE_MB}MB`}
                error={sourceUploadError}
                disabled={saving}
                isUploading={saving}
              />
              {sourceFile && sourceUploadProgress ? (
                <div className="grid gap-3">
                  <ProductSourceUploadProgressView
                    fileName={sourceFile.name}
                    progress={sourceUploadProgress}
                  />
                  {sourceUploadProgress.stage !== "finalizing" ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => sourceUploadAbortRef.current?.abort()}
                    >
                      <X aria-hidden="true" className="h-4 w-4" />
                      Hủy tải lên
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {product ? (
          <div
            className="mt-4 border-2 border-black bg-paper p-3 text-sm font-black shadow-brutal-sm"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span>Trạng thái hiện tại:</span>
              <StatusBadge value={product.status} domain="product" />
            </div>
            {product.status === "admin_hidden" ? (
              <p className="mt-1">
                Bạn có thể lưu nội dung đã chỉnh sửa, nhưng chỉ quản trị viên
                mới có thể khôi phục sản phẩm này.
              </p>
            ) : null}
          </div>
        ) : null}

        <Button
          type="submit"
          variant="pink"
          className="mt-5 w-full"
          disabled={
            saving ||
            Boolean(sourceUploadError) ||
            Boolean(imageUploadError) ||
            Boolean(couponError) ||
            (!productId && !sourceFile)
          }
        >
          {saving ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <Save aria-hidden="true" className="h-4 w-4 shrink-0" />
          )}
          {saving ? VI.COMMON.LOADING : "Lưu sản phẩm"}
        </Button>
      </form>
      {productId && product ? (
        <SellerProductFileSection
          productId={productId}
          productStatus={product.status}
        />
      ) : null}
      {productId && product ? (
        <SellerCouponManager
          productId={productId}
          productPrice={product.price}
        />
      ) : null}
      <Toast message={message} type={toastType} />
      <ConfirmDialog
        open={Boolean(imageToDelete)}
        title="Xóa ảnh này?"
        description="Ảnh đã lưu sẽ bị xóa khỏi sản phẩm."
        confirmText="Xóa ảnh"
        variant="danger"
        loading={saving}
        onConfirm={confirmDeleteImage}
        onClose={() => {
          if (!saving) setImageToDelete(null);
        }}
      />
    </>
  );
}
