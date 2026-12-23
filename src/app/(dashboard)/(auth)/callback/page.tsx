'use client'

import { Suspense, useEffect, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { authService } from '@/services/auth.service'
import { useAuthStore } from '@/stores/auth.store'
import { ROUTES } from '@/lib/utils'
import { LoadingScreen } from '@/components/ui/morphing-infinity'

function CallbackContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { setToken, setUser, logout } = useAuthStore()
  const hasProcessed = useRef(false)

  useEffect(() => {
    if (hasProcessed.current) return
    hasProcessed.current = true

    const token = searchParams.get('token')
    const err = searchParams.get('error')

    if (err) {
      toast.error(`Login gagal: ${err}`)
      router.replace('/login')
      return
    }

    if (!token) {
      toast.error('Token tidak valid')
      router.replace('/login')
      return
    }

    // Set temporary token to fetch user profile
    setToken(token)

    authService.getMe()
      .then((res) => {
        const userData = res.data
        setUser(userData)
        
        // If Admin
        if (userData.role === 'SUPER_ADMIN' || userData.role === 'ADMIN') {
          router.replace('/admin/dashboard')
          return
        }

        // If missing phone number (from Google OAuth)
        if (!userData.phone) {
          router.replace('/complete-registration')
          return
        }

        // Standard redirect
        router.replace(userData.skillTestDone ? ROUTES.BASECAMP : ROUTES.SKILL_TEST)
      })
      .catch((error) => {
        console.error('Failed to get user profile', error)
        toast.error('Sesi login tidak valid')
        logout() // clear auth state
        router.replace('/login')
      })

  }, [router, searchParams, setToken, setUser])

  return <LoadingScreen label="Menyiapkan profil Anda..." />
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<LoadingScreen label="Memuat..." />}>
      <CallbackContent />
    </Suspense>
  )
}

