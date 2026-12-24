import type { HealthKind } from '../../../shared/health'
import { cn } from '@/lib/utils'

const shapes: Record<HealthKind, string> = {
  online: 'rounded-full bg-online',
  slow: 'rounded-full border-[1.5px] border-slow bg-[linear-gradient(90deg,transparent_50%,var(--color-slow)_50%)]',
  down: 'rotate-45 rounded-[1px] bg-down',
  unknown: 'rounded-full border-[1.5px] border-dashed border-dim',
  none: 'invisible'
}

/** Each health has its own shape. The word is always nearby, so this stays silent. */
export function HealthMark({ kind }: { kind: HealthKind }) {
  return <i aria-hidden="true" className={cn('block size-2 flex-none', shapes[kind])} />
}
