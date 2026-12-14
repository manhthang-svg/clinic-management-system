import { PULSE_LAYERS, ecgShape } from './loginData';

/**
 * Heartbeat line behind the card: jumps on each keystroke, beats faster while signing in,
 * flatlines on failure, fades to grey when offline.
 */
export function EcgLine({ mode, kick, theme }) {
    const color = theme.ecg[mode];
    const d = ecgShape(mode, kick);
    const showPulse = mode !== 'flat' && mode !== 'offline';
    return (
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-[200px] -translate-y-1/2" aria-hidden="true">
        <svg className="h-full w-full overflow-visible" viewBox="0 0 2400 200" preserveAspectRatio="xMidYMid slice" focusable="false">
          <path d={d} fill="none" stroke={color} strokeOpacity={kick ? 0.9 : 0.4} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" style={{ transition: `d ${kick ? 70 : 300}ms ease-out, stroke 350ms ease, stroke-opacity ${kick ? 70 : 300}ms ease-out` }}/>
          {showPulse && PULSE_LAYERS.map(({ size, opacity, blur }) => (
            <path key={size} d={d} pathLength="1000" fill="none" stroke={color} strokeOpacity={opacity} strokeWidth={size} strokeLinecap="round" strokeDasharray="0 1000" className="ecg-pulse" style={blur ? { filter: `blur(${blur}px)` } : undefined}/>
          ))}
        </svg>
      </div>
    );
}
