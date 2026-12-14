import { ApiError } from '../../apis/apiError';

/** How long one keystroke makes the heartbeat jump. */
export const KEYSTROKE_BEAT_MS = 180;

export const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

/** ASSUMPTION: the night-shift look runs from 18:00 to 06:00 on the workstation's clock. */
export function isNight(date) {
    const hour = date.getHours();
    return hour >= 18 || hour < 6;
}

export function greeting(date) {
    const hour = date.getHours();
    if (hour >= 5 && hour < 11) return 'Chào buổi sáng';
    if (hour >= 11 && hour < 13) return 'Chào buổi trưa';
    if (hour >= 13 && hour < 18) return 'Chào buổi chiều';
    return 'Chào buổi tối';
}

/** Status badge at the top of the card (decorative; real messages are announced separately). */
export const STATUS = {
    idle: { label: 'Hệ thống sẵn sàng', dot: '#22C55E', blink: true },
    fast: { label: 'Đang xác thực…', dot: '#F59E0B', blink: true },
    flat: { label: 'Xác thực thất bại', dot: '#EF4444', blink: false },
    offline: { label: 'Mất kết nối', dot: '#94A3B8', blink: false },
};

export function errorMessage(error) {
    if (error instanceof ApiError && error.errorResponse?.code === 'ACCOUNT_LOCKED') {
        return 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.';
    }
    if (error instanceof ApiError && error.errorResponse?.code === 'ACCOUNT_TEMPORARILY_BLOCKED') {
        return 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.';
    }
    if (error instanceof ApiError && error.status === 401) {
        return 'Tên đăng nhập hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.';
    }
    return 'Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.';
}

/* ---------- Themes: day (light paper) and night shift (dark monitor) ---------- */

export const DAY = {
    main: 'bg-[#F4FAF9] text-[#142534]',
    grid: 'rgb(18 126 122 / 0.11)',
    ecg: { idle: '#127E7A', fast: '#127E7A', flat: '#E15B5B', offline: '#9AA9B2' },
    resp: '#1F9D68',
    pleth: '#0D9488',
    waveOpacity: 0.28,
    card: 'bg-white',
    cardShadow: '0 1px 2px rgb(20 37 52 / 0.06), 0 12px 40px rgb(14 107 103 / 0.10)',
    glow: '18 126 122',
    strong: 'text-[#142534]',
    muted: 'text-[#4F6470]',
    eye: 'text-[#4F6470] hover:text-[#142534]',
    link: 'text-[#4F6470] hover:text-[#0E6B67]',
    notice: 'text-[#8A5A00]',
    cross: '#127E7A',
    fieldError: 'text-[#B91C1C]',
    errorBox: 'border-[#B91C1C] bg-[#FDECEC] text-[#B91C1C]',
    noticeBox: 'border-[#8A5A00] bg-[#FFF4DB] text-[#8A5A00]',
    buttonDisabled: 'disabled:bg-[#E3ECE9] disabled:text-[#4F6470]',
    cardBorder: 'from-[#127E7A]/45 via-[#D5E0DC]/50 to-[#1F9D68]/45',
    badge: 'border-[#D5E0DC] bg-[#F4F8F7] text-[#4F6470]',
    field: 'border-[#D5E0DC] bg-[#F4F8F7] text-[#142534] hover:border-[#B5CCC6] focus:bg-white focus:border-[#127E7A] focus:shadow-[0_0_0_4px_rgb(18_126_122/0.14)]',
    floatLabel: 'text-[#5B7480] peer-focus:text-[#0E6B67]',
};

