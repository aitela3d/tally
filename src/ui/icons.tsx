import { stage } from '../rules/habits'

const P = {
  habits: 'M5 5v14M9.6 5v14M14.2 5v14M18.8 5v14M2.8 15.6L21.2 8.4', day: 'M7 5.5h10a3 3 0 0 1 3 3V17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8.500a3 3 0 0 1 3-3zM4 10h16M8.500 3.500v4M15.500 3.500v4',
  goals: 'M20.200 12a8.200 8.200 0 1 1-16.400 0a8.200 8.200 0 1 1 16.400 0M16.200 12a4.200 4.200 0 1 1-8.400 0a4.200 4.200 0 1 1 8.400 0M12 12h.01', notes: 'M6 4h12v16H6zM9 8.500h6M9 12h6M9 15.500h3.500', sleep: 'M19.500 14.200A8 8 0 0 1 9.800 4.500a8 8 0 1 0 9.700 9.700z',
  jar: 'M7.500 4h9v3h-9zM8 7c0 1.600-2.500 2-2.500 4.600v5.900A2.500 2.500 0 0 0 8 20h8a2.500 2.500 0 0 0 2.500-2.500v-5.900C18.500 9 16 8.600 16 7M5.500 12h13', money: 'M5.500 6.500h13a1.500 1.500 0 0 1 1.500 1.500v9a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17V8a1.500 1.500 0 0 1 1.500-1.500zM14.500 12.500a2.500 2.500 0 1 1-5 0a2.500 2.500 0 1 1 5 0M7 9.500h.01M17 15.500h.01',
  bin: 'M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.9 13h9.200l.9-13M10.300 10.800v5.500M13.700 10.800v5.500', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 1 1-4 0a2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0a2 2 0 1 1 4 0', more: 'M5.500 12h.01M12 12h.01M18.500 12h.01',
  check: 'M5.500 12.500l4.300 4.300L18.500 7.700', plus: 'M12 5.500v13M5.500 12h13', minus: 'M5.500 12h13', next: 'M9.500 5.500L16 12l-6.500 6.500', back: 'M14.500 5.500L8 12l6.500 6.500', close: 'M6.500 6.500l11 11M17.500 6.500l-11 11',
  repeat: 'M5 11V9.500A3.500 3.500 0 0 1 8.500 6H18M15.500 3.500L18 6l-2.500 2.500M19 13v1.500a3.500 3.500 0 0 1-3.500 3.500H6M8.500 20.500L6 18l2.500-2.500', photo: 'M7 5h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM10.600 10a1.600 1.600 0 1 1-3.200 0a1.600 1.600 0 1 1 3.200 0M4.500 17l4.800-4 3 2.300 3.400-3.500 4 4',
  edit: 'M5 19l1-4L16.500 4.500l3 3L9 18z', text: 'M5 7h14M5 12h14M5 17h8', circle: 'M19 12a7 7 0 1 1-14 0a7 7 0 1 1 14 0', undo: 'M8.500 5L4.500 9l4 4M4.500 9H14a5 5 0 0 1 0 10h-4', find: 'M16.500 11a5.500 5.500 0 1 1-11 0a5.500 5.500 0 1 1 11 0M15 15l4.500 4.500',
} as const
export type IconName = keyof typeof P
const DOT: Partial<Record<IconName, number>> = { more: 3.2, goals: 1.7 }
export const Icon = ({ name, className = '' }: { name: IconName; className?: string }) => <svg className={`ic ${className}`} viewBox="0 0 24 24" aria-hidden="true" style={DOT[name] ? { strokeWidth: DOT[name] } : undefined}><path d={P[name]} /></svg>

/** The round badge of a streak. As many strokes as its level; from a year on they are crossed by a fifth. */
export function Badge({ days, size }: { days: number; size: number }) {
  const s = stage(days), n = Math.min(s, 4), gap = 5.2, x0 = 20 - ((n - 1) * gap) / 2
  let d = ''
  for (let i = 0; i < n; i++) d += `M${(x0 + i * gap).toFixed(1)} 12.5v15`
  if (s === 5) d += 'M8.6 24.6L31.4 15.4'
  return <svg className={`badge s${s}`} viewBox="0 0 40 40" style={{ width: size, height: size }} aria-hidden="true"><circle className="b0" cx="20" cy="20" r="19.5" />{d && <path d={d} />}</svg>
}
