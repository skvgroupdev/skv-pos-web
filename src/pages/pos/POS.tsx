import { POSCart } from "./components/POSCart";
import { POSProductGrid } from "./components/POSProductGrid";
import { useEffect, useRef } from "react";
import { useCart, useCartMutations } from "@/hooks/useCart";
import { usePOSStore } from "@/store/usePOSStore";
import type { POSSaleMode } from "./posSaleMode";

export default function POS() {
    const saleMode = usePOSStore((state) => state.saleMode);
    const setSaleMode = usePOSStore((state) => state.setSaleMode);
    const setSaleModeSyncing = usePOSStore((state) => state.setSaleModeSyncing);
    const { activeCart } = useCart();
    const { updateCartPrices, isUpdatingCartPrices } = useCartMutations();
    const syncedCartRef = useRef<{ cartId: string | null; mode: POSSaleMode }>({ cartId: null, mode: saleMode });

    useEffect(() => {
        setSaleModeSyncing(isUpdatingCartPrices);
    }, [isUpdatingCartPrices, setSaleModeSyncing]);

    useEffect(() => {
        if (!activeCart?._id) return;

        const hasItems = (activeCart.items?.length || 0) > 0;
        const previous = syncedCartRef.current;
        const isAlreadySynced = previous.cartId === activeCart._id && previous.mode === saleMode;

        if (isAlreadySynced) return;

        if (!hasItems) {
            syncedCartRef.current = { cartId: activeCart._id, mode: saleMode };
            return;
        }

        updateCartPrices(saleMode, {
            onSuccess: () => {
                syncedCartRef.current = { cartId: activeCart._id, mode: saleMode };
            },
            onError: () => {
                setSaleMode(previous.mode);
                syncedCartRef.current = previous;
            },
        });
    }, [activeCart?._id, activeCart?.items?.length, saleMode, setSaleMode, updateCartPrices]);

    return (
        <div className="flex h-full flex-col overflow-hidden bg-white font-lao text-slate-900">
            <POSProductGrid saleMode={saleMode} isSaleModeSyncing={isUpdatingCartPrices} />
            <POSCart saleMode={saleMode} isSaleModeSyncing={isUpdatingCartPrices} />
        </div>
    );
}
