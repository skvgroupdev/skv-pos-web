import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { getProductByBarcode, getProducts, type Product } from "@/api/products";
import { useGetProducts } from "@/hooks/useProducts";
import { BarcodeScannerModal } from "@/pages/shop/components/BarcodeScannerModal";
import { useCart, useCartMutations } from "@/hooks/useCart";
import { cn } from "@/lib/utils";
import { getProductSalePrice, isWholesalePriceFallback, saleModeConfig, type POSSaleMode } from "../posSaleMode";
import { ProductThumb } from "./ProductThumb";

const RESULT_LIMIT = 30;

const EMPTY_CATALOG = { No: "", code: "", page: "", number: "" };
type CatalogSearch = typeof EMPTY_CATALOG;

const CATALOG_FIELDS: { key: keyof CatalogSearch; label: string }[] = [
    { key: "No", label: "Cat. No" },
    { key: "code", label: "Code" },
    { key: "page", label: "Page" },
    { key: "number", label: "Number" },
];

const EMPTY_SEARCH = { text: "", catalog: EMPTY_CATALOG };

const hasCatalog = (catalog: CatalogSearch) => Object.values(catalog).some((value) => value.trim());

const toFilters = (catalog: CatalogSearch) => ({
    status: "active",
    sort: "best_selling",
    catalogNo: catalog.No.trim() || undefined,
    catalogCode: catalog.code.trim() || undefined,
    catalogPage: catalog.page.trim() || undefined,
    catalogNumber: catalog.number.trim() || undefined,
});

/** ໂຕອັກສອນຕາມຕຳແໜ່ງປຸ່ມ — ເຄື່ອງສະແກນຈະພິມອອກເປັນພາສາລາວ ຖ້າຄອມຕັ້ງແປ້ນພິມລາວໄວ້ */
const getPhysicalChar = (e: KeyboardEvent) => {
    if (e.code.startsWith("Digit")) return e.code.slice(5);
    if (e.code.startsWith("Key")) return e.shiftKey ? e.code.slice(3) : e.code.slice(3).toLowerCase();
    if (/^Numpad\d$/.test(e.code)) return e.code.slice(6);
    if (e.code === "Minus" || e.code === "NumpadSubtract") return "-";
    return "";
};

interface POSProductGridProps {
    saleMode: POSSaleMode;
    isSaleModeSyncing?: boolean;
}

