import Svg, { Circle, Path } from 'react-native-svg';
import { colors } from '@/theme';

export type IllustrationName = 'journal' | 'photos' | 'letter' | 'sound' | 'cloud';

/** Soft line illustrations built from simple vector shapes. Decorative only. */
export function Illustration({ name, size = 140 }: { name: IllustrationName; size?: number }) {
  const stroke = colors.moss;
  const soft = colors.sand;
  const common = { stroke, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 140 140" aria-hidden>
      <Circle cx={70} cy={70} r={62} fill={colors.cream} />
      {name === 'journal' && (
        <>
          <Path d="M38 44c10-4 22-4 32 3v54c-10-7-22-7-32-3z" {...common} />
          <Path d="M102 44c-10-4-22-4-32 3v54c10-7 22-7 32-3z" {...common} />
          <Path d="M46 58c6-1 12 0 17 3M46 70c6-1 12 0 17 3M77 61c5-3 11-4 17-3" stroke={soft} strokeWidth={2} strokeLinecap="round" />
          <Circle cx={92} cy={32} r={3} fill={colors.peach} />
        </>
      )}
      {name === 'photos' && (
        <>
          <Path d="M36 52h56v44H36z" {...common} />
          <Path d="M48 42h56v44" {...common} />
          <Path d="M40 90l16-16 12 10 10-8 12 14" {...common} />
          <Circle cx={56} cy={64} r={5} fill={colors.peach} />
        </>
      )}
      {name === 'letter' && (
        <>
          <Path d="M34 50h72v44H34z" {...common} />
          <Path d="M34 50l36 26 36-26" {...common} />
          <Path d="M64 94c2-6 10-6 12 0" stroke={colors.peach} strokeWidth={2.5} fill="none" strokeLinecap="round" />
        </>
      )}
      {name === 'sound' && (
        <>
          <Path d="M40 70v0M50 60v20M60 50v40M70 58v24M80 46v48M90 60v20M100 70v0" {...common} />
          <Circle cx={70} cy={104} r={3} fill={colors.peach} />
        </>
      )}
      {name === 'cloud' && (
        <>
          <Path d="M46 88h50a14 14 0 0 0 0-28 22 22 0 0 0-42-4 16 16 0 0 0-8 32z" {...common} />
          <Path d="M62 100l-4 8M76 100l-4 8" stroke={colors.peach} strokeWidth={2} strokeLinecap="round" />
        </>
      )}
    </Svg>
  );
}
