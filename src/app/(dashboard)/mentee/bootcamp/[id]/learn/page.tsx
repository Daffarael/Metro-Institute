'use client'

import { useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ROUTES } from '@/lib/utils'
import api from '@/lib/axios'
import { LoadingScreen } from '@/components/ui/morphing-infinity'

export default function LearnBootcampRedirectPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  const { data: bootcamp, isLoading, isError } = useQuery({
    queryKey: ['bootcamp-detail', id],
    queryFn: () => api.get(`/bootcamps/${id}`).then((r) => r.data.data),
  })

  useEffect(() => {
    if (bootcamp && bootcamp.chapters && bootcamp.chapters.length > 0) {
      let firstSessionId = null
      for (const chapter of bootcamp.chapters) {
        if (chapter.sessions && chapter.sessions.length > 0) {
          firstSessionId = chapter.sessions[0].id
          break
        }
      }

      if (firstSessionId) {
        router.replace(ROUTES.LEARN_BOOTCAMP_SESSION(id, firstSessionId))
      } else {
        router.replace(ROUTES.BOOTCAMP_DETAIL(id))
      }
    } else if (bootcamp && (!bootcamp.chapters || bootcamp.chapters.length === 0)) {
      router.replace(ROUTES.BOOTCAMP_DETAIL(id))
    }
  }, [bootcamp, id, router])

  if (isError) {
    router.replace(ROUTES.MY_COURSES)
    return null
  }

  return <LoadingScreen fullScreen={false} label="Mempersiapkan kelas bootcamp Anda..." className="min-h-[80vh]" />
}
