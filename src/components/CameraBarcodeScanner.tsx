import { useEffect, useRef, useState } from "react";
import { CameraOff, Loader2 } from "lucide-react";
import { playScanBeep } from "@/utils/scanBeep";

interface CameraBarcodeScannerProps {
    /** ຖືກເອີ້ນເທື່ອດຽວຕໍ່ການສະແກນໜຶ່ງຄັ້ງ */
    onDetected: (barcode: string) => void;
}

type ScannerState = "starting" | "scanning" | "error";

const ERROR_MESSAGES: Record<string, string> = {
    NotAllowedError: "ບໍ່ໄດ້ອະນຸຍາດໃຫ້ໃຊ້ກ້ອງ — ກະລຸນາອະນຸຍາດໃນການຕັ້ງຄ່າ browser",
    NotFoundError: "ບໍ່ພົບກ້ອງໃນເຄື່ອງນີ້",
    NotReadableError: "ກ້ອງຖືກແອັບອື່ນໃຊ້ຢູ່",
};

export function CameraBarcodeScanner({ onDetected }: CameraBarcodeScannerProps) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const hasDetectedRef = useRef(false);
    const [state, setState] = useState<ScannerState>("starting");
    const [errorMessage, setErrorMessage] = useState("");

    // ເກັບ callback ໄວ້ໃນ ref ເພື່ອບໍ່ໃຫ້ກ້ອງເປີດ-ປິດໃໝ່ເວລາ parent re-render
    const onDetectedRef = useRef(onDetected);
    useEffect(() => {
        onDetectedRef.current = onDetected;
    }, [onDetected]);

    useEffect(() => {
        let isCancelled = false;
        let controls: { stop: () => void } | undefined;

        const start = async () => {
            if (!navigator.mediaDevices?.getUserMedia) {
                setState("error");
                setErrorMessage("ເປີດກ້ອງບໍ່ໄດ້ — ຕ້ອງເຂົ້າຜ່ານ https");
                return;
            }

            try {
                const { BrowserMultiFormatReader } = await import("@zxing/browser");
                if (isCancelled || !videoRef.current) return;

                const reader = new BrowserMultiFormatReader();
                controls = await reader.decodeFromConstraints(
                    { video: { facingMode: { ideal: "environment" } } },
                    videoRef.current,
                    (result) => {
                        if (!result || hasDetectedRef.current) return;
                        hasDetectedRef.current = true;
                        playScanBeep();
                        navigator.vibrate?.(60);
                        onDetectedRef.current(result.getText());
                    }
                );

                if (isCancelled) {
                    controls.stop();
                    return;
                }
                setState("scanning");
            } catch (error) {
                if (isCancelled) return;
                const name = (error as Error)?.name || "";
                console.error("Camera scanner failed", error);
                setState("error");
                setErrorMessage(ERROR_MESSAGES[name] || "ເປີດກ້ອງບໍ່ສຳເລັດ ກະລຸນາລອງໃໝ່");
            }
        };

        start();

        return () => {
            isCancelled = true;
            controls?.stop();
        };
    }, []);

    if (state === "error") {
        return (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-center">
                <CameraOff className="h-6 w-6 text-red-500" />
                <p className="text-sm text-red-700">{errorMessage}</p>
            </div>
        );
    }

    return (
        <div className="relative overflow-hidden rounded-lg bg-slate-900">
            {/* playsInline ຈຳເປັນ ບໍ່ດັ່ງນັ້ນ iOS Safari ຈະເປີດແບບເຕັມຈໍ */}
            <video ref={videoRef} className="h-56 w-full object-cover" muted playsInline />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-20 w-4/5 rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
            {state === "starting" && (
                <div className="absolute inset-0 flex items-center justify-center gap-2 bg-slate-900/70 text-sm text-white">
                    <Loader2 className="h-4 w-4 animate-spin" /> ກຳລັງເປີດກ້ອງ...
                </div>
            )}
        </div>
    );
}
