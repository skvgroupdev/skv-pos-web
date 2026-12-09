import { FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    A4_PORTRAIT_WIDTH_BUDGET,
    getExportTotalWidth,
    PRODUCT_EXPORT_COLUMNS,
} from "../services/productExportService";
import type { ExportScope } from "../hooks/useProductExport";

interface ProductExportModalProps {
    columnKeys: string[];
    isExporting: boolean;
    isOpen: boolean;
    onExport: () => void;
    onOpenChange: (open: boolean) => void;
    onResetColumns: () => void;
    onScopeChange: (scope: ExportScope) => void;
    onToggleColumn: (key: string) => void;
    scope: ExportScope;
}

const SCOPE_OPTIONS: { value: ExportScope; label: string; hint: string }[] = [
    { value: "all", label: "ສິນຄ້າທັງໝົດ", hint: "ບໍ່ສົນຕົວກອງ" },
    { value: "filtered", label: "ຕາມຕົວກອງປັດຈຸບັນ", hint: "ໃຊ້ຄົ້ນຫາ + ຕົວກອງ" },
];

export function ProductExportModal({
    columnKeys,
    isExporting,
    isOpen,
    onExport,
    onOpenChange,
    onResetColumns,
    onScopeChange,
    onToggleColumn,
    scope,
}: ProductExportModalProps) {
    const totalWidth = getExportTotalWidth(columnKeys);
    const isTooWide = totalWidth > A4_PORTRAIT_WIDTH_BUDGET;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-xl font-lao">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <FileSpreadsheet className="h-5 w-5 text-green-600" />
                        Export ສິນຄ້າເປັນ Excel
                    </DialogTitle>
                    <DialogDescription>
                        ໄຟລ์ .xlsx ຕັ້ງຄ່າພິມ A4 ແນວຕັ້ງ ແລະ ຫຍໍ້ໃຫ້ພໍດີ 1 ໜ້າກວ້າງໄວ້ແລ້ວ
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div className="space-y-2">
                        <p className="text-sm font-semibold text-slate-700">ຂອບເຂດຂໍ້ມູນ</p>
                        <div className="grid grid-cols-2 gap-2">
                            {SCOPE_OPTIONS.map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    onClick={() => onScopeChange(option.value)}
                                    className={`rounded-lg border p-3 text-left transition ${
                                        scope === option.value
                                            ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                    }`}
                                >
                                    <span className="block text-sm font-semibold">{option.label}</span>
                                    <span className="block text-xs text-slate-500">{option.hint}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <p className="text-sm font-semibold text-slate-700">
                                ຄອລັມນ์ທີ່ຢາກພິມ ({columnKeys.length})
                            </p>
                            <Button variant="ghost" size="sm" onClick={onResetColumns} className="text-slate-500">
                                ຄ່າເລີ່ມຕົ້ນ
                            </Button>
                        </div>
                        <div className="grid max-h-64 grid-cols-2 gap-x-4 gap-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3">
                            {PRODUCT_EXPORT_COLUMNS.map((column) => (
                                <label
                                    key={column.key}
                                    className="flex cursor-pointer items-center gap-2 text-sm text-slate-700"
                                >
                                    <Checkbox
                                        checked={columnKeys.includes(column.key)}
                                        onCheckedChange={() => onToggleColumn(column.key)}
                                    />
                                    <span>{column.label}</span>
                                </label>
                            ))}
                        </div>
                        {isTooWide && (
                            <p className="text-xs text-amber-600">
                                ເລືອກຫຼາຍຄອລັມນ์ເກີນຄວາມກວ້າງ A4 — Excel ຈະຫຍໍ້ຕົວອັກສອນໃຫ້ພໍດີ 1 ໜ້າ
                            </p>
                        )}
                    </div>
                </div>

                <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isExporting}>
                        ຍົກເລີກ
                    </Button>
                    <Button
                        onClick={onExport}
                        disabled={isExporting || columnKeys.length === 0}
                        className="gap-2 bg-green-600 text-white hover:bg-green-700"
                    >
                        {isExporting ? (
                            <>
                                <Loader2 className="h-4 w-4 animate-spin" /> ກຳລັງສ້າງໄຟລ์...
                            </>
                        ) : (
                            <>
                                <FileSpreadsheet className="h-4 w-4" /> Export Excel
                            </>
                        )}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
