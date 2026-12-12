import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Loader2, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { createCustomer, getCustomers, type Customer } from "@/api/pos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const EMPTY_CUSTOMER = { name: "", phone: "", address: "" };

const CUSTOMER_FIELDS: { key: keyof typeof EMPTY_CUSTOMER; label: string; required: boolean }[] = [
    { key: "name", label: "ຊື່ລູກຄ້າ", required: true },
    { key: "phone", label: "ເບີໂທ", required: true },
    { key: "address", label: "ທີ່ຢູ່ (ບໍ່ບັງຄັບ)", required: false },
];

const getCreateError = (error: unknown) => {
    const message = isAxiosError(error) ? error.response?.data?.error : "";
    return message === "Phone number already exists" ? "ເບີໂທນີ້ມີລູກຄ້າໃຊ້ແລ້ວ" : "ເພີ່ມລູກຄ້າບໍ່ສຳເລັດ";
};

interface CustomerPickerProps {
    selectedId?: string;
    onSelect: (customer: Customer) => void;
    listClassName?: string;
    /** ຝັງຢູ່ໜ້າຂາຍ: ສະແດງລາຍຊື່ສະເພາະຕອນພິມ ແລະ ບໍ່ແຍ່ງ focus ຈາກຊ່ອງຍິງບາໂຄດ */
    isInline?: boolean;
}

