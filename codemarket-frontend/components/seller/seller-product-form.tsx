"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FileUploadField } from "@/components/ui/FileUploadField";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { VI } from "@/lib/i18n/vi";
import { productsApi } from "@/lib/products";
import { sellerApi } from "@/lib/seller";
import { formatStatus } from "@/lib/utils";
import type { Category } from "@/types/product";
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
  const [price, setPrice] = useState("0");
  const [demoUrl, setDemoUrl] = useState("");
  const [technologies, setTechnologies] = useState("Next.js, Tailwind CSS");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(Boolean(productId));
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingSource, setUploadingSource] = useState(false);
  const [imageUploadError, setImageUploadError] = useState("");
  const [sourceUploadError, setSourceUploadError] = useState("");
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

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
    };

    try {
      const saved = productId
        ? await sellerApi.updateProduct(productId, payload)
        : await sellerApi.createProduct(payload);

      if (imageFile) {
        try {
          setUploadingImage(true);
          await sellerApi.uploadImage(saved.id, imageFile);
        } catch (error) {
          setImageUploadError(
            error instanceof Error ? error.message : "Upload thất bại",
          );
          throw error;
        } finally {
          setUploadingImage(false);
        }
      }

      if (sourceFile) {
        try {
          setUploadingSource(true);
          await sellerApi.uploadSourceFile(saved.id, sourceFile);
        } catch (error) {
          setSourceUploadError(
            error instanceof Error ? error.message : "Upload thất bại",
          );
          throw error;
        } finally {
          setUploadingSource(false);
        }
      }

      setToastType("success");
      setMessage(VI.SELLER.PRODUCT_UPDATED);
      router.push("/seller/products");
      router.refresh();
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : VI.MESSAGES.SOMETHING_WENT_WRONG,
      );
    } finally {
      setSaving(false);
      window.setTimeout(() => setMessage(""), 2600);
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
        <div className="grid gap-4 md:grid-cols-2">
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
              min="0"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
            />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">{VI.SELLER.PREVIEW_IMAGE}</span>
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

        <div className="mt-4 grid items-stretch gap-4 md:grid-cols-2">
          <FileUploadField
            label="Ảnh xem trước"
            accept="image/jpeg,image/png,image/webp"
            value={imageFile ?? product?.images.find((item) => item.isThumbnail)?.url ?? product?.images[0]?.url ?? null}
            onChange={setImageFile}
            helperText="Hỗ trợ JPG, PNG, WEBP"
            error={imageUploadError}
            disabled={saving}
            isUploading={uploadingImage}
          />
          <FileUploadField
            label="Tệp nguồn (.zip/.rar)"
            accept=".zip,.rar"
            value={sourceFile ?? product?.files.find((item) => item.isActive)?.originalName ?? product?.files[0]?.originalName ?? null}
            onChange={setSourceFile}
            helperText="Chỉ hỗ trợ .zip hoặc .rar"
            error={sourceUploadError}
            disabled={saving}
            isUploading={uploadingSource}
          />
        </div>

        {product ? (
          <p className="mt-4 border-2 border-black bg-paper p-3 text-sm font-black shadow-brutal-sm">
            Trạng thái hiện tại: {formatStatus(product.status)}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="pink"
          className="mt-5 w-full"
          disabled={saving}
        >
          {saving ? VI.COMMON.LOADING : VI.SELLER.PRODUCT_UPDATED}
        </Button>
      </form>
      <Toast message={message} type={toastType} />
    </>
  );
}
