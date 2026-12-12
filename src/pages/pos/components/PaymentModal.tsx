import { useState, useEffect, useRef } from "react";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createOrder, type Customer } from "@/api/pos";
import { ChevronDown, Crown, User, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { getTenant } from "@/api/tenants";
import PrintBill from "./PrintBill";
import { BarcodeLoadingOverlay } from "@/components/ui/barcode-loading-overlay";
import { usePOSStore } from "@/store/usePOSStore";
import type { BillPrintData } from "./bill-templates/billPrintUtils";
import { type Cart } from "@/api/cart";
import { saleModeConfig } from "../posSaleMode";
import { CustomerPicker } from "./CustomerPicker";

interface PaymentModalProps {
    open: boolean;
    onClose: () => void;
    totalAmount: number;
    cart: Cart;
    initialMethod: PaymentMethod;
}

export type PaymentMethod = "CASH" | "TRANSFER" | "DEBT";

interface CheckoutPaymentLine {
    currency: string;
    amount: number;
    rate: number;
    amountInLAK: number;
    method: "CASH" | "TRANSFER";
    reference?: string;
}

interface CheckoutPayload {
    cartId: string;
    paymentMethod: PaymentMethod;
    discount: number;
    exchangeRates: Array<{ currency: string; rate: number }>;
    customerId?: string;
    paidAmount: number;
    saleMode: string;
    payments?: CheckoutPaymentLine[];
}

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
    { value: "CASH", label: "ເງິນສົດ" },
    { value: "TRANSFER", label: "ເງິນໂອນ" },
    { value: "DEBT", label: "ຕິດໜີ້" },
];

function getErrMsg(error: unknown, fallback: string) {
    if (typeof error === "object" && error !== null && "response" in error) {
        const r = (error as { response?: { data?: { error?: string } } }).response;
        return r?.data?.error || fallback;
    }
    if (error instanceof Error) return error.message;
    return fallback;
}

