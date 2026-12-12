import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Plus, Minus, User, X, Crown } from "lucide-react";
import { toast } from "sonner";
import { getTenant } from "@/api/tenants";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { PaymentModal, type PaymentMethod } from "./PaymentModal";
import { ProductThumb } from "./ProductThumb";
import { CustomerPicker } from "./CustomerPicker";
import { CustomerSelectionModal } from "./CustomerSelectionModal";
import { useCart, useCartMutations } from "@/hooks/useCart";
import { usePOSStore } from "@/store/usePOSStore";
import { saleModeConfig, type POSSaleMode } from "../posSaleMode";
import type { CartItem } from "@/api/cart";
import type { Product } from "@/api/products";

type POSCartLine = Omit<CartItem, "product"> & { product: Product };

const LINE_COLUMNS = "xl:grid-cols-[56px_minmax(0,1fr)_96px_122px_112px_32px]";

function QuantityInput({ item, onUpdate, disabled }: { item: POSCartLine; onUpdate: (qty: number) => void; disabled: boolean }) {
    const commit = (input: HTMLInputElement) => {
        const newQty = parseInt(input.value);
        // ຄືນຄ່າເດີມໄວ້ກ່ອນ — ຈະປ່ຽນເມື່ອ server ຢືນຢັນແລ້ວ
        input.value = item.quantity.toString();
        if (!newQty || newQty < 0 || newQty === item.quantity) return;
        if (newQty > item.product.stock) {
            toast.error(`ບໍ່ສາມາດປ່ຽນໄດ້ເນື່ອງຈາກເກີນຈຳນວນສະຕ໋ອກ (ມີທັງໝົດ ${item.product.stock})`);
            return;
        }
        onUpdate(newQty);
    };

    return (
        <input
            key={item.quantity}
            defaultValue={item.quantity}
            onFocus={(e) => e.target.select()}
            onBlur={(e) => commit(e.target)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            disabled={disabled}
            inputMode="numeric"
            aria-label="ຈຳນວນ"
            className="h-9 w-12 border-x border-slate-200 bg-transparent text-center text-sm font-semibold tabular-nums outline-none focus:bg-slate-50"
        />
    );
}

export function POSCart({ saleMode, isSaleModeSyncing = false }: { saleMode: POSSaleMode; isSaleModeSyncing?: boolean }) {
    const { carts, activeCart, isLoading: isCartLoading } = useCart();
    const {
        addToCart,
        removeFromCart,
        removeCart, // Deletes the tab
        createCart, // Adds a new tab
        updateCustomer,
        updateCartItem,
        isLoading: isMutationLoading
    } = useCartMutations();
    const { activeCartId, setActiveCartId } = usePOSStore();

    // Fetch Tenant Info
    const { data: tenant } = useQuery({
        queryKey: ['tenant'],
        queryFn: getTenant
    });

    const isLoading = isCartLoading || isMutationLoading || isSaleModeSyncing;

    // Separate states for each modal to ensure no conflicts
    const [isPaymentOpen, setIsPaymentOpen] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
    const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
    const itemRefs = useRef<Record<string, HTMLLIElement | null>>({});
    const previousItemsRef = useRef<{ cartId: string | null; quantities: Record<string, number> }>({
        cartId: null,
        quantities: {},
    });
    const [focusedProductId, setFocusedProductId] = useState<string | null>(null);

    // Calculate Totals form Cart Data
    const items = (activeCart?.items || []) as POSCartLine[];

    // Placeholder for when BE supports customer in cart
    const customer = activeCart?.customer;
    const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
    const hasPlanPermission = tenant?.subscriptionPlan === "ENTERPRISE" || tenant?.subscriptionPlan === "PRO";
    const theme = saleModeConfig[saleMode];

    useEffect(() => {
        const cartId = activeCart?._id || null;
        const previous = previousItemsRef.current;
        const quantities = Object.fromEntries(items.map((item) => [item.product._id, item.quantity]));

        if (!cartId || previous.cartId !== cartId) {
            previousItemsRef.current = { cartId, quantities };
            setFocusedProductId(null);
            return;
        }

        const changedItem = items.find((item) => {
            const previousQuantity = previous.quantities[item.product._id] || 0;
            return item.quantity > previousQuantity;
        });

        previousItemsRef.current = { cartId, quantities };

        if (!changedItem) return;

        const productId = changedItem.product._id;
        setFocusedProductId(productId);
        requestAnimationFrame(() => {
            itemRefs.current[productId]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });

        const timeoutId = window.setTimeout(() => {
            setFocusedProductId((current) => (current === productId ? null : current));
        }, 1400);

        return () => window.clearTimeout(timeoutId);
    }, [activeCart?._id, items]);

    const handleCreateCart = () => {
        if (carts.length > 0 && !hasPlanPermission) {
            toast.error("Upgrade Plan Required", {
                description: "ກະລຸນາອັບເກຣດແພັກເກດເພື່ອເພີ່ມກະຕ່າຫຼາຍກວ່າ 1 (PRO/ENTERPRISE)"
            });
            return;
        }
        createCart();
    };

    const openPayment = (method: PaymentMethod) => {
        if (method === "DEBT" && !hasPlanPermission) {
            toast.error("ກະລຸນາອັບເກຣດ PRO/ENTERPRISE ເພື່ອໃຊ້ຕິດໜີ້");
            return;
        }
        setPaymentMethod(method);
        setIsPaymentOpen(true);
    };

    return (
        <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
            {isLoading && <div className={cn("absolute inset-x-0 top-0 z-20 h-0.5 animate-pulse", theme.activeBg)} />}

            {/* ລາຍການໃນບິນ */}
            <section className="flex min-h-0 min-w-0 flex-1 flex-col">
                <div className="flex h-12 shrink-0 items-stretch border-b border-slate-200 px-4">
                    <div className="scrollbar-hide flex min-w-0 flex-1 items-stretch gap-5 overflow-x-auto">
                        {carts.map((cart) => {
                            const isActive = activeCartId === cart._id;
                            return (
                                <div
                                    key={cart._id}
                                    className={cn("flex shrink-0 items-center border-b-2", isActive ? theme.activeBorder : "border-transparent")}
                                >
                                    <button
                                        type="button"
                                        onClick={() => setActiveCartId(cart._id)}
                                        className={cn("h-full text-sm", isActive ? "font-semibold text-slate-900" : "text-slate-500 hover:text-slate-900")}
                                    >
                                        {cart.name} <span className="tabular-nums text-slate-400">{cart.items.length}</span>
                                    </button>
                                    {carts.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => removeCart(cart._id)}
                                            disabled={isLoading}
                                            title="ປິດກະຕ່ານີ້"
                                            className="ml-1 p-1 text-slate-300 hover:text-red-600"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                        <button
                            type="button"
                            onClick={handleCreateCart}
                            disabled={isLoading}
                            title="ເພີ່ມກະຕ່າ"
                            className="flex shrink-0 items-center gap-1 px-1 text-slate-500 hover:text-slate-900"
                        >
                            <Plus className="h-4 w-4" />
                            {carts.length > 0 && !hasPlanPermission && <Crown className="h-3 w-3 text-yellow-500" />}
                        </button>
                    </div>
                    {activeCart && items.length > 0 && (
                        <button
                            type="button"
                            onClick={() => removeCart(activeCart._id)}
                            disabled={isLoading}
                            className="shrink-0 pl-4 text-sm text-slate-500 hover:text-red-600"
                        >
                            ລ້າງບິນ
                        </button>
                    )}
                </div>

                {items.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center">
                        <p className="text-base font-semibold text-slate-700">ຍິງບາໂຄດເພື່ອເລີ່ມຂາຍ</p>
                        <p className="text-sm text-slate-500">ຫຼື ພິມຊື່ສິນຄ້າ / ເລກ Catalog ຢູ່ດ້ານເທິງ</p>
                    </div>
                ) : (
                    <div className="min-h-0 flex-1 overflow-y-auto">
                        <div className={cn("sticky top-0 z-10 hidden h-9 items-center gap-x-4 border-b border-slate-200 bg-white px-4 text-xs text-slate-500 xl:grid", LINE_COLUMNS)}>
                            <span className="col-span-2">ສິນຄ້າ</span>
                            <span className="text-right">ລາຄາ</span>
                            <span className="text-center">ຈຳນວນ</span>
                            <span className="text-right">ລວມ</span>
                        </div>
                        <ul className="divide-y divide-slate-100">
                            {items.map((item) => (
                                <li
                                    key={item.product._id}
                                    ref={(node) => {
                                        itemRefs.current[item.product._id] = node;
                                    }}
                                    className={cn(
                                        "grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-2 transition-colors duration-500",
                                        LINE_COLUMNS,
                                        focusedProductId === item.product._id && theme.softBg
                                    )}
                                >
                                    <ProductThumb product={item.product} className="row-span-2 h-14 w-14 xl:row-span-1" />
                                    <div className="min-w-0">
                                        <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">{item.product.name}</p>
                                        <p className="mt-0.5 truncate text-xs text-slate-500">
                                            <span className="xl:hidden">{item.price.toLocaleString()} · </span>
                                            {`ເຫຼືອ ${Math.max(0, item.product.stock - item.quantity)} ${item.product.unit || ""} · ${item.product.barcode || "-"}`}
                                            {item.product.catalog?.page && ` · Page ${item.product.catalog.page}`}
                                            {item.product.catalog?.number && ` · Number ${item.product.catalog.number}`}
                                        </p>
                                    </div>
                                    <span className="hidden text-right text-sm tabular-nums text-slate-600 xl:block">{item.price.toLocaleString()}</span>
                                    <div className="col-start-2 row-start-2 flex w-fit items-center rounded-md border border-slate-200 xl:col-auto xl:row-auto xl:justify-self-center">
                                        <button
                                            type="button"
                                            onClick={() => addToCart({ productId: item.product._id, quantity: -1, price: item.price })}
                                            disabled={isLoading}
                                            title="ຫຼຸດ"
                                            className="flex h-9 w-9 items-center justify-center text-slate-600 hover:bg-slate-50"
                                        >
                                            <Minus className="h-4 w-4" />
                                        </button>
                                        <QuantityInput
                                            item={item}
                                            onUpdate={(newQty) => updateCartItem({
                                                productId: item.product._id,
                                                quantity: newQty,
                                                price: item.price,
                                                currentQuantity: item.quantity
                                            })}
                                            disabled={isLoading}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (item.quantity + 1 > item.product.stock) {
                                                    toast.error(`ບໍ່ສາມາດເພີ່ມໄດ້ເນື່ອງຈາກເກີນຈຳນວນສະຕ໋ອກ (ມີທັງໝົດ ${item.product.stock})`);
                                                    return;
                                                }
                                                addToCart({ productId: item.product._id, quantity: 1, price: item.price });
                                            }}
                                            disabled={isLoading}
                                            title="ເພີ່ມ"
                                            className="flex h-9 w-9 items-center justify-center text-slate-600 hover:bg-slate-50"
                                        >
                                            <Plus className="h-4 w-4" />
                                        </button>
                                    </div>
                                    <span className="col-start-3 row-start-2 text-right text-base font-semibold tabular-nums text-slate-900 xl:col-auto xl:row-auto">
                                        {(item.price * item.quantity).toLocaleString()}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => removeFromCart(item.product._id)}
                                        disabled={isLoading}
                                        title="ລົບລາຍການ"
                                        className="col-start-3 row-start-1 justify-self-end p-2 text-slate-400 hover:text-red-600 xl:col-auto xl:row-auto"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </section>

            {/* ລູກຄ້າ + ຍອດລວມ + ຮັບເງິນ */}
            <aside className="flex shrink-0 flex-col border-t border-slate-200 lg:w-[320px] lg:border-l lg:border-t-0 xl:w-[360px]">
                <div className="flex h-12 shrink-0 items-center border-b border-slate-200 px-4 lg:hidden">
                    <button
                        type="button"
                        onClick={() => setIsCustomerModalOpen(true)}
                        disabled={!activeCart}
                        className="flex h-full min-w-0 flex-1 items-center gap-2 text-left text-sm"
                    >
                        <User className="h-4 w-4 shrink-0 text-slate-400" />
                        <span className={cn("truncate", customer ? "font-semibold text-slate-900" : "text-slate-500")}>
                            {customer ? customer.name : "ເລືອກລູກຄ້າ (ບໍ່ບັງຄັບ)"}
                        </span>
                    </button>
                    {customer && (
                        <button type="button" onClick={() => updateCustomer(null)} disabled={isLoading} title="ເອົາລູກຄ້າອອກ" className="p-2 text-slate-400 hover:text-red-600">
                            <X className="h-4 w-4" />
                        </button>
                    )}
                </div>

                {/* ຈໍໃຫຍ່: ຄົ້ນຫາລູກຄ້າໄດ້ເລີຍ ບໍ່ຕ້ອງເປີດ modal */}
                <div className="hidden min-h-0 flex-1 flex-col lg:flex">
                    {customer ? (
                        <div className="flex items-start justify-between gap-2 py-4 pl-5 pr-3">
                            <div className="min-w-0 space-y-1 text-sm text-slate-500">
                                <p className="text-base font-semibold text-slate-900">{customer.name}</p>
                                <p className="tabular-nums">{customer.phone}</p>
                                {customer.address && <p>{customer.address}</p>}
                                {customer.totalDebt > 0 && (
                                    <p className="tabular-nums text-red-600">ໜີ້ຄ້າງ {customer.totalDebt.toLocaleString()}</p>
                                )}
                            </div>
                            <button type="button" onClick={() => updateCustomer(null)} disabled={isLoading} title="ປ່ຽນລູກຄ້າ" className="p-2 text-slate-400 hover:text-red-600">
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    ) : (
                        activeCart && (
                            <CustomerPicker key={activeCart._id} isInline onSelect={(selected) => updateCustomer(selected._id)} />
                        )
                    )}
                </div>

                <div className="flex shrink-0 flex-col gap-3 p-4 lg:gap-5 lg:border-t lg:border-slate-200 lg:p-5">
                    <div className="flex items-end justify-between gap-3 lg:block">
                        <p className="text-sm text-slate-500">
                            {items.length} ລາຍການ · {totalQuantity} ຊິ້ນ
                        </p>
                        <p className="whitespace-nowrap text-3xl font-bold tabular-nums tracking-tight text-slate-900 lg:mt-1 lg:text-4xl">
                            {(activeCart?.total ?? 0).toLocaleString()} <span className="text-base font-medium text-slate-500">LAK</span>
                        </p>
                    </div>

                    <div className="grid grid-cols-4 gap-2 lg:grid-cols-2">
                        <Button
                            className={cn("col-span-2 h-14 text-base font-semibold text-white", theme.buttonSolid)}
                            onClick={() => openPayment("CASH")}
                            disabled={items.length === 0 || isLoading}
                        >
                            ຮັບເງິນສົດ
                        </Button>
                        <Button variant="outline" className="h-14 font-semibold shadow-none lg:h-12" onClick={() => openPayment("TRANSFER")} disabled={items.length === 0 || isLoading}>
                            ເງິນໂອນ
                        </Button>
                        <Button variant="outline" className="h-14 font-semibold shadow-none lg:h-12" onClick={() => openPayment("DEBT")} disabled={items.length === 0 || isLoading}>
                            ຕິດໜີ້
                            {!hasPlanPermission && <Crown className="h-3 w-3 text-yellow-500" />}
                        </Button>
                    </div>
                </div>
            </aside>

            {/* Render Modals at Root Level */}
            {activeCart && (
                <PaymentModal
                    open={isPaymentOpen}
                    onClose={() => setIsPaymentOpen(false)}
                    totalAmount={activeCart.total}
                    cart={activeCart}
                    initialMethod={paymentMethod}
                />
            )}

            <CustomerSelectionModal
                open={isCustomerModalOpen}
                selectedId={customer?._id}
                onClose={() => setIsCustomerModalOpen(false)}
                onSelect={(customer) => {
                    updateCustomer(customer?._id || null); // Pass ID
                    setIsCustomerModalOpen(false);
                }}
            />
        </div>
    );
}
