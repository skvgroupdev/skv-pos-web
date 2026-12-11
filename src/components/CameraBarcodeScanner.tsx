import { useEffect, useRef, useState } from "react";
import { CameraOff, Flashlight, FlashlightOff, Loader2, SwitchCamera } from "lucide-react";
import type { DecodeHintType } from "@zxing/library";
import type { IScannerControls } from "@zxing/browser";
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
    // ກ້ອງຖ່າຍເຟຣມດຽວຜິດໄດ້ (ມົວ/ມຸມບໍ່ຕົງ) — ຕ້ອງອ່ານໄດ້ຄ່າດຽວກັນ 2 ເຟຣມຕິດກັນກ່ອນຈຶ່ງເຊື່ອ
    const lastReadRef = useRef({ text: "", count: 0 });
    const REQUIRED_CONSECUTIVE_READS = 2;
    const [state, setState] = useState<ScannerState>("starting");
    const [errorMessage, setErrorMessage] = useState("");
    const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
    const [deviceId, setDeviceId] = useState(() => {
        return localStorage.getItem(CAMERA_DEVICE_KEY) || "";
    });
    const [torchSupported, setTorchSupported] = useState(false);
    const [torchOn, setTorchOn] = useState(false);
    const controlsRef = useRef<IScannerControls | null>(null);

    // ເກັບ callback ໄວ້ໃນ ref ເພື່ອບໍ່ໃຫ້ກ້ອງເປີດ-ປິດໃໝ່ເວລາ parent re-render
    const onDetectedRef = useRef(onDetected);
    useEffect(() => {
        onDetectedRef.current = onDetected;
    }, [onDetected]);

    useEffect(() => {
        let isCancelled = false;
        let controls: IScannerControls | undefined;

        const start = async () => {
            if (!navigator.mediaDevices?.getUserMedia) {
                setState("error");
                setErrorMessage("ເປີດກ້ອງບໍ່ໄດ້ — ຕ້ອງເຂົ້າຜ່ານ https");
                return;
            }

            try {
                const [{ BrowserMultiFormatReader }, { DecodeHintType }] = await Promise.all([
                    import("@zxing/browser"),
                    import("@zxing/library"),
                ]);
                if (isCancelled || !videoRef.current) return;

                // TRY_HARDER = ໃຊ້ເວລາຫຼາຍຂຶ້ນຕໍ່ເຟຣມ ແລກກັບອ່ານໄດ້ດີຂຶ້ນເວລາບາໂຄດມົວ/ແສງສະທ້ອນ/ຝຸ່ນ
                const hints = new Map<DecodeHintType, unknown>([[DecodeHintType.TRY_HARDER, true]]);
                const reader = new BrowserMultiFormatReader(hints);
                const video: MediaTrackConstraints = {
                    ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: "environment" } }),
                    // ໂຟກັສ/ແສງອັດຕະໂນມັດຕໍ່ເນື່ອງ — browser ທີ່ຮອງຮັບຈະຊ່ວຍດຶງໂຟກັສ ແລະ ປັບແສງສູ້ແສງສະທ້ອນເອງ
                    advanced: [{ focusMode: "continuous", exposureMode: "continuous" } as MediaTrackConstraintSet],
                };

                lastReadRef.current = { text: "", count: 0 };
                controls = await reader.decodeFromConstraints({ video }, videoRef.current, (result) => {
                    if (!result || hasDetectedRef.current) return;

                    const text = result.getText();
                    lastReadRef.current =
                        lastReadRef.current.text === text
                            ? { text, count: lastReadRef.current.count + 1 }
                            : { text, count: 1 };

                    if (lastReadRef.current.count < REQUIRED_CONSECUTIVE_READS) return;

                    hasDetectedRef.current = true;
                    playScanBeep();
                    navigator.vibrate?.(60);
                    onDetectedRef.current(text);
                });

                if (isCancelled) {
                    controls.stop();
                    return;
                }
                controlsRef.current = controls;
                setState("scanning");

                const capabilities = controls.streamVideoCapabilitiesGet?.((track) => [track]);
                setTorchSupported(Boolean((capabilities as { torch?: boolean } | undefined)?.torch));
                setTorchOn(false);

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
            controlsRef.current = null;
        };
    }, [deviceId]);

    const handleDeviceChange = (nextDeviceId: string) => {
        localStorage.setItem(CAMERA_DEVICE_KEY, nextDeviceId);
        hasDetectedRef.current = false;
        setState("starting");
        setDeviceId(nextDeviceId);
    };

    const toggleTorch = async () => {
        const next = !torchOn;
        try {
            await controlsRef.current?.switchTorch?.(next);
            setTorchOn(next);
        } catch (error) {
            console.error("Toggle torch failed", error);
        }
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
                {torchSupported && state === "scanning" && (
                    <button
                        type="button"
                        onClick={toggleTorch}
                        className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-black/60 px-3 py-1.5 text-xs text-white"
                    >
                        {torchOn ? <FlashlightOff className="h-3.5 w-3.5" /> : <Flashlight className="h-3.5 w-3.5" />}
                        {torchOn ? "ປິດໄຟ" : "ເປີດໄຟ"}
                    </button>
                )}
            </div>
            {cameraPicker}
            <p className="text-center text-xs text-slate-500">
                ບາໂຄດມົວ/ຢູ່ເທິງໂລຫະມັນ/ມີຝຸ່ນ — ລອງບ່ຽງມູມໃຫ້ແສງບໍ່ສະທ້ອນເຂົ້າກ້ອງ ແລະ ເຊັດຝຸ່ນອອກກ່ອນ
            </p>
        </div>
    );
}
