'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'

const STRIP_CELLS = 50 // 5 cycles of 0..9 -> exact 2% per cell
const DIGIT_STRIP = Array.from({ length: STRIP_CELLS }, (_, idx) => idx % 10)

type OdometerToken =
  | { type: 'digit'; digit: number; digitIndex: number }
  | { type: 'symbol'; char: string; isTrailing: boolean }

function tokenizeOdometerValue(raw: string): {
  tokens: OdometerToken[]
  totalDigits: number
} {
  const chars = Array.from(raw.trim())
  let lastDigitPos = -1
  for (let i = chars.length - 1; i >= 0; i--) {
    if (chars[i] >= '0' && chars[i] <= '9') {
      lastDigitPos = i
      break
    }
  }

  const tokens: OdometerToken[] = []
  let digitIndex = 0
  chars.forEach((ch, idx) => {
    if (ch >= '0' && ch <= '9') {
      tokens.push({
        type: 'digit',
        digit: Number(ch),
        digitIndex,
      })
      digitIndex += 1
    } else {
      tokens.push({
        type: 'symbol',
        char: ch,
        isTrailing: lastDigitPos !== -1 && idx > lastDigitPos,
      })
    }
  })

  return { tokens, totalDigits: digitIndex }
}

/**
 * C1-continuous mechanical drum easing curve:
 * - Crisp cubic-out acceleration & deceleration across `steps` cells
 * - Consistent subtle physical detent overshoot (~0.09 of a single digit cell,
 *   independent of total spin revolutions)
 * - Smoothstep elastic settle back to exact 1.0 rest detent
 */
function createMechanicalDrumEase(steps: number): (t: number) => number {
  const safeSteps = Math.max(1, steps)
  const overshoot = 0.09 / safeSteps
  const peakTime = 0.83

  return (t: number): number => {
    if (t <= 0) return 0
    if (t >= 1) return 1

    if (t < peakTime) {
      const u = t / peakTime
      const cubicOut = 1 - Math.pow(1 - u, 3)
      return (1 + overshoot) * cubicOut
    }

    const v = (t - peakTime) / (1 - peakTime)
    const smoothSettle = v * v * (3 - 2 * v)
    return 1 + overshoot * (1 - smoothSettle)
  }
}

interface OdometerDigitReelProps {
  digit: number
  digitIndex: number
  active: boolean
  reducedMotion: boolean
  baseDelay: number
}

function OdometerDigitReel({
  digit,
  digitIndex,
  active,
  reducedMotion,
  baseDelay,
}: OdometerDigitReelProps) {
  const [isSpinning, setIsSpinning] = useState(false)

  const targetStep = useMemo(() => {
    const rawCycles = Math.min(4, 1 + digitIndex)
    const cycles = rawCycles * 10 + digit >= STRIP_CELLS - 2 ? 3 : rawCycles
    return cycles * 10 + digit
  }, [digit, digitIndex])

  const ease = useMemo(() => createMechanicalDrumEase(targetStep), [targetStep])

  const duration = 1.12 + digitIndex * 0.17
  const delay = baseDelay + digitIndex * 0.055
  const targetY = `-${targetStep * (100 / STRIP_CELLS)}%`

  useEffect(() => {
    if (active && !reducedMotion) {
      setIsSpinning(true)
    }
  }, [active, reducedMotion, targetStep])

  return (
    <span
      className="relative inline-block overflow-hidden align-baseline select-none"
      style={{
        height: '1.16em',
        lineHeight: '1.16em',
        marginRight: '-0.022em',
        WebkitMaskImage:
          'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.4) 6%, #000 13%, #000 87%, rgba(0,0,0,0.4) 94%, transparent 100%)',
        maskImage:
          'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.4) 6%, #000 13%, #000 87%, rgba(0,0,0,0.4) 94%, transparent 100%)',
      }}
    >
      <motion.span
        className="flex flex-col items-center"
        initial={{ y: reducedMotion ? targetY : '0%' }}
        animate={{ y: active || reducedMotion ? targetY : '0%' }}
        transition={
          reducedMotion
            ? { duration: 0 }
            : {
                duration,
                delay,
                ease,
              }
        }
        onAnimationComplete={() => setIsSpinning(false)}
        style={{
          willChange: isSpinning ? 'transform' : 'auto',
        }}
      >
        {DIGIT_STRIP.map((num, idx) => (
          <span
            key={idx}
            className="flex items-center justify-center tabular-nums"
            style={{
              height: '1.16em',
              lineHeight: '1.16em',
            }}
          >
            {num}
          </span>
        ))}
      </motion.span>
    </span>
  )
}

export interface NumberOdometerProps {
  value: string | number
  className?: string
  /** Stagger offset (in seconds) across multiple sibling stat counters */
  delay?: number
}

export function NumberOdometer({
  value,
  className = '',
  delay = 0,
}: NumberOdometerProps) {
  const containerRef = useRef<HTMLSpanElement>(null)
  const isInView = useInView(containerRef, { once: true, amount: 0.35 })
  const prefersReducedMotion = useReducedMotion() ?? false

  const rawString = String(value)
  const { tokens, totalDigits } = useMemo(
    () => tokenizeOdometerValue(rawString),
    [rawString]
  )

  // Match trailing symbol (+, %, K) lock-in timing with the final digit column
  const lastDigitFinishDelay =
    delay + Math.max(0, totalDigits - 1) * 0.055 + 0.55

  return (
    <span
      ref={containerRef}
      className={`inline-flex items-center justify-center tabular-nums -my-[0.08em] ${className}`}
      style={{ fontVariantNumeric: 'tabular-nums' }}
    >
      <span className="sr-only">{rawString}</span>
      <span aria-hidden="true" className="inline-flex items-center">
        {tokens.map((token, idx) => {
          if (token.type === 'digit') {
            return (
              <OdometerDigitReel
                key={`d-${token.digitIndex}`}
                digit={token.digit}
                digitIndex={token.digitIndex}
                active={isInView}
                reducedMotion={prefersReducedMotion}
                baseDelay={delay}
              />
            )
          }

          if (token.isTrailing) {
            return (
              <motion.span
                key={`s-${idx}`}
                className="inline-flex items-center justify-center select-none ml-[0.02em]"
                style={{ height: '1.16em', lineHeight: '1.16em' }}
                initial={
                  prefersReducedMotion
                    ? { opacity: 1, y: '0em', scale: 1 }
                    : { opacity: 0, y: '0.22em', scale: 0.82 }
                }
                animate={
                  isInView || prefersReducedMotion
                    ? { opacity: 1, y: '0em', scale: 1 }
                    : { opacity: 0, y: '0.22em', scale: 0.82 }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : {
                        duration: 0.48,
                        delay: lastDigitFinishDelay,
                        ease: [0.34, 1.42, 0.64, 1],
                      }
                }
              >
                {token.char}
              </motion.span>
            )
          }

          return (
            <span
              key={`p-${idx}`}
              className="inline-flex items-center justify-center select-none"
              style={{ height: '1.16em', lineHeight: '1.16em' }}
            >
              {token.char}
            </span>
          )
        })}
      </span>
    </span>
  )
}
