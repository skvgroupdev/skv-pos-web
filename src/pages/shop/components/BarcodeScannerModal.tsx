import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Camera, CameraOff, Search } from "lucide-react";
import { CameraBarcodeScanner } from "@/components/CameraBarcodeScanner";
import { primeScanBeep } from "@/utils/scanBeep";

interface BarcodeScannerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onBarcodeScanned: (barcode: string, keepOpen?: boolean) => void;
    isLoading?: boolean;
}

/** ຈື່ວ່າຜູ້ໃຊ້ເປີດກ້ອງໄວ້ ເພື່ອບໍ່ຕ້ອງກົດໃໝ່ທຸກຄັ້ງທີ່ສະແກນຕໍ່ເນື່ອງ */
const CAMERA_PREF_KEY = "scanner-camera-on";

/** ຈໍນ້ອຍ = ບໍ່ focus ຊ່ອງພິມເອງ ບໍ່ດັ່ງນັ້ນຄີບອດຈະຂຶ້ນມາປິດກ້ອງ */
const isSmallScreen = () => {
    return typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
};

export function BarcodeScannerModal({ isOpen, onClose, onBarcodeScanned, isLoading }: BarcodeScannerModalProps) {
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="font-lao sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>ສະແກນ ບາໂຄດ</DialogTitle>
                </DialogHeader>
                {/* mount ໃໝ່ທຸກຄັ້ງທີ່ເປີດ — ຄ່າໃນຟອມ ແລະ ກ້ອງຈຶ່ງເລີ່ມສະອາດເອງ */}
                {isOpen && (
                    <BarcodeScannerForm onBarcodeScanned={onBarcodeScanned} isLoading={isLoading} />
                )}
            </DialogContent>
        </Dialog>
    );
}

function BarcodeScannerForm({
    onBarcodeScanned,
    isLoading,
}: Pick<BarcodeScannerModalProps, "onBarcodeScanned" | "isLoading">) {
    const [barcode, setBarcode] = useState("");
    const [keepOpen, setKeepOpen] = useState(true);
    const [isCameraOn, setIsCameraOn] = useState(() => {
        return sessionStorage.getItem(CAMERA_PREF_KEY) === "1";
    });

    const toggleCamera = (next: boolean) => {
        if (next) primeScanBeep();
        setIsCameraOn(next);
        sessionStorage.setItem(CAMERA_PREF_KEY, next ? "1" : "0");
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (barcode.trim()) {
            onBarcodeScanned(barcode.trim(), keepOpen);
        }
    };

    const handleCameraDetected = useCallback(
        (scanned: string) => {
            onBarcodeScanned(scanned, keepOpen);
        },
        [onBarcodeScanned, keepOpen]
    );

    // Layout-independent key mapping (Same as POS Grid)
    const handleBarcodeKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        // Allow control keys (backspace, enter, tab, etc.)
        if (e.key === 'Enter') return; // Let form submit handle it
        if (e.key === 'Backspace') return;
        if (e.key === 'Tab') return;
        if (e.ctrlKey || e.altKey || e.metaKey) return;

        // Map physical keys to characters (Layout Independent)
        let char = '';
        const code = e.code;

        if (code.startsWith('Digit')) {
            char = code.replace('Digit', '');
        } else if (code.startsWith('Key')) {
            const letter = code.replace('Key', '');
            // ຮັກສາໂຕພິມນ້ອຍ/ໃຫຍ່ຕາມທີ່ພິມ — ແປ້ນພິມລາວບໍ່ໃຫ້ໂຕອັງກິດ ຈຶ່ງເບິ່ງຈາກ Shift ແທນ
            if (/^[a-z]$/i.test(e.key)) char = e.key;
            else char = e.shiftKey ? letter : letter.toLowerCase();
        } else if (code === 'Minus') char = '-';
        else if (code === 'Equal') char = '=';

        // Numpad support
        else if (code.startsWith('Numpad') && code.length === 7) {
            char = code.replace('Numpad', '');
        }

        if (char) {
            e.preventDefault();
            setBarcode(prev => prev + char);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            {/* ກ້ອງ — ສະເພາະໜ້າຈໍມືຖື */}
            <div className="space-y-2 md:hidden">
                {isCameraOn ? (
                    <>
                        <CameraBarcodeScanner onDetected={handleCameraDetected} />
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full gap-2"
                            onClick={() => toggleCamera(false)}
                        >
                            <CameraOff className="h-4 w-4" /> ປິດກ້ອງ
                        </Button>
                    </>
                ) : (
                    <Button
                        type="button"
                        className="h-12 w-full gap-2 bg-indigo-600 text-white hover:bg-indigo-700"
                        onClick={() => toggleCamera(true)}
                        disabled={isLoading}
                    >
                        <Camera className="h-5 w-5" /> ສະແກນດ້ວຍກ້ອງ
                    </Button>
                )}
                <p className="text-center text-xs text-slate-500">ຫຼື ພິມບາໂຄດເອງ</p>
            </div>

            <div className="flex items-center space-x-2">
                <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                        id="barcode-scanner-input"
                        placeholder="Scan barcode here..."
                        value={barcode}
                        onChange={(e) => setBarcode(e.target.value)}
                        onKeyDown={handleBarcodeKeyDown}
                        className="pl-9"
                        autoComplete="off"
                        autoFocus={!isSmallScreen()}
                        disabled={isLoading}
                    />
                </div>
                <Button type="submit" disabled={!barcode.trim() || isLoading}>
                    {isLoading ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div> : "ໄປ"}
                </Button>
            </div>
            <div className="flex items-center space-x-2 justify-center">
                <Checkbox id="keep-open" checked={keepOpen} onCheckedChange={(c) => setKeepOpen(!!c)} />
                <Label htmlFor="keep-open" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    ຄົ້ນຕໍ່ເນື່ອງ
                </Label>
            </div>
            <p className="text-sm text-slate-500 text-center">
                ຄົ້ນຫາເພື່ອກວດສອບ
            </p>
        </form>
    );
}
