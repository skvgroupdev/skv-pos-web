/**
 * ສຽງ "ຕິ໊ດ" ແບບເຄື່ອງສະແກນບາໂຄດ — ສ້າງດ້ວຍ Web Audio ບໍ່ຕ້ອງໄຟລ์ສຽງ.
 *
 * iOS ອະນຸຍາດໃຫ້ສ້າງ/ປຸກ AudioContext ສະເພາະຕອນຜູ້ໃຊ້ແຕະໜ້າຈໍ
 * ຈຶ່ງຕ້ອງເອີ້ນ primeScanBeep() ຕອນກົດປຸ່ມເປີດກ້ອງກ່ອນ.
 */

type AudioContextConstructor = typeof AudioContext;

let audioContext: AudioContext | null = null;

const getAudioContextClass = (): AudioContextConstructor | undefined => {
    if (typeof window === "undefined") return undefined;
    const legacy = (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
    return window.AudioContext || legacy;
};

const ensureContext = () => {
    const AudioContextClass = getAudioContextClass();
    if (!AudioContextClass) return null;

    if (!audioContext) audioContext = new AudioContextClass();
    if (audioContext.state === "suspended") void audioContext.resume();
    return audioContext;
};

/** ເອີ້ນຕອນຜູ້ໃຊ້ແຕະ (ເປີດກ້ອງ) ເພື່ອໃຫ້ສຽງດັງໄດ້ໃນມືຖື */
export const primeScanBeep = () => {
    try {
        ensureContext();
    } catch {
        // ບໍ່ມີສຽງກໍບໍ່ເປັນຫຍັງ ບໍ່ຕ້ອງລົບກວນຜູ້ໃຊ້
    }
};

/** ຕິ໊ດສັ້ນໆ ສູງຄືກັບເຄື່ອງສະແກນ */
export const playScanBeep = () => {
    try {
        const context = ensureContext();
        if (!context) return;

        const startAt = context.currentTime;
        const duration = 0.08;

        const oscillator = context.createOscillator();
        oscillator.type = "square";
        oscillator.frequency.setValueAtTime(2700, startAt);

        // ຂຶ້ນ-ລົງໄວ ກັນສຽງແຕກຕອນເລີ່ມ/ຈົບ
        const gain = context.createGain();
        gain.gain.setValueAtTime(0, startAt);
        gain.gain.linearRampToValueAtTime(0.18, startAt + 0.005);
        gain.gain.setValueAtTime(0.18, startAt + duration - 0.015);
        gain.gain.linearRampToValueAtTime(0, startAt + duration);

        oscillator.connect(gain).connect(context.destination);
        oscillator.start(startAt);
        oscillator.stop(startAt + duration);
    } catch (error) {
        console.error("Scan beep failed", error);
    }
};