export const NIGHT = {
    main: 'bg-[#0A1820] text-[#E6F1F5]',
    grid: 'rgb(45 212 191 / 0.08)',
    ecg: { idle: '#2DD4BF', fast: '#2DD4BF', flat: '#F87171', offline: '#52646D' },
    resp: '#34D399',
    pleth: '#5EEAD4',
    waveOpacity: 0.35,
    card: 'bg-[#10232C]',
    cardShadow: '0 0 0 1px #1E3A46, 0 12px 40px rgb(0 0 0 / 0.45)',
    glow: '45 212 191',
    strong: 'text-[#E6F1F5]',
    muted: 'text-[#9DB3BE]',
    eye: 'text-[#9DB3BE] hover:text-white',
    link: 'text-[#9DB3BE] hover:text-[#5EEAD4]',
    notice: 'text-[#FBBF24]',
    cross: '#127E7A',
    fieldError: 'text-[#FCA5A5]',
    errorBox: 'border-[#F87171] bg-[#F87171]/10 text-[#FCA5A5]',
    noticeBox: 'border-[#FBBF24] bg-[#FBBF24]/10 text-[#FCD34D]',
    buttonDisabled: 'disabled:bg-[#1A3039] disabled:text-[#7F97A3]',
    cardBorder: 'from-[#2DD4BF]/35 via-white/5 to-[#34D399]/35',
    badge: 'border-white/10 bg-white/5 text-[#9DB3BE]',
    field: 'border-[#24404C] bg-[#0C1C24] text-[#E6F1F5] hover:border-[#355866] focus:bg-[#0F2530] focus:border-[#2DD4BF] focus:shadow-[0_0_0_4px_rgb(45_212_191/0.14)]',
    floatLabel: 'text-[#7F97A3] peer-focus:text-[#6EE7B7]',
};

/* ---------- Waveforms (decorative) ---------- */

/**
 * One heartbeat (P wave, QRS complex, T wave) starting at x0 on a baseline of y=100.
 * amp 0 draws the same commands flat, so the browser can animate between shapes.
 */
export function heartbeat(x0, amp) {
    const y = (offset) => 100 + offset * amp;
    return [
        `H${x0}`,
        `Q${x0 + 10} ${y(-12)} ${x0 + 20} 100`,
        `H${x0 + 32}`,
        `L${x0 + 38} ${y(10)}`,
        `L${x0 + 48} ${y(-70)}`,
        `L${x0 + 58} ${y(28)}`,
        `L${x0 + 66} 100`,
        `H${x0 + 84}`,
        `Q${x0 + 98} ${y(-18)} ${x0 + 112} 100`,
    ].join(' ');
}

/** The line runs across a 2400-unit-wide strip; the card covers x 1010-1390, so beats sit either side of it. */
export function ecgPath(amp) {
    return `M0 100 ${heartbeat(240, amp * 0.6)} ${heartbeat(840, amp)} ${heartbeat(1460, amp)} ${heartbeat(2040, amp * 0.6)} H2400`;
}

export const ECG = {
    beating: ecgPath(1),
    kick: ecgPath(1.9),
    weak: ecgPath(0.35),
    flat: ecgPath(0),
};

/** Pulse-oximeter (SpO₂) wave, one 180-unit period per beat, drawn on a 100-unit-high strip. */
export function plethPath() {
    let d = 'M0 75';
    for (let x = 0; x < 2400 + 180; x += 180) {
        d += ` C${x + 15} 75 ${x + 25} 25 ${x + 38} 25`
            + ` C${x + 52} 25 ${x + 62} 52 ${x + 78} 56`
            + ` Q${x + 90} 48 ${x + 100} 56`
            + ` C${x + 130} 68 ${x + 160} 75 ${x + 180} 75`;
    }
    return d;
}

/** Respiration wave, one slow 600-unit breath per period. */
export function respPath() {
    let d = 'M0 50 Q150 15 300 50';
    for (let x = 300; x < 2400 + 600; x += 300) {
        d += ` T${x + 300} 50`;
    }
    return d;
}

export const PLETH = plethPath();
export const RESP = respPath();

/**
 * A single round dot travels along the line: a zero-length dash with round caps over pathLength 1000.
 * Two blurred, wider copies on the same dash make a soft glow that fades outwards.
 */
export const PULSE_LAYERS = [
    { size: 44, opacity: 0.18, blur: 10 },
    { size: 24, opacity: 0.4, blur: 5 },
    { size: 11, opacity: 1, blur: 0 },
];

export function ecgShape(mode, kick) {
    if (mode === 'flat') return ECG.flat;
    if (mode === 'offline') return ECG.weak;
    if (kick) return ECG.kick;
    return ECG.beating;
}