/** ຄົ້ນຫາ ຫຼື ເພີ່ມລູກຄ້າ — ໃຊ້ຮ່ວມກັນໃນໜ້າຕ່າງຊຳລະເງິນ ແລະ ໜ້າຕ່າງເລືອກລູກຄ້າ */
export function CustomerPicker({ selectedId, onSelect, listClassName, isInline = false }: CustomerPickerProps) {
    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [highlighted, setHighlighted] = useState(-1);
    const [isCreating, setIsCreating] = useState(false);
    const [newCustomer, setNewCustomer] = useState(EMPTY_CUSTOMER);
    const listRef = useRef<HTMLUListElement>(null);
    const queryClient = useQueryClient();

    useEffect(() => {
        const timeoutId = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
        return () => window.clearTimeout(timeoutId);
    }, [search]);

    const { data, isPending, isError } = useQuery<Customer[]>({
        queryKey: ["customers", debouncedSearch],
        queryFn: () => getCustomers(debouncedSearch),
        enabled: !isInline || !!debouncedSearch,
    });
    const isSearching = isPending || search.trim() !== debouncedSearch;
    const customers = isSearching ? [] : data || [];
    const isListVisible = !isInline || !!search.trim();

    const createMutation = useMutation({
        mutationFn: createCustomer,
        onSuccess: (customer: Customer) => {
            queryClient.invalidateQueries({ queryKey: ["customers"] });
            toast.success("ເພີ່ມລູກຄ້າສຳເລັດ");
            onSelect(customer);
        },
        onError: (error) => toast.error(getCreateError(error)),
    });

    useEffect(() => {
        listRef.current?.children[highlighted]?.scrollIntoView({ block: "nearest" });
    }, [highlighted]);

    const openCreateForm = () => {
        const text = search.trim();
        const isPhone = /^[\d\s+-]+$/.test(text);
        setNewCustomer({ ...EMPTY_CUSTOMER, [isPhone ? "phone" : "name"]: text });
        setIsCreating(true);
    };

    const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlighted((index) => Math.min(index + 1, customers.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlighted((index) => Math.max(index - 1, 0));
        } else if (e.key === "Escape" && isInline) {
            setSearch("");
            e.currentTarget.blur();
        } else if (e.key === "Enter") {
            e.preventDefault();
            if (customers[highlighted]) onSelect(customers[highlighted]);
        }
    };

    if (isCreating) {
        const canSave = !!newCustomer.name.trim() && !!newCustomer.phone.trim() && !createMutation.isPending;
        const firstEmptyField = newCustomer.name ? "phone" : "name";
        return (
            <form
                className="min-h-0 space-y-3 overflow-y-auto px-5 py-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (!canSave) return;
                    createMutation.mutate({
                        name: newCustomer.name.trim(),
                        phone: newCustomer.phone.trim(),
                        address: newCustomer.address.trim(),
                    });
                }}
            >
                {CUSTOMER_FIELDS.map(({ key, label, required }) => (
                    <label key={key} className="block text-sm text-slate-600">
                        {label}
                        {required && <span className="text-red-600"> *</span>}
                        <Input
                            value={newCustomer[key]}
                            onChange={(e) => setNewCustomer({ ...newCustomer, [key]: e.target.value })}
                            inputMode={key === "phone" ? "tel" : undefined}
                            autoFocus={key === firstEmptyField}
                            autoComplete="off"
                            className="mt-1 h-10 text-slate-900 shadow-none"
                        />
                    </label>
                ))}
                <div className="flex gap-2 pt-1">
                    <Button type="button" variant="outline" className="h-10 shadow-none" onClick={() => setIsCreating(false)}>
                        ກັບຄືນ
                    </Button>
                    <Button type="submit" className="h-10 flex-1 bg-slate-900 font-semibold hover:bg-slate-800" disabled={!canSave}>
                        {createMutation.isPending ? <Loader2 className="animate-spin" /> : "ບັນທຶກ ແລະ ເລືອກ"}
                    </Button>
                </div>
            </form>
        );
    }

    return (
        <div className="flex min-h-0 flex-col">
            <div className="flex h-12 shrink-0 items-center gap-3 border-b border-slate-200 px-5">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                    value={search}
                    onChange={(e) => {
                        setSearch(e.target.value);
                        setHighlighted(-1);
                    }}
                    onKeyDown={handleSearchKeyDown}
                    placeholder="ຊື່ ຫຼື ເບີໂທລູກຄ້າ"
                    aria-label="ຄົ້ນຫາລູກຄ້າ"
                    autoComplete="off"
                    autoFocus={!isInline && window.matchMedia("(min-width: 1025px)").matches}
                    className="h-full min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400"
                />
                <button
                    type="button"
                    onClick={openCreateForm}
                    className="flex h-full shrink-0 items-center gap-1 text-sm font-semibold text-slate-700 hover:text-slate-950"
                >
                    <Plus className="h-4 w-4" />
                    ລູກຄ້າໃໝ່
                </button>
            </div>

            <div className={cn("overflow-y-auto", listClassName, !isListVisible && "hidden")}>
                {customers.length === 0 ? (
                    <div className="px-5 py-4 text-sm text-slate-500">
                        {isError ? "ໂຫຼດລາຍຊື່ລູກຄ້າບໍ່ສຳເລັດ" : isSearching ? "ກຳລັງຄົ້ນຫາ..." : "ບໍ່ພົບລູກຄ້າ"}
                        {!isError && !isSearching && debouncedSearch && (
                            <button type="button" onClick={openCreateForm} className="mt-2 block text-left font-semibold text-slate-900 underline underline-offset-4">
                                ເພີ່ມ "{debouncedSearch}" ເປັນລູກຄ້າໃໝ່
                            </button>
                        )}
                    </div>
                ) : (
                    <ul ref={listRef} className="divide-y divide-slate-100">
                        {customers.map((customer, index) => (
                            <li key={customer._id}>
                                <button
                                    type="button"
                                    onClick={() => onSelect(customer)}
                                    className={cn(
                                        "flex w-full items-center justify-between gap-4 px-5 py-2.5 text-left hover:bg-slate-50",
                                        (index === highlighted || customer._id === selectedId) && "bg-slate-100"
                                    )}
                                >
                                    <span className="min-w-0">
                                        <span className="block truncate text-sm font-semibold text-slate-900">{customer.name}</span>
                                        <span className="block truncate text-xs tabular-nums text-slate-500">{customer.phone || "-"}</span>
                                    </span>
                                    {customer.totalDebt > 0 && (
                                        <span className="shrink-0 text-sm tabular-nums text-red-600">
                                            ໜີ້ {customer.totalDebt.toLocaleString()}
                                        </span>
                                    )}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
