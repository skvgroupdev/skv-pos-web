import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { NumericInput } from "@/components/NumericInput";
import type { Product } from "@/api/products";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type StockMode = "adjust" | "count";

interface StockUpdateModalProps {
    isOpen: boolean;
    onClose: () => void;
    product: Product | null;
    /** ປັບແບບບວກ/ລົບ — ຕ້ອງມີປະເພດ ແລະ ໝາຍເຫຕຸ */
    onConfirm: (productId: string, adjustment: number, type: string, note: string) => void;
    /** ນັບສາງ — ຕັ້ງຈຳນວນຈິງ, ໝາຍເຫຕຸບໍ່ບັງຄັບ */
    onCount?: (productId: string, countedStock: number, note: string) => void;
    onCancel?: () => void;
    onEdit?: (product: Product) => void;
    defaultMode?: StockMode;
}

const MODES: { value: StockMode; label: string }[] = [
    { value: "count", label: "ນັບສາງ" },
    { value: "adjust", label: "ຊື້ເຂົ້າ / ເສຍຫາຍ" },
];

export function StockUpdateModal({ isOpen, onClose, product, ...formProps }: StockUpdateModalProps) {
    if (!product) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="font-lao sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>ຈັດການສະຕັອກ</DialogTitle>
                </DialogHeader>
                {/* mount ໃໝ່ທຸກຄັ້ງທີ່ເປີດ ຄ່າໃນຟອມຈຶ່ງເລີ່ມສະອາດເອງ */}
                {isOpen && <StockUpdateForm key={product._id} product={product} onClose={onClose} {...formProps} />}
            </DialogContent>
        </Dialog>
    );
}

type StockUpdateFormProps = Omit<StockUpdateModalProps, "isOpen" | "product"> & { product: Product };

function StockUpdateForm({
    onClose,
    product,
    onConfirm,
    onCount,
    onCancel,
    onEdit,
    defaultMode = "count",
}: StockUpdateFormProps) {
    const [mode, setMode] = useState<StockMode>(onCount ? defaultMode : "adjust");
    const [amount, setAmount] = useState(0);
    const [countedStock, setCountedStock] = useState(product.stock);
    const [type, setType] = useState("IN_PURCHASE");
    const [note, setNote] = useState("");

    const isReduction = type === "OUT_DAMAGE";
    const isCountMode = mode === "count";
    const diff = countedStock - product.stock;
    const nextStock = isCountMode ? countedStock : product.stock + (isReduction ? -amount : amount);
    const canSubmit = isCountMode ? countedStock >= 0 && diff !== 0 : amount > 0 && !!note.trim() && nextStock >= 0;

    const handleConfirm = () => {
        if (!canSubmit) return;

        if (isCountMode) {
            onCount?.(product._id, countedStock, note.trim());
            return;
        }

        onConfirm(product._id, isReduction ? -amount : amount, type, note.trim());
    };

    return (
        <>
            <div className="space-y-4 py-2">
                <div className="rounded-lg bg-slate-50 p-4">
                    <h4 className="font-semibold text-slate-800">{product.name}</h4>
                    <p className="text-sm text-slate-500">ບາໂຄດ: {product.barcode || "—"}</p>
                    <div className="mt-2 space-y-1 border-t border-slate-200 pt-2">
                        <div className="flex justify-between">
                            <span className="text-slate-600">ຈຳນວນໃນລະບົບ:</span>
                            <span className="font-bold text-slate-800">
                                {product.stock.toLocaleString()} {product.unit}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-600">ລາຄາຂາຍ:</span>
                            {product.sellPrice ? (
                                <span className="font-bold text-slate-800">{product.sellPrice.toLocaleString()} ₭</span>
                            ) : (
                                <span className="font-bold text-red-600">ບໍ່ມີລາຄາຂາຍ</span>
                            )}
                        </div>
                    </div>
                </div>

                {onCount && (
                    <div className="grid grid-cols-2 gap-2">
                        {MODES.map((option) => (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() => setMode(option.value)}
                                className={`rounded-lg border p-2 text-center transition ${
                                    mode === option.value
                                        ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                }`}
                            >
                                <span className="block text-sm font-semibold">{option.label}</span>
                            </button>
                        ))}
                    </div>
                )}

                {isCountMode ? (
                    <div className="space-y-2">
                        <label htmlFor="countedStock" className="text-sm font-medium text-slate-700">
                            ຈຳນວນຈິງທີ່ນັບໄດ້
                        </label>
                        <NumericInput
                            id="countedStock"
                            value={countedStock}
                            onValueChange={setCountedStock}
                            className="h-12 text-center text-xl font-bold text-indigo-700"
                        />
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-slate-700">ປະເພດ</label>
                            <Select value={type} onValueChange={setType}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="IN_PURCHASE">ຊື້ເຂົ້າ</SelectItem>
                                    <SelectItem value="OUT_DAMAGE">ເສຍຫາຍ</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-slate-700">ຈຳນວນ</label>
                            <NumericInput
                                value={amount}
                                onValueChange={setAmount}
                                className={`text-center text-lg font-bold ${isReduction ? "text-red-600" : "text-green-600"}`}
                            />
                        </div>
                    </div>
                )}

                <div className="space-y-2">
                    <label htmlFor="stockNote" className="text-sm font-medium text-slate-700">
                        ໝາຍເຫດ {isCountMode ? <span className="text-slate-400">(ບໍ່ຈຳເປັນ)</span> : "*"}
                    </label>
                    <Input
                        id="stockNote"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder={isCountMode ? "ຂ້າມໄດ້..." : "ເຫດຜົນ..."}
                    />
                </div>

                <div className="flex items-center justify-between rounded border border-indigo-100 bg-indigo-50 p-2 text-sm text-indigo-700">
                    <span>
                        ຈຳນວນໃໝ່:
                        {isCountMode && diff !== 0 && (
                            <span className={`ml-2 font-semibold ${diff > 0 ? "text-emerald-700" : "text-red-600"}`}>
                                ({diff > 0 ? "+" : ""}
                                {diff.toLocaleString()})
                            </span>
                        )}
                    </span>
                    <span className="text-lg font-bold">
                        {nextStock.toLocaleString()} {product.unit}
                    </span>
                </div>

                {isCountMode && diff === 0 && <p className="text-xs text-slate-500">ຈຳນວນຕົງກັນຢູ່ແລ້ວ — ບໍ່ມີຫຍັງຕ້ອງປັບ</p>}
                {!isCountMode && nextStock < 0 && <p className="text-xs text-red-600">ຈຳນວນຕິດລົບບໍ່ໄດ້</p>}
            </div>

            <DialogFooter className="w-full flex justify-between sm:justify-between">
                <div className="flex gap-2">
                    {onEdit && (
                        <Button
                            variant="outline"
                            onClick={() => onEdit(product)}
                            className="border-indigo-200 text-indigo-600 hover:bg-indigo-50"
                        >
                            ແກ້ໄຂຂໍ້ມູນ
                        </Button>
                    )}
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={onCancel || onClose}>
                        ຍົກເລີກ
                    </Button>
                    <Button onClick={handleConfirm} disabled={!canSubmit} className="bg-indigo-600 hover:bg-indigo-700">
                        ຍືນຢັນ
                    </Button>
                </div>
            </DialogFooter>
        </>
    );
}
