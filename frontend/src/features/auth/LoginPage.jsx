import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CircleAlert, Eye, EyeOff, LoaderCircle, WifiOff } from 'lucide-react';
import { ApiError } from '../../apis/apiError';
import { Button } from '../../components/Button';
import { toast } from 'sonner';
import { DAY, KEYSTROKE_BEAT_MS, NIGHT, PLETH, RESP, STATUS, SUCCESS_BEAT_MS, errorMessage, greeting, isNight } from './loginData';
import { useNow, useOnline, usePageHidden } from './useLogin';
import { ClinicMark } from './ClinicMark';
import { EcgLine } from './EcgLine';
import { MonitorClock } from './MonitorClock';
import { MonitorWave } from './MonitorWave';

/**
 * UC-1 Log In.
 * `onLogin(username, password)` signs in; it may resolve to a `proceed` callback, which the page calls
 * once the success beat has played (the app keeps this screen up until then).
 */
export function LoginPage({ onLogin, notice = '' }) {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [touched, setTouched] = useState({ username: false, password: false });
    const [error, setError] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [flatline, setFlatline] = useState(false);
    const [success, setSuccess] = useState(null);
    const [capsLock, setCapsLock] = useState(false);
    const [kick, setKick] = useState(false);
    const [shake, setShake] = useState(false);
    const kickTimer = useRef(null);
    const usernameInput = useRef(null);
    const now = useNow();
    const online = useOnline();
    const hidden = usePageHidden();
    const theme = isNight(now) ? NIGHT : DAY;
    const usernameRequired = touched.username && username.trim() === '';
    const passwordRequired = touched.password && password.trim() === '';

    useEffect(() => {
        usernameInput.current?.focus();
    }, []);

    useEffect(() => () => clearTimeout(kickTimer.current), []);

    useEffect(() => {
        if (!success) {
            return undefined;
        }
        const timer = setTimeout(success.proceed, SUCCESS_BEAT_MS);
        return () => clearTimeout(timer);
    }, [success]);

    /** Each keystroke makes the heartbeat jump briefly, and brings a flatlined monitor back. */
    function beat() {
        setFlatline(false);
        setKick(true);
        clearTimeout(kickTimer.current);
        kickTimer.current = setTimeout(() => setKick(false), KEYSTROKE_BEAT_MS);
    }

    function trackCapsLock(event) {
        if (typeof event.getModifierState === 'function') {
            setCapsLock(event.getModifierState('CapsLock'));
        }
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setTouched({ username: true, password: true });
        if (username.trim() === '' || password.trim() === '' || !online) {
            return;
        }
        setSubmitting(true);
        setError(null);
        setFlatline(false);
        try {
            const proceed = await onLogin(username.trim(), password);
            if (typeof proceed === 'function') {
                setSuccess({ proceed });
            }
        }
        catch (cause) {
            if (cause instanceof ApiError
                && cause.errorResponse?.code === 'REQUEST_VALIDATION_FAILED') {
                const details = cause.errorResponse.details ?? {};
                setTouched((current) => ({
                    username: current.username || Object.hasOwn(details, 'username'),
                    password: current.password || Object.hasOwn(details, 'password'),
                }));
                setError(null);
                return;
            }
            setError(errorMessage(cause));
            setFlatline(true);
            setShake(true);
            setPassword('');
            setTouched((current) => ({ ...current, password: false }));
        }
        finally {
            setSubmitting(false);
        }
    }

    const mode = success ? 'success' : flatline ? 'flat' : !online ? 'offline' : submitting ? 'fast' : 'idle';
    const status = STATUS[mode];
    const fieldClass = (invalid, extra = '') => [
        'peer h-14 w-full rounded-xl border px-4 pt-5 pb-1.5 text-[15px] outline-none! transition-[background-color,border-color,box-shadow] duration-200',
        theme.field,
        invalid ? 'border-[#B91C1C]! focus:shadow-[0_0_0_4px_rgb(185_28_28/0.14)]!' : '',
        extra,
    ].join(' ');
    const floatLabelClass = [
        'pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] transition-all duration-200',
        'peer-focus:top-2.5 peer-focus:translate-y-0 peer-focus:text-[11px] peer-focus:font-semibold',
        'peer-[:not(:placeholder-shown)]:top-2.5 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-[11px] peer-[:not(:placeholder-shown)]:font-semibold',
        theme.floatLabel,
    ].join(' ');
    const mainClasses = [
        'relative min-h-screen w-full overflow-hidden transition-colors duration-700',
        "font-['Be_Vietnam_Pro',system-ui,sans-serif]",
        theme.main,
        mode === 'fast' || mode === 'success' ? 'monitor-fast' : '',
        hidden ? 'monitor-paused' : '',
    ].join(' ');

    return (
      <main className={mainClasses}>
        {/* ECG-paper grid, strongest in the middle and fading towards the edges */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true" style={{
            backgroundImage: `linear-gradient(${theme.grid} 1px, transparent 1px), linear-gradient(90deg, ${theme.grid} 1px, transparent 1px)`,
            backgroundSize: '24px 24px',
            backgroundPosition: 'center center',
            maskImage: 'radial-gradient(ellipse 70% 65% at 50% 50%, #000 25%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(ellipse 70% 65% at 50% 50%, #000 25%, transparent 100%)',
        }}/>

        <MonitorWave d={RESP} color={theme.resp} opacity={theme.waveOpacity} className="wave-scroll-resp" offset={-170}/>
        <EcgLine mode={mode} kick={kick} theme={theme}/>
        <MonitorWave d={PLETH} color={theme.pleth} opacity={theme.waveOpacity} className="wave-scroll-pleth" offset={160}/>

        <div className="relative flex min-h-screen flex-col px-6 py-6 lg:px-10">
          <header className="flex items-start justify-between gap-4">
            <ClinicMark theme={theme}/>
            <MonitorClock now={now} theme={theme}/>
          </header>

          <div className="flex flex-1 items-center justify-center py-8">
            <div className="login-enter w-full max-w-[420px]">
              <div className={shake ? 'login-shake' : undefined} onAnimationEnd={(event) => {
                    if (event.animationName === 'login-shake') setShake(false);
                }}>
                {/* 1px gradient border around the card */}
                <div className={`rounded-[22px] bg-gradient-to-br p-px ${theme.cardBorder} ${mode === 'flat' || mode === 'offline' ? '' : 'login-card-glow'}`} style={{ '--glow': theme.glow, '--card-shadow': theme.cardShadow, boxShadow: theme.cardShadow }}>
                  <section className={`flex flex-col gap-7 rounded-[21px] px-8 py-9 sm:px-9 transition-colors duration-700 ${theme.card}`} aria-labelledby="login-title">
                    <div className="flex flex-col items-start gap-5">
                      <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${theme.badge}`} aria-hidden="true">
                        <span className={`h-1.5 w-1.5 rounded-full ${status.blink ? 'status-blink' : ''}`} style={{ backgroundColor: status.dot, boxShadow: `0 0 6px ${status.dot}` }}/>
                        {status.label}
                      </span>
                      <div className="flex flex-col gap-1.5">
                        <span className={`text-sm font-medium ${theme.muted}`}>{greeting(now)}</span>
                        <h1 id="login-title" className={`text-[30px]! leading-[1.15]! font-bold! tracking-[-0.02em] ${theme.strong}`}>Đăng nhập</h1>
                        <span className={`text-sm ${theme.muted}`}>Bắt đầu ca làm việc của bạn tại phòng khám.</span>
                      </div>
                    </div>

                    <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
                      <div className="flex flex-col gap-1.5">
                        <div className="relative">
                          <input ref={usernameInput} id="login-username" name="username" autoComplete="username" placeholder=" " required maxLength={100} value={username} onChange={(event) => {
                                setUsername(event.target.value);
                                beat();
                            }} onBlur={() => setTouched((current) => ({ ...current, username: true }))} aria-invalid={usernameRequired} aria-describedby={usernameRequired ? 'login-username-error' : undefined} className={fieldClass(usernameRequired)}/>
                          <label htmlFor="login-username" className={floatLabelClass}>Tên đăng nhập</label>
                        </div>
                        {usernameRequired && (
                          <span id="login-username-error" className={`px-1 text-xs font-medium ${theme.fieldError}`} role="alert">
                            Tên đăng nhập là bắt buộc.
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <div className="relative">
                          <input id="login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder=" " required maxLength={200} value={password} onChange={(event) => {
                                setPassword(event.target.value);
                                beat();
                            }} onKeyDown={trackCapsLock} onKeyUp={trackCapsLock} onBlur={() => {
                                setTouched((current) => ({ ...current, password: true }));
                                setCapsLock(false);
                            }} aria-invalid={passwordRequired} aria-describedby={[
                                passwordRequired ? 'login-password-error' : null,
                                capsLock ? 'login-capslock' : null,
                            ].filter(Boolean).join(' ') || undefined} className={fieldClass(passwordRequired, 'pr-12')}/>
                          <label htmlFor="login-password" className={floatLabelClass}>Mật khẩu</label>
                          <button type="button" onClick={() => setShowPassword((prev) => !prev)} className={`absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 cursor-pointer ${theme.eye}`} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} tabIndex={-1}>
                            {showPassword ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
                          </button>
                        </div>
                        {passwordRequired && (
                          <span id="login-password-error" className={`px-1 text-xs font-medium ${theme.fieldError}`} role="alert">
                            Mật khẩu là bắt buộc.
                          </span>
                        )}
                        {capsLock && (
                          <span id="login-capslock" className={`px-1 text-xs font-medium ${theme.notice}`} role="status">
                            Caps Lock đang bật.
                          </span>
                        )}
                        <div className="flex justify-end">
                          <button type="button" onClick={() => {
                              toast.info('Vui lòng liên hệ quản trị viên để được cấp lại mật khẩu.', { duration: 5000 });
                          }} className={`text-xs font-medium hover:underline cursor-pointer ${theme.link}`}>
                            Quên mật khẩu?
                          </button>
                        </div>
                      </div>

                      {(error || (notice && !success)) && (
                        <div className={`flex items-start gap-2.5 rounded-xl border-l-[3px] px-3.5 py-3 text-sm font-medium leading-snug ${theme.errorBox}`} role="alert">
                          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true"/>
                          <span>{error || notice}</span>
                        </div>
                      )}

                      {!online && (
                        <div className={`flex items-start gap-2.5 rounded-xl border-l-[3px] px-3.5 py-3 text-sm font-medium leading-snug ${theme.noticeBox}`} role="status">
                          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true"/>
                          <span>Mất kết nối mạng. Vui lòng kiểm tra đường truyền rồi thử lại.</span>
                        </div>
                      )}

                      <Button type="submit" className={`group relative mt-1 h-12 w-full gap-2 overflow-hidden rounded-xl bg-gradient-to-r text-[15px] font-semibold text-white focus-visible:ring-[#127E7A] disabled:opacity-100 ${success
                            ? 'from-[#1F9D68] to-[#19693C] shadow-[0_10px_24px_-8px_rgb(25_105_60/0.6)] disabled:text-white'
                            : `from-[#127E7A] to-[#0E6B67] shadow-[0_10px_24px_-8px_rgb(14_107_103/0.6)] hover:shadow-[0_14px_28px_-8px_rgb(14_107_103/0.7)] disabled:bg-none disabled:shadow-none ${theme.buttonDisabled}`}`} disabled={submitting || success !== null || !online || username.trim() === '' || password.trim() === ''}>
                        {/* Light sweep on hover */}
                        <span className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-0 transition-all duration-700 ease-out group-hover:left-full group-hover:opacity-100 group-disabled:hidden" aria-hidden="true"/>
                        {submitting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true"/>}
                        {success ? 'Đăng nhập thành công' : submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
                        {success ? <Check className="h-4 w-4" aria-hidden="true"/> : !submitting && <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true"/>}
                      </Button>
                    </form>
                  </section>
                </div>
              </div>
            </div>
          </div>

          <footer className={`text-xs ${theme.muted}`}>
            © 2026 Phòng khám Đa khoa METPH
          </footer>
        </div>
      </main>
    );
}

export default LoginPage;