export function POSProductGrid({ saleMode, isSaleModeSyncing = false }: POSProductGridProps) {
    const [search, setSearch] = useState(EMPTY_SEARCH);
    const [debouncedSearch, setDebouncedSearch] = useState(EMPTY_SEARCH);
    const [isOpen, setIsOpen] = useState(false);
    const [highlighted, setHighlighted] = useState(-1);
    const [isAdding, setIsAdding] = useState(false);
    const [isScanModalOpen, setIsScanModalOpen] = useState(false);
    const [isLookingUp, setIsLookingUp] = useState(false);

    const wrapperRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const scanBufferRef = useRef("");

    const { activeCart } = useCart();
    const { addToCart, isLoading: isCartLoading } = useCartMutations();
    const theme = saleModeConfig[saleMode];

    const hasSearch = !!search.text.trim() || hasCatalog(search.catalog);
    const hasDebouncedSearch = !!debouncedSearch.text.trim() || hasCatalog(debouncedSearch.catalog);

    useEffect(() => {
        const timeoutId = window.setTimeout(() => setDebouncedSearch(search), 250);
        return () => window.clearTimeout(timeoutId);
    }, [search]);

    const { data, isFetching } = useGetProducts(
        1,
        RESULT_LIMIT,
        debouncedSearch.text.trim(),
        toFilters(debouncedSearch.catalog),
        hasDebouncedSearch
    );
    const isSearching = isFetching || search !== debouncedSearch;
    const results: Product[] = isSearching ? [] : data?.data || [];

    const changeSearch = (next: typeof EMPTY_SEARCH) => {
        setSearch(next);
        setHighlighted(-1);
        setIsOpen(!!next.text.trim() || hasCatalog(next.catalog));
    };

    const resetSearch = () => {
        scanBufferRef.current = "";
        setDebouncedSearch(EMPTY_SEARCH);
        changeSearch(EMPTY_SEARCH);
        inputRef.current?.focus();
    };

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (!wrapperRef.current?.contains(e.target as Node)) setIsOpen(false);
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const recordScanKey = (e: KeyboardEvent) => {
        const input = inputRef.current;
        const isReplacingAll = !input?.value || (input.selectionStart === 0 && input.selectionEnd === input.value.length);
        if (isReplacingAll) scanBufferRef.current = "";
        scanBufferRef.current += getPhysicalChar(e);
    };

    // ຍິງບາໂຄດໄດ້ທຸກເວລາ ໂດຍບໍ່ຕ້ອງກົດຊ່ອງຄົ້ນຫາກ່ອນ
    useEffect(() => {
        const handleGlobalKey = (e: KeyboardEvent) => {
            if (e.key.length !== 1 || e.key === " " || e.ctrlKey || e.altKey || e.metaKey) return;
            if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable], [role=dialog]")) return;
            if (document.querySelector("[role=dialog]")) return;
            inputRef.current?.focus();
            inputRef.current?.select();
            recordScanKey(e);
        };
        document.addEventListener("keydown", handleGlobalKey);
        return () => document.removeEventListener("keydown", handleGlobalKey);
    }, []);

    const handleAddToCart = (product: Product) => {
        if (isCartLoading || isAdding || isSaleModeSyncing) return;

        if (product.status === "inactive") {
            toast.error("ສິນຄ້າບໍ່ພ້ອມໃຊ້ງານ");
            return;
        }

        if (product.stock <= 0) {
            toast.error("ສິນຄ້າໝົດສະຕ໋ອກ");
            return;
        }

        const currentQty = activeCart?.items?.find((item) => item.product?._id === product._id)?.quantity || 0;
        if (currentQty + 1 > product.stock) {
            toast.error(`ບໍ່ສາມາດເພີ່ມໄດ້ເນື່ອງຈາກເກີນຈຳນວນສະຕ໋ອກ (ມີທັງໝົດ ${product.stock})`);
            return;
        }

        setIsAdding(true);
        addToCart(
            { productId: product._id, quantity: 1, price: getProductSalePrice(product, saleMode) },
            { onSuccess: resetSearch, onSettled: () => setIsAdding(false) }
        );
    };

    const submitBarcode = async (code: string, scannedCode = "") => {
        setIsLookingUp(true);
        try {
            for (const candidate of new Set([code, scannedCode, scannedCode.toLowerCase()])) {
                const product = candidate && (await getProductByBarcode(candidate));
                if (product) {
                    handleAddToCart(product);
                    return;
                }
            }
            // ບໍ່ເພີ່ມອັນທີ່ຄ້າຍກັນໃຫ້ເອງ — ພະນັກງານຕ້ອງເລືອກຈາກລາຍການ
            toast.error(`ບໍ່ມີບາໂຄດ "${code}"`);
            inputRef.current?.select();
        } catch {
            toast.error("ຄົ້ນຫາສິນຄ້າບໍ່ສຳເລັດ");
        } finally {
            setIsLookingUp(false);
        }
    };

    /** ເພີ່ມໃຫ້ເລີຍ ສະເພາະເມື່ອມີສິນຄ້າດຽວທີ່ຕົງທຸກຊ່ອງທີ່ພິມ (ໜ້າ/ເລກດຽວກັນ ອາດມີໃນຫຼາຍ catalog) */
    const submitCatalog = async () => {
        setIsLookingUp(true);
        try {
            const response = await getProducts(1, RESULT_LIMIT, undefined, toFilters(search.catalog));
            const found: Product[] = response.data || [];
            const exact = found.filter((product) =>
                CATALOG_FIELDS.every(({ key }) => {
                    const value = search.catalog[key].trim().toLowerCase();
                    return !value || product.catalog?.[key]?.toLowerCase() === value;
                })
            );
            if (exact.length === 1 && found.length < RESULT_LIMIT) handleAddToCart(exact[0]);
        } catch {
            toast.error("ຄົ້ນຫາສິນຄ້າບໍ່ສຳເລັດ");
        } finally {
            setIsLookingUp(false);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!hasSearch || isLookingUp) return;

        if (isOpen && results[highlighted]) {
            handleAddToCart(results[highlighted]);
        } else if (hasCatalog(search.catalog)) {
            void submitCatalog();
        } else {
            void submitBarcode(search.text.trim(), scanBufferRef.current);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Escape") {
            resetSearch();
        } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlighted((index) => Math.min(index + 1, results.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlighted((index) => Math.max(index - 1, 0));
        }
    };

    const handleCameraScanned = async (code: string, keepOpen = false) => {
        setIsScanModalOpen(false);
        await submitBarcode(code);
        if (keepOpen) {
            setTimeout(() => setIsScanModalOpen(true), 300);
        }
    };

    return (
        <div ref={wrapperRef} className="relative z-30 shrink-0 border-b border-slate-200 bg-white">
            <form onSubmit={handleSubmit} onKeyDown={handleKeyDown} className="flex flex-col md:h-14 md:flex-row">
                <div className="flex h-14 min-w-0 items-center gap-3 px-4 md:flex-1">
                    {isLookingUp ? (
                        <Loader2 className={cn("h-5 w-5 shrink-0 animate-spin", theme.accentText)} />
                    ) : (
                        <Search className="h-5 w-5 shrink-0 text-slate-400" />
                    )}
                    <input
                        ref={inputRef}
                        value={search.text}
                        onChange={(e) => changeSearch({ text: e.target.value, catalog: EMPTY_CATALOG })}
                        onKeyDown={(e) => {
                            if (e.key === "Backspace") scanBufferRef.current = scanBufferRef.current.slice(0, -1);
                            else if (!e.ctrlKey && !e.altKey && !e.metaKey) recordScanKey(e.nativeEvent);
                        }}
                        onFocus={() => setIsOpen(hasSearch)}
                        placeholder="ຍິງບາໂຄດ ຫຼື ພິມຊື່ສິນຄ້າ"
                        aria-label="ຍິງບາໂຄດ ຫຼື ພິມຊື່ສິນຄ້າ"
                        autoComplete="off"
                        autoFocus={window.matchMedia("(min-width: 1025px)").matches}
                        className="h-full min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400"
                    />
                    {hasSearch && (
                        <button type="button" onClick={resetSearch} title="ລ້າງ" className="p-2 text-slate-400 hover:text-slate-700">
                            <X className="h-4 w-4" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setIsScanModalOpen(true)}
                        title="ສະແກນດ້ວຍກ້ອງ"
                        className="p-2 text-slate-500 hover:text-slate-900"
                    >
                        <Camera className="h-5 w-5" />
                    </button>
                </div>

                <div className="grid h-12 grid-cols-4 divide-x divide-slate-200 border-t border-slate-200 md:h-auto md:border-l md:border-t-0">
                    {CATALOG_FIELDS.map(({ key, label }) => (
                        <label key={key} className="flex min-w-0 flex-col justify-center px-3 focus-within:bg-slate-50 md:w-[84px]">
                            <span className="text-[11px] leading-tight text-slate-500">{label}</span>
                            <input
                                value={search.catalog[key]}
                                onChange={(e) =>
                                    changeSearch({ text: "", catalog: { ...search.catalog, [key]: e.target.value } })
                                }
                                onFocus={() => setIsOpen(hasSearch)}
                                placeholder="–"
                                autoComplete="off"
                                className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-300"
                            />
                        </label>
                    ))}
                </div>
                {/* ຟອມທີ່ມີຫຼາຍຊ່ອງ ຕ້ອງມີປຸ່ມ submit ຈຶ່ງກົດ Enter ໄດ້ */}
                <button type="submit" className="hidden" />
            </form>

            {isOpen && hasSearch && (
                <div className="absolute inset-x-0 top-full max-h-[65vh] overflow-y-auto border-y border-slate-200 bg-white shadow-lg">
                    {results.length === 0 ? (
                        <p className="px-4 py-5 text-sm text-slate-500">{isSearching ? "ກຳລັງຄົ້ນຫາ..." : "ບໍ່ພົບສິນຄ້າ"}</p>
                    ) : (
                        <ul className="divide-y divide-slate-100">
                            {results.map((product, index) => (
                                <SearchResultRow
                                    key={product._id}
                                    product={product}
                                    saleMode={saleMode}
                                    isHighlighted={index === highlighted}
                                    isDisabled={isAdding}
                                    onSelect={() => handleAddToCart(product)}
                                />
                            ))}
                        </ul>
                    )}
                </div>
            )}

            <BarcodeScannerModal
                isOpen={isScanModalOpen}
                onClose={() => setIsScanModalOpen(false)}
                onBarcodeScanned={handleCameraScanned}
                isLoading={isLookingUp}
            />
        </div>
    );
}

interface SearchResultRowProps {
    product: Product;
    saleMode: POSSaleMode;
    isHighlighted: boolean;
    isDisabled: boolean;
    onSelect: () => void;
}

function SearchResultRow({ product, saleMode, isHighlighted, isDisabled, onSelect }: SearchResultRowProps) {
    const rowRef = useRef<HTMLButtonElement>(null);
    const theme = saleModeConfig[saleMode];
    const isOutOfStock = product.stock <= 0;
    const catalogText = CATALOG_FIELDS.filter(({ key }) => product.catalog?.[key])
        .map(({ key, label }) => `${label} ${product.catalog?.[key]}`)
        .join(" · ");

    useEffect(() => {
        if (isHighlighted) rowRef.current?.scrollIntoView({ block: "nearest" });
    }, [isHighlighted]);

    return (
        <li>
            <button
                ref={rowRef}
                type="button"
                onClick={onSelect}
                disabled={isDisabled || isOutOfStock}
                className={cn(
                    "flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-slate-50",
                    isHighlighted && theme.softBg,
                    isOutOfStock && "opacity-50"
                )}
            >
                <ProductThumb product={product} className="h-11 w-11" />
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{product.name}</p>
                    <p className="truncate text-xs text-slate-500">
                        {product.barcode || "-"}
                        {catalogText && ` · ${catalogText}`}
                    </p>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                    <p className="text-sm font-semibold text-slate-900">{getProductSalePrice(product, saleMode).toLocaleString()}</p>
                    <p className={cn("text-xs", isOutOfStock ? "text-red-600" : "text-slate-500")}>
                        {isWholesalePriceFallback(product, saleMode) && <span className="text-amber-700">ໃຊ້ລາຄາປີກ · </span>}
                        {isOutOfStock ? "ໝົດ" : `ເຫຼືອ ${product.stock} ${product.unit || ""}`}
                    </p>
                </div>
            </button>
        </li>
    );
}
