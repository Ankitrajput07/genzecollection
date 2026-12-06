"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import type { Product, ProductVariant, ReelItem } from "@/lib/catalog";
import { cleanTitle } from "@/lib/catalog";
import { syncAbandonedCart, trackEvent } from "@/lib/tracker";

export interface CartLine {
  key: string;
  variantId: number;
  productHandle: string;
  title: string;
  variantTitle: string;
  price: number;
  image: string;
  quantity: number;
}

interface StoreContextValue {
  cart: CartLine[];
  cartCount: number;
  cartSubtotal: number;
  addToCart: (product: Product, variant?: ProductVariant, qty?: number, openDrawer?: boolean) => void;
  updateQty: (key: string, delta: number) => void;
  removeLine: (key: string) => void;
  clearCart: () => void;

  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  navOpen: boolean;
  setNavOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  sizeGuideOpen: boolean;
  setSizeGuideOpen: (open: boolean) => void;

  activeReelIndex: number | null;
  reelsList: ReelItem[];
  openReel: (reels: ReelItem[], index: number) => void;
  closeReel: () => void;
  stepReel: (delta: number) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);
const CART_STORAGE_KEY = "ydwc_clone_cart_v1";

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [cartOpen, setCartOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  const [reelsList, setReelsList] = useState<ReelItem[]>([]);
  const [activeReelIndex, setActiveReelIndex] = useState<number | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) setCart(JSON.parse(saved));
    } catch {
      // ignore storage errors
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart, hydrated]);

  // Body scroll lock when any overlay is open
  useEffect(() => {
    const locked = cartOpen || navOpen || searchOpen || sizeGuideOpen || activeReelIndex !== null;
    document.body.classList.toggle("is-locked", locked);
    return () => document.body.classList.remove("is-locked");
  }, [cartOpen, navOpen, searchOpen, sizeGuideOpen, activeReelIndex]);

  const addToCart = useCallback(
    (product: Product, variant?: ProductVariant, qty = 1, openDrawer = true) => {
      const chosen = variant ?? product.variants.find((v) => v.available) ?? product.variants[0];
      if (!chosen) return;
      const key = `${product.handle}::${chosen.id}`;
      const price = parseFloat(chosen.price) || 0;
      const image = product.images[0]?.src ?? "";
      const variantTitle = chosen.title && chosen.title !== "Default Title" ? chosen.title : "";

      setCart((prev) => {
        const idx = prev.findIndex((l) => l.key === key);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
          return next;
        }
        return [
          ...prev,
          {
            key,
            variantId: chosen.id,
            productHandle: product.handle,
            title: cleanTitle(product.title),
            variantTitle,
            price,
            image,
            quantity: qty,
          },
        ];
      });
      if (openDrawer) setCartOpen(true);
      trackEvent("add_to_cart", {
        productHandle: product.handle,
        properties: {
          title: cleanTitle(product.title),
          size: variantTitle || "Standard",
          price,
          qty,
        },
      });
    },
    []
  );

  const updateQty = useCallback((key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0)
    );
    trackEvent("cart_qty_updated", { properties: { key, delta } });
  }, []);

  const removeLine = useCallback((key: string) => {
    setCart((prev) => prev.filter((l) => l.key !== key));
    trackEvent("remove_from_cart", { properties: { key } });
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const openReel = useCallback((reels: ReelItem[], index: number) => {
    setReelsList(reels);
    setActiveReelIndex(index);
    const reel = reels[index];
    if (reel) {
      trackEvent("reel_watched", {
        properties: { name: reel.name, url: reel.url },
      });
    }
  }, []);

  const closeReel = useCallback(() => setActiveReelIndex(null), []);

  const stepReel = useCallback((delta: number) => {
    setActiveReelIndex((prev) => {
      if (prev === null) return null;
      const next = prev + delta;
      if (next < 0 || next >= reelsList.length) return prev;
      return next;
    });
  }, [reelsList.length]);

  const cartCount = cart.reduce((sum, l) => sum + l.quantity, 0);
  const cartSubtotal = cart.reduce((sum, l) => sum + l.price * l.quantity, 0);

  // Sync non-empty cart to abandoned cart tracker
  useEffect(() => {
    if (!hydrated || cart.length === 0) return;
    const t = setTimeout(() => {
      syncAbandonedCart({
        items: cart.map((l) => ({
          productHandle: l.productHandle,
          title: l.title,
          variantTitle: l.variantTitle,
          price: l.price,
          quantity: l.quantity,
        })),
        subtotal: cartSubtotal,
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [cart, cartSubtotal, hydrated]);

  return (
    <StoreContext.Provider
      value={{
        cart,
        cartCount,
        cartSubtotal,
        addToCart,
        updateQty,
        removeLine,
        clearCart,
        cartOpen,
        setCartOpen,
        navOpen,
        setNavOpen,
        searchOpen,
        setSearchOpen,
        sizeGuideOpen,
        setSizeGuideOpen,
        activeReelIndex,
        reelsList,
        openReel,
        closeReel,
        stepReel,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
