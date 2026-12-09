import { useEffect, useRef, useState } from "react";
import { CameraOff, Loader2, SwitchCamera } from "lucide-react";
import { playScanBeep } from "@/utils/scanBeep";

/** ຈື່ກ້ອງທີ່ຜູ້ໃຊ້ເລືອກ — ມືຖືຫຼາຍເລນມັກເປີດເລນກວ້າງທີ່ໂຟກັສໃກ້ບໍ່ໄດ້ */
const CAMERA_DEVICE_KEY = "scanner-camera-device";

interface CameraBarcodeScannerProps {
    /** ຖືກເອີ້ນເທື່ອດຽວຕໍ່ການສະແກນໜຶ່ງຄັ້ງ */
    onDetected: (barcode: string) => void;
}

type ScannerState = "starting" | "scanning" | "error";

const ERROR_MESSAGES: Record<string, string> = {
    NotAllowedError: "ບໍ່ໄດ້ອະນຸຍາດໃຫ້ໃຊ້ກ້ອງ — ກະລຸນາອະນຸຍາດໃນການຕັ້ງຄ່າ browser",
    NotFoundError: "ບໍ່ພົບກ້ອງໃນເຄື່ອງນີ້",
    NotReadableError: "ກ້ອງຖືກແອັບອື່ນໃຊ້ຢູ່",
    OverconstrainedError: "ເປີດກ້ອງທີ່ເລືອກບໍ່ໄດ້ — ລອງເລືອກກ້ອງອື່ນ",
};

export function CameraBarcodeScanner({ onDetected }: CameraBarcodeScannerProps) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const hasDetectedRef = useRef(false);
    const [state, setState] = useState<ScannerState>("starting");
    const [errorMessage, setErrorMessage] = useState("");
    const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
    const [deviceId, setDeviceId] = useState(() => {
        return localStorage.getItem(CAMERA_DEVICE_KEY) || "";
    });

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
                const video: MediaTrackConstraints = deviceId
                    ? { deviceId: { exact: deviceId } }
                    : { facingMode: { ideal: "environment" } };

                controls = await reader.decodeFromConstraints({ video }, videoRef.current, (result) => {
                    if (!result || hasDetectedRef.current) return;
                    hasDetectedRef.current = true;
                    playScanBeep();
                    navigator.vibrate?.(60);
                    onDetectedRef.current(result.getText());
                });

                if (isCancelled) {
                    controls.stop();
                    return;
                }
                setState("scanning");

                // ຊື່ກ້ອງຈະອ່ານໄດ້ຫຼັງຜູ້ໃຊ້ອະນຸຍາດແລ້ວເທົ່ານັ້ນ
                const allDevices = await navigator.mediaDevices.enumerateDevices();
                if (isCancelled) return;
                setDevices(allDevices.filter((device) => device.kind === "videoinput"));
            } catch (error) {
                if (isCancelled) return;
                const name = (error as Error)?.name || "";
                console.error("Camera scanner failed", error);

                // ກ້ອງທີ່ຈື່ໄວ້ໃຊ້ບໍ່ໄດ້ແລ້ວ (ປ່ຽນເຄື່ອງ/ກ້ອງຫາຍ) — ລືມມັນແລ້ວກັບໄປໃຊ້ກ້ອງຫຼັງ
                if (deviceId) {
                    localStorage.removeItem(CAMERA_DEVICE_KEY);
                    setDeviceId("");
                    return;
                }

                setState("error");
                setErrorMessage(ERROR_MESSAGES[name] || "ເປີດກ້ອງບໍ່ສຳເລັດ ກະລຸນາລອງໃໝ່");
            }
        };

        start();

        return () => {
            isCancelled = true;
            controls?.stop();
        };
    }, [deviceId]);

    const handleDeviceChange = (nextDeviceId: string) => {
        localStorage.setItem(CAMERA_DEVICE_KEY, nextDeviceId);
        hasDetectedRef.current = false;
        setState("starting");
        setDeviceId(nextDeviceId);
    };

    const cameraPicker = devices.length > 1 && (
        <div className="space-y-1">
            <label htmlFor="camera-device" className="flex items-center gap-1 text-xs text-slate-500">
                <SwitchCamera className="h-3 w-3" /> ຖ້າສະແກນບໍ່ຕິດ ລອງປ່ຽນກ້ອງ
            </label>
            <select
                id="camera-device"
                value={deviceId}
                onChange={(e) => handleDeviceChange(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-700"
            >
                <option value="">ກ້ອງຫຼັງ (ຄ່າເລີ່ມຕົ້ນ)</option>
                {devices.map((device, index) => (
                    <option key={device.deviceId} value={device.deviceId}>
                        {device.label || `ກ້ອງ ${index + 1}`}
                    </option>
                ))}
            </select>
        </div>
    );

    if (state === "error") {
        return (
            <div className="space-y-2">
                <div className="flex flex-col items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-center">
                    <CameraOff className="h-6 w-6 text-red-500" />
                    <p className="text-sm text-red-700">{errorMessage}</p>
                </div>
                {cameraPicker}
            </div>
        );
    }

    return (
        <div className="space-y-2">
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
            {cameraPicker}
        </div>
    );
}
