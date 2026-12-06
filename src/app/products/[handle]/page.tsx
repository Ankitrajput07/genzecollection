import React from "react";
import { notFound } from "next/navigation";
import { fetchLiveProductByHandle, fetchLiveProducts } from "@/lib/liveCatalog";
import { ProductDetailView } from "@/components/ProductDetailView";

export const revalidate = 60;

export default async function ProductPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const [product, allLive] = await Promise.all([
    fetchLiveProductByHandle(handle),
    fetchLiveProducts(),
  ]);
  if (!product) notFound();

  const related = allLive.filter((p) => p.handle !== product.handle).slice(0, 6);
  return <ProductDetailView product={product} related={related} />;
}
