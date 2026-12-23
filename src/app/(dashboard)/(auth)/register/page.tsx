'use client'

import { Suspense } from 'react'
import AuthCard from '../_components/AuthCard'
import { LoadingScreen } from '@/components/ui/morphing-infinity'

export default function RegisterPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <AuthCard initialMode="register" />
    </Suspense>
  )
}
