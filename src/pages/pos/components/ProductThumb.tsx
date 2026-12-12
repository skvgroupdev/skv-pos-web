import { ImageIcon } from "lucide-react";
import type { Product } from "@/api/products";
import { cn } from "@/lib/utils";

export function ProductThumb({ product, className }: { product: Product; className?: string }) {
    const imageUrl = product.imageVariants?.[0]?.small || product.imageVariants?.[0]?.medium || product.images?.[0];

    if (!imageUrl) {
        return (
            <div className={cn("flex shrink-0 items-center justify-center rounded bg-slate-100 text-slate-300", className)}>
                <ImageIcon className="h-5 w-5" />
            </div>
        );
    }

    return <img src={imageUrl} alt="" loading="lazy" className={cn("shrink-0 rounded object-contain", className)} />;
}
