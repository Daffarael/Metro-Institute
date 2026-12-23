'use client'

import { Suspense } from 'react'
import AuthCard from '../_components/AuthCard'
import { LoadingScreen } from '@/components/ui/morphing-infinity'

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <AuthCard initialMode="login" />
    </Suspense>
  )
}
