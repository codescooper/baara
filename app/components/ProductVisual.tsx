import Image from "next/image";
import type { Product } from "../types";

export function ProductVisual({ product, className = "product-emoji" }: { product: Pick<Product, "name" | "emoji" | "imageUrl">; className?: string }) {
  return <span className={`${className}${product.imageUrl ? " has-photo" : ""}`} aria-hidden="true">
    {product.imageUrl
      ? <Image unoptimized src={product.imageUrl} alt="" width={80} height={80} />
      : product.emoji}
  </span>;
}
