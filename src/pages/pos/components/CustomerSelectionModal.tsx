import { X } from "lucide-react";
import type { Customer } from "@/api/pos";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CustomerPicker } from "./CustomerPicker";

interface CustomerSelectionModalProps {
    open: boolean;
    onClose: () => void;
    onSelect: (customer: Customer) => void;
    selectedId?: string;
}

export function CustomerSelectionModal({ open, onClose, onSelect, selectedId }: CustomerSelectionModalProps) {
    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent
                aria-describedby={undefined}
                className="flex max-h-[90vh] w-[min(480px,calc(100vw-16px))] max-w-none flex-col gap-0 overflow-y-auto rounded-lg border-0 bg-white p-0 font-lao shadow-xl [&>button.absolute]:hidden"
            >
                <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 pl-5 pr-3">
                    <DialogTitle className="text-base font-semibold text-slate-900">ເລືອກລູກຄ້າ</DialogTitle>
                    <DialogClose title="ປິດ" className="p-2 text-slate-400 hover:text-slate-900">
                        <X className="h-5 w-5" />
                    </DialogClose>
                </div>
                <CustomerPicker selectedId={selectedId} onSelect={onSelect} listClassName="h-[min(400px,55vh)]" />
            </DialogContent>
        </Dialog>
    );
}