export function PaymentModal({ open, onClose, totalAmount, cart, initialMethod }: PaymentModalProps) {
    const { exchangeRates, saleMode } = usePOSStore();

    const { data: tenant } = useQuery({ queryKey: ["tenant"], queryFn: getTenant });

    const [method, setMethod]                   = useState<PaymentMethod>("CASH");
    const [discount, setDiscount]               = useState("0");
    const [amountStr, setAmountStr]             = useState("0");
    const [isExactAmount, setIsExactAmount]     = useState(false); // ຮັບພໍດີຍອດ — ປ່ຽນຕາມສ່ວນຫຼຸດ
    const [selectedCurrency, setSelectedCurrency] = useState("LAK");
    const [transferReference, setTransferReference] = useState("");
    const [selectedCustomer, setSelected]       = useState<Customer | null>(null);
    const [orderToPrint, setOrderToPrint]       = useState<BillPrintData | null>(null);
    const [customerOpen, setCustomerOpen]       = useState(false);

    const amountRef = useRef<HTMLInputElement>(null);
    const queryClient = useQueryClient();

    const createOrderMutation = useMutation({
        mutationFn: createOrder,
        onSuccess: (newOrder) => {
            onClose();
            queryClient.invalidateQueries({ queryKey: ["products"] });
            queryClient.invalidateQueries({ queryKey: ["carts"] });
            queryClient.invalidateQueries({ queryKey: ["customers"] });
            if (newOrder) setOrderToPrint(newOrder as BillPrintData);
            toast.success("ຊຳລະເງິນສຳເລັດ!");
        },
        onError: (err) => toast.error("ຊຳລະບໍ່ສຳເລັດ: " + getErrMsg(err, "ເກີດຂໍ້ຜິດພາດ")),
    });

    // ── derived ──────────────────────────────────────────────────────────────
    const numDiscount      = parseFloat(discount.replace(/,/g, "")) || 0;
    const finalTotal       = Math.max(0, totalAmount - numDiscount);
    const selectedRate     = selectedCurrency === "LAK" ? 1 : (exchangeRates.find(r => r.currency === selectedCurrency)?.rate ?? 1);
    const exactAmount      = selectedCurrency === "LAK" ? finalTotal : Math.ceil(finalTotal / selectedRate);
    const numAmount        = isExactAmount ? exactAmount : parseFloat(amountStr.replace(/,/g, "")) || 0;
    const paid             = selectedCurrency === "LAK" ? numAmount : Math.round(numAmount * selectedRate);
    const balanceRemaining = Math.max(0, finalTotal - paid);
    const change           = method === "DEBT" ? 0 : Math.max(0, paid - finalTotal);
    const debtAmount       = method === "DEBT" ? balanceRemaining : 0;
    const amountIsValid    = method === "DEBT"
        ? !!selectedCustomer && paid <= finalTotal
        : paid >= finalTotal;
    const canConfirm       = amountIsValid;

    useEffect(() => {
        if (!open) return;
        const t = window.setTimeout(() => {
            setMethod(initialMethod);
            setIsExactAmount(initialMethod === "TRANSFER");
            setSelected(cart?.customer || null);
            setCustomerOpen(false);
            setDiscount("0");
            setAmountStr("0");
            setSelectedCurrency("LAK");
            setTransferReference("");
        }, 0);
        return () => window.clearTimeout(t);
    }, [open, cart, initialMethod]);

    const handleConfirm = () => {
        if (createOrderMutation.isPending) return;
        if (method === "DEBT" && !selectedCustomer) {
            toast.error("ກະລຸນາເລືອກລູກຄ້າ");
            return;
        }
        if (method === "DEBT" && paid > finalTotal) {
            toast.error("ຈຳນວນເກີນຍອດທັງໝົດ");
            return;
        }
        if (method !== "DEBT" && paid < finalTotal) {
            toast.error("ຈຳນວນເງິນບໍ່ພຽງພໍ");
            return;
        }
        const payload: CheckoutPayload = {
            cartId:        cart._id,
            paymentMethod: method,
            discount:      numDiscount,
            exchangeRates: exchangeRates.map((r) => ({ currency: r.currency, rate: r.rate })),
            customerId:    selectedCustomer?._id,
            paidAmount:    paid,
            saleMode,
        };
        // ส่ง payments array เฉพาะเมื่อมีการรับเงินจริง (amount > 0)
        if (numAmount > 0) {
            payload.payments = [{
                currency:    selectedCurrency,
                amount:      numAmount,
                rate:        selectedRate,
                amountInLAK: paid,
                method:      method === "TRANSFER" ? "TRANSFER" : "CASH",
                reference:   method === "TRANSFER" ? transferReference.trim() : undefined,
            }];
        }
        createOrderMutation.mutate(payload);
    };

    const theme = saleModeConfig[saleMode];
    const hasPlanPermission = tenant?.subscriptionPlan === "ENTERPRISE" || tenant?.subscriptionPlan === "PRO";
    const currencies = ["LAK", ...exchangeRates.filter((r) => !r.isBase).map((r) => r.currency)];
    const isCustomerRequired = method === "DEBT" && !selectedCustomer;

    const selectMethod = (next: PaymentMethod) => {
        if (next === "DEBT" && !hasPlanPermission) {
            toast.error("ກະລຸນາອັບເກຣດ PRO/ENTERPRISE ເພື່ອໃຊ້ຕິດໜີ້");
            return;
        }
        setMethod(next);
        setAmountStr("0");
        setIsExactAmount(next === "TRANSFER");
        setCustomerOpen(false);
        amountRef.current?.focus();
    };

    const selectCustomer = (customer: Customer) => {
        setSelected(customer);
        setCustomerOpen(false);
        amountRef.current?.focus();
    };

    return (
        <>
            <PrintBill data={orderToPrint} clearData={() => setOrderToPrint(null)} />
            <BarcodeLoadingOverlay
                open={createOrderMutation.isPending}
                title={method === "DEBT" ? "ກຳລັງບັນທຶກໜີ້" : "ກຳລັງບັນທຶກບິນ"}
                description="ກະລຸນາລໍຖ້າ..."
            />

            <Dialog open={open} onOpenChange={(v) => { if (!v && !createOrderMutation.isPending) onClose(); }}>
                <DialogContent
                    aria-describedby={undefined}
                    className="flex max-h-[92vh] w-[min(820px,calc(100vw-16px))] max-w-none flex-col gap-0 overflow-hidden rounded-lg border-0 bg-white p-0 font-lao shadow-xl [&>button.absolute]:hidden"
                >
                    <div className="flex h-14 shrink-0 items-stretch justify-between border-b border-slate-200 pl-5 pr-3">
                        <DialogTitle className="sr-only">ຊຳລະເງິນ</DialogTitle>
                        <div className="flex items-stretch gap-7">
                            {PAYMENT_METHODS.map(({ value, label }) => (
                                <button
                                    key={value}
                                    type="button"
                                    onClick={() => selectMethod(value)}
                                    className={cn(
                                        "flex items-center gap-1 border-b-2 text-base",
                                        method === value
                                            ? cn("font-semibold text-slate-900", theme.activeBorder)
                                            : "border-transparent text-slate-500 hover:text-slate-900"
                                    )}
                                >
                                    {label}
                                    {value === "DEBT" && !hasPlanPermission && <Crown className="h-3 w-3 text-yellow-500" />}
                                </button>
                            ))}
                        </div>
                        <DialogClose title="ປິດ" className="p-2 text-slate-400 hover:text-slate-900">
                            <X className="h-5 w-5" />
                        </DialogClose>
                    </div>

                    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:min-h-[400px] md:flex-row md:overflow-hidden">
                        <div className="flex min-h-0 flex-1 shrink-0 flex-col md:overflow-y-auto">
                            <div className="p-5">
                                <div className="flex items-center justify-between">
                                    <label htmlFor="payment-amount" className="text-sm text-slate-600">
                                        {method === "DEBT" ? "ຈ່າຍລ່ວງໜ້າ (ບໍ່ບັງຄັບ)" : "ຈຳນວນເງິນຮັບ"}
                                    </label>
                                    {currencies.length > 1 && (
                                        <div className="flex gap-4">
                                            {currencies.map((currency) => (
                                                <button
                                                    key={currency}
                                                    type="button"
                                                    onClick={() => { setSelectedCurrency(currency); setAmountStr("0"); amountRef.current?.focus(); }}
                                                    className={cn(
                                                        "py-1 text-sm",
                                                        selectedCurrency === currency
                                                            ? "font-semibold text-slate-900 underline decoration-2 underline-offset-4"
                                                            : "text-slate-500 hover:text-slate-900"
                                                    )}
                                                >
                                                    {currency}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="mt-2 flex h-14 items-center rounded-md border border-slate-300 focus-within:border-slate-900">
                                    <input
                                        id="payment-amount"
                                        ref={amountRef}
                                        value={isExactAmount ? exactAmount.toLocaleString() : amountStr}
                                        onChange={(e) => {
                                            const v = e.target.value.replace(/,/g, "");
                                            if (Number.isNaN(Number(v))) return;
                                            setIsExactAmount(false);
                                            setAmountStr(Number(v).toLocaleString());
                                        }}
                                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleConfirm(); } }}
                                        onFocus={(e) => e.target.select()}
                                        inputMode="numeric"
                                        autoComplete="off"
                                        autoFocus
                                        className="h-full min-w-0 flex-1 bg-transparent px-4 text-2xl font-bold tabular-nums text-slate-900 outline-none"
                                    />
                                    <span className="px-3 text-sm text-slate-500">{selectedCurrency}</span>
                                    {method !== "DEBT" && (
                                        <button
                                            type="button"
                                            onClick={() => { setIsExactAmount(true); amountRef.current?.focus(); }}
                                            className={cn("h-full border-l border-slate-200 px-5 text-sm font-semibold hover:bg-slate-50", theme.accentText)}
                                        >
                                            ພໍດີ
                                        </button>
                                    )}
                                </div>

                                {selectedCurrency !== "LAK" && (
                                    <p className="mt-2 text-sm tabular-nums text-slate-500">
                                        = {paid.toLocaleString()} LAK (1 {selectedCurrency} = {selectedRate.toLocaleString()})
                                    </p>
                                )}

                                {method === "TRANSFER" && (
                                    <label className="mt-4 block text-sm text-slate-600">
                                        ເລກອ້າງອິງການໂອນ (ບໍ່ບັງຄັບ)
                                        <Input
                                            value={transferReference}
                                            onChange={(event) => setTransferReference(event.target.value)}
                                            autoComplete="off"
                                            className="mt-1 h-10 text-slate-900 shadow-none"
                                        />
                                    </label>
                                )}
                            </div>

                            <div className="flex h-12 shrink-0 items-center border-y border-slate-200 pl-5 pr-3">
                                <button
                                    type="button"
                                    onClick={() => setCustomerOpen((isOpen) => !isOpen)}
                                    disabled={isCustomerRequired}
                                    aria-expanded={customerOpen || isCustomerRequired}
                                    className="flex h-full min-w-0 flex-1 items-center gap-2 text-left text-sm"
                                >
                                    <User className="h-4 w-4 shrink-0 text-slate-400" />
                                    {selectedCustomer ? (
                                        <>
                                            <span className="truncate font-semibold text-slate-900">{selectedCustomer.name}</span>
                                            <span className="shrink-0 tabular-nums text-slate-500">{selectedCustomer.phone}</span>
                                        </>
                                    ) : (
                                        <span className={isCustomerRequired ? "font-semibold text-red-600" : "text-slate-500"}>
                                            {isCustomerRequired ? "ເລືອກລູກຄ້າທີ່ຕິດໜີ້" : "ເລືອກລູກຄ້າ (ບໍ່ບັງຄັບ)"}
                                        </span>
                                    )}
                                    {!isCustomerRequired && (
                                        <ChevronDown className={cn("ml-auto h-4 w-4 shrink-0 text-slate-400", customerOpen && "rotate-180")} />
                                    )}
                                </button>
                                {selectedCustomer && (
                                    <button type="button" onClick={() => setSelected(null)} title="ເອົາລູກຄ້າອອກ" className="p-2 text-slate-400 hover:text-red-600">
                                        <X className="h-4 w-4" />
                                    </button>
                                )}
                            </div>

                            {(customerOpen || isCustomerRequired) && (
                                <div className="border-b border-slate-200 md:border-b-0">
                                    <CustomerPicker selectedId={selectedCustomer?._id} onSelect={selectCustomer} listClassName="h-56" />
                                </div>
                            )}
                        </div>

                        {/* ມືຖື: ປຸ່ມຢືນຢັນຕິດຢູ່ດ້ານລຸ່ມສະເໝີ */}
                        <div className="contents md:flex md:w-72 md:shrink-0 md:flex-col md:border-l md:border-slate-200">
                            {/* Summary */}
                            <dl className="shrink-0 space-y-3 p-5 md:flex-1 text-sm tabular-nums text-slate-600">
                                <div className="flex justify-between">
                                    <dt>ຍອດບິນ</dt>
                                    <dd>{totalAmount.toLocaleString()}</dd>
                                </div>
                                <div className="flex items-center justify-between">
                                    <dt>ສ່ວນຫຼຸດ</dt>
                                    <dd>
                                        <input
                                            value={discount}
                                            onChange={(e) => {
                                                const v = e.target.value.replace(/,/g, "");
                                                if (!isNaN(Number(v))) setDiscount(Number(v).toLocaleString());
                                            }}
                                            onFocus={(e) => e.target.select()}
                                            aria-label="ສ່ວນຫຼຸດ"
                                            inputMode="numeric"
                                            className="h-9 w-32 rounded-md border border-slate-300 px-3 text-right text-slate-900 outline-none focus:border-slate-900"
                                        />
                                    </dd>
                                </div>
                                <div className="flex items-baseline justify-between border-t border-slate-200 pt-3 font-semibold text-slate-900">
                                    <dt>ຍອດສຸທິ</dt>
                                    <dd className="text-2xl font-bold">{finalTotal.toLocaleString()}</dd>
                                </div>
                                <div className="flex justify-between">
                                    <dt>ຮັບ</dt>
                                    <dd>{paid.toLocaleString()}</dd>
                                </div>
                                {method === "DEBT" ? (
                                    <div className="flex items-baseline justify-between font-semibold text-red-600">
                                        <dt>ຕິດໜີ້</dt>
                                        <dd className="text-xl font-bold">{debtAmount.toLocaleString()}</dd>
                                    </div>
                                ) : (
                                    <div className={cn("flex items-baseline justify-between font-semibold", balanceRemaining > 0 ? "text-red-600" : "text-emerald-700")}>
                                        <dt>{balanceRemaining > 0 ? "ຍັງຂາດ" : "ເງິນທອນ"}</dt>
                                        <dd className="text-xl font-bold">{(balanceRemaining > 0 ? balanceRemaining : change).toLocaleString()}</dd>
                                    </div>
                                )}
                            </dl>

                            <div className="sticky bottom-0 shrink-0 border-t border-slate-200 bg-white p-4 md:static md:border-t-0">
                                <Button
                                    className={cn("h-14 w-full text-base font-semibold text-white", theme.buttonSolid)}
                                    onClick={handleConfirm}
                                    disabled={createOrderMutation.isPending || !canConfirm}
                                >
                                    {method === "DEBT" ? "ບັນທຶກໜີ້" : "ຢືນຢັນຊຳລະ"}
                                </Button>
                            </div>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
