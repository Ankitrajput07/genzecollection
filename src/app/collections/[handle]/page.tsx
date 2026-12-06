import React from "react";
import { fetchLiveCollectionByHandle } from "@/lib/liveCatalog";
import { CollectionView } from "@/components/CollectionView";

export const revalidate = 60;

export default async function CollectionPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const { collection, products } = await fetchLiveCollectionByHandle(handle);

  return <CollectionView collection={collection} products={products} />;
}
