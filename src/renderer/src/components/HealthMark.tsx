import type { HealthKind } from '../../../shared/serverHealth'
import { cn } from '@/lib/utils'

const shapes: Record<HealthKind, string> = {
  online: 'rounded-full bg-online',
  slow: 'rounded-full border-[1.5px] border-slow bg-[linear-gradient(90deg,transparent_50%,var(--color-slow)_50%)]',
  down: 'rotate-45 rounded-[1.5px] bg-down',
  unknown: 'rounded-full border-[1.5px] border-dashed border-dim',
  none: 'invisible'
}

/** Each health has its own shape. The word is always nearby, so this stays silent. */
export function HealthMark({ kind, className }: { kind: HealthKind; className?: string }) {
  return <i aria-hidden="true" className={cn('inline-block size-2.25 flex-none', shapes[kind], className)} />
}
