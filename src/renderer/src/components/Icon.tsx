import { cn } from '@/lib/utils'

// Shapes from referenceUI/icons: an open outline and one full dot.
const shapes = {
  credit: (
    <>
      <path d="M18.500 7A8.500 8.500 0 1 0 18.500 17M5.500 10.500h8M5.500 13.500h7" />
      <circle cx="18.500" cy="12" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  link: (
    <>
      <path d="M10 7.500H7.500a4.500 4.500 0 0 0 0 9H10M14 7.500h2.500a4.500 4.500 0 0 1 0 9H14" />
      <circle cx="12" cy="12" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  idea: (
    <>
      <path d="M9 18v-2.300A6.500 6.500 0 1 1 15 15.700V18" />
      <circle cx="12" cy="20.500" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  build: (
    <>
      <path d="M8 6.500 3 12l5 5.500M16 6.500l5 5.500-5 5.500" />
      <circle cx="12" cy="12" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  test: (
    <>
      <path d="M9 3.500h6M10 3.500v6L4.500 18.500 6 20.500h12l1.500-2L14 9.500v-6" />
      <circle cx="12" cy="16" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  live: (
    <>
      <path d="M5.500 18.500a9 9 0 1 1 13 0M8.500 15.500a5 5 0 1 1 7 0" />
      <circle cx="12" cy="12" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  /** Not in the design's set: a plain plus, drawn like the prototype does. */
  plus: <path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <path d="M15.800 15.800 20.500 20.500M16.500 7.500A6.500 6.500 0 1 0 17.500 11" />
      <circle cx="11" cy="11" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  servers: (
    <>
      <path d="M4 10.500V6l2-2h12l2 2v4.500zM4 13.500V18l2 2h12l2-2v-4.500zM11 7.300h5.500" />
      <circle cx="8" cy="16.800" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h8.500M17.500 7H20M4 17h2.500M11.500 17H20" />
      <circle cx="15" cy="7" r="1.900" fill="currentColor" stroke="none" />
      <circle cx="9" cy="17" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  'background-app': (
    <>
      <path d="M7 9.500 3 12l9 5 9-5-4-2.500M4.500 16.200 12 20.500l7.500-4.300" />
      <circle cx="12" cy="8.500" r="1.900" fill="currentColor" stroke="none" />
      <path d="M8.300 6.200a4.800 4.800 0 0 1 7.400 0" />
    </>
  ),
  bot: (
    <>
      <path d="M8.5 7H6.2A2.2 2.2 0 0 0 4 9.2v6.6L7 19h10l3-3.2V9.2A2.2 2.2 0 0 0 17.800 7H15.500M8.500 12v2M15.500 12v2" />
      <circle cx="12" cy="4.600" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  'desktop-app': (
    <>
      <path d="M9 16H5.500L3 13.500V6.500A2.500 2.500 0 0 1 5.500 4h13A2.500 2.500 0 0 1 21 6.500v7L18.500 16H15M7 20.500h10" />
      <circle cx="12" cy="15.500" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  'mobile-app': (
    <>
      <path d="M9.500 20.500H9A2.500 2.500 0 0 1 6.500 18V6L9 3.500h6L17.500 6v12a2.500 2.500 0 0 1-2.500 2.500h-.5M10 7h4" />
      <circle cx="12" cy="19.500" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  other: (
    <>
      <path d="M12 3.500 20 8v8l-8 4.500L4 16V8z" strokeDasharray="6.600 2.600" />
      <circle cx="12" cy="12" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  website: (
    <>
      <path d="M18.600 6.900A8.500 8.500 0 1 1 14 4.100M12 20.500c-5-4.600-5-12.400 0-17M4 13.500c4.600 2.400 11.400 2.400 16 0" />
      <circle cx="17" cy="5" r="1.900" fill="currentColor" stroke="none" />
    </>
  ),
  update: (
    <>
      <path d="M19.500 10.500A8 8 0 1 0 20 13M20 5v5.500h-5.500" />
      <circle cx="12" cy="12" r="1.900" fill="currentColor" stroke="none" />
    </>
  )
}

export type IconName = keyof typeof shapes

interface IconProps {
  name: IconName
  size?: number
  className?: string
}

/** Always decorative: the text beside it, or a label, says what it is. */
export function Icon({ name, size = 24, className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      className={cn('block flex-none', className)}
    >
      {shapes[name]}
    </svg>
  )
}
