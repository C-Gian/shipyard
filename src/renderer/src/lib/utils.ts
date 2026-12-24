import type { CSSProperties } from 'react'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Joins class names; when two conflict, the last one wins. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

/** Values that a style sheet reads as variables. */
export function cssVariables(values: Record<`--${string}`, string | number>): CSSProperties {
  return values
}
