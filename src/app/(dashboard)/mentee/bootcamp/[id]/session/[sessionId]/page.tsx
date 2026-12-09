'use client'

import MarkdownText from '@/components/ui/MarkdownText'

import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { useParams } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'motion/react'
import Link from 'next/link'
import {
  ChevronLeft, ChevronRight, CheckCircle2, PlayCircle, FileText,
  MessageSquare, BookOpen, StickyNote, ChevronDown, Loader2,
  Send, Plus, Clock, Zap, Upload, Download, Award, HelpCircle, FileEdit, RotateCcw,
  Video, ExternalLink, Calendar, Lock, AlertCircle
} from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/axios'
import { ROUTES, formatDuration, formatDate } from '@/lib/utils'
import { CardTabs } from '@/components/ui/AnimatedTabs'
import CourseVideoPlayer from '@/components/CourseVideoPlayer'
import LiveJoinConfirmModal from '@/components/mentee/LiveJoinConfirmModal'

interface Session {
  id: string
  title: string
  description?: string
  type: 'VIDEO' | 'LIVE' | 'ASSIGNMENT' | 'QUIZ' | 'MATERIAL'
  videoUrl?: string
  videoDuration?: number
  liveUrl?: string
  liveScheduledAt?: string
  isLiveEnded?: boolean
  attendanceWindowMin?: number
  materials?: Array<{ name: string; url: string }>
  isFreePreview: boolean
  isCompleted: boolean
  orderIndex: number
  xpReward: number
  assignmentDescription?: string
  assignmentDeadline?: string
  quizOptions?: Array<{ id: string; text: string; isCorrect: boolean; explanation: string }>
  assignment?: { score?: number; feedback?: string; fileUrl?: string; linkUrl?: string; submittedAt?: string }
  attendance?: {
    id: string
    status: 'PRESENT' | 'ABSENT' | 'EXCUSED' | 'MANUAL' | 'UNRECORDED'
    durationMinutes: number
    sessionDurationMinutes: number
    minRequiredMinutes: number
    joinTime?: string
    leaveTime?: string
    source: string
    markedByAdmin: boolean
    adminNotes?: string
    attendedAt?: string
  } | null
}

interface Chapter {
  id: string
  title: string
  sessions: Session[]
}

interface LearningData {
  bootcamp: { id: string; title: string; field: string }
  chapters: Chapter[]
  currentSession: Session
  prevSessionId?: string
  nextSessionId?: string
  progress: number
}

interface QuizQuestion {
  id: string
  question: string
  explanation?: string
  options: Array<{ id: string; text: string; isCorrect: boolean }>
}

export default function BootcampLearningPlayerPage() {
  const { id: bootcampId, sessionId } = useParams<{ id: string; sessionId: string }>()
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<'overview' | 'notes' | 'qna'>('overview')
  const [playedSeconds, setPlayedSeconds] = useState(0)
  const [playedRatio, setPlayedRatio] = useState(0)
  const [hasDownloaded, setHasDownloaded] = useState(false)
  const [isCompleted, setIsCompleted] = useState(false)
  const [elapsedReadingSeconds, setElapsedReadingSeconds] = useState(0)
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set(['0']))
  const [note, setNote] = useState('')
  const [qnaMessage, setQnaMessage] = useState('')
  const [assignmentLink, setAssignmentLink] = useState('')
  const [assignmentFileUrl, setAssignmentFileUrl] = useState('')
  const [assignmentFileName, setAssignmentFileName] = useState('')
  const [isUploadingAssignmentFile, setIsUploadingAssignmentFile] = useState(false)
  const assignmentFileInputRef = useRef<HTMLInputElement>(null)
  const [showJoinLiveModal, setShowJoinLiveModal] = useState(false)
  const completeTriggerRef = useRef(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    setPlayedRatio(0)
    setHasDownloaded(false)
    setElapsedReadingSeconds(0)
    completeTriggerRef.current = false
  }, [sessionId])

  const { data, isLoading, isError } = useQuery<LearningData>({
    queryKey: ['learn-bootcamp', bootcampId, sessionId],
    queryFn: () =>
      api.get(`/bootcamps/${bootcampId}/learn/${sessionId}`).then((r) => r.data.data),
  })

  const { data: notes = [] } = useQuery({
    queryKey: ['bootcamp-notes', bootcampId, sessionId],
    queryFn: () => api.get(`/bootcamps/${bootcampId}/sessions/${sessionId}/notes`).then((r) => r.data.data),
    enabled: activeTab === 'notes',
  })

  const { data: qnaMessages = [] } = useQuery({
    queryKey: ['bootcamp-qna', bootcampId, sessionId],
    queryFn: () => api.get(`/bootcamps/${bootcampId}/sessions/${sessionId}/qna`).then((r) => r.data.data),
    enabled: activeTab === 'qna',
  })

  const { data: attendanceData } = useQuery({
    queryKey: ['my-bootcamp-attendance', bootcampId],
    queryFn: () => api.get(`/bootcamps/${bootcampId}/my-attendance`).then((r) => r.data.data),
    enabled: Boolean(bootcampId),
  })

  const sessionUnlockMap = useMemo(() => {
    const map: Record<string, { isUnlocked: boolean; lockedReason?: 'PREREQUISITE' | 'NOT_STARTED' | 'WAITING_LIVE_END' }> = {}
    const list = attendanceData?.sessions || []
    const now = Date.now()
    let canProceed = true

    for (let i = 0; i < list.length; i++) {
      const s = list[i]

      const isLive = s.type === 'LIVE'
      const isPresent = s.attendance?.status === 'PRESENT' || s.attendance?.status === 'MANUAL'
      const isExcused = s.attendance?.status === 'EXCUSED'
      const isAbsent = s.attendance?.status === 'ABSENT'
      const isDone = s.isCompleted
      const isPassed = isLive ? (isPresent || isExcused) : isDone

      const liveScheduleTime = s.chapterLiveScheduledAt || s.liveScheduledAt
      const scheduledMs = liveScheduleTime ? new Date(liveScheduleTime).getTime() : 0
      const isScheduleStarted = scheduledMs ? now >= scheduledMs : true

      const liveDurationMin = s.durationMinutes || 90
      const liveEndMs = scheduledMs ? (scheduledMs + liveDurationMin * 60000) : 0
      const isLiveEnded = s.isChapterLiveEnded || (liveEndMs ? now >= liveEndMs : true) || isAbsent || isPresent

      let isUnlocked = canProceed
      let lockedReason: 'PREREQUISITE' | 'NOT_STARTED' | 'WAITING_LIVE_END' | undefined

      if (!canProceed) {
        isUnlocked = false
        lockedReason = 'PREREQUISITE'
      } else if (!isScheduleStarted) {
        isUnlocked = false
        lockedReason = 'NOT_STARTED'
      } else if ((s.type === 'QUIZ' || s.type === 'ASSIGNMENT' || s.type === 'VIDEO') && !isLiveEnded && !isPassed) {
        isUnlocked = false
        lockedReason = 'WAITING_LIVE_END'
      }

      map[s.id] = { isUnlocked, lockedReason }

      const isCleared = isPassed || (isLive && isAbsent)
      if (!isCleared) {
        canProceed = false
      }
    }

    return map
  }, [attendanceData?.sessions])

  const completeMutation = useMutation({
    mutationFn: () => api.post(`/bootcamps/${bootcampId}/sessions/${sessionId}/complete`).then((r) => r.data),
    onSuccess: () => {
      setIsCompleted(true)
      queryClient.invalidateQueries({ queryKey: ['learn-bootcamp', bootcampId, sessionId] })
      queryClient.invalidateQueries({ queryKey: ['bootcamp-detail', bootcampId] })
      queryClient.invalidateQueries({ queryKey: ['enrolled-courses'] })
      toast.success('Sesi berhasil diselesaikan! XP Anda telah bertambah 🎉')
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Gagal menandai sesi selesai')
    },
  })

  const addNoteMutation = useMutation({
    mutationFn: () =>
      api.post(`/bootcamps/${bootcampId}/sessions/${sessionId}/notes`, {
        content: note,
        timestampSec: Math.floor(playedSeconds),
      }),
    onSuccess: () => {
      setNote('')
      queryClient.invalidateQueries({ queryKey: ['bootcamp-notes', bootcampId, sessionId] })
      toast.success('Catatan berhasil disimpan!')
    },
    onError: () => toast.error('Gagal menyimpan catatan'),
  })

  const addQnaMutation = useMutation({
    mutationFn: () =>
      api.post(`/bootcamps/${bootcampId}/sessions/${sessionId}/qna`, { content: qnaMessage }),
    onSuccess: () => {
      setQnaMessage('')
      queryClient.invalidateQueries({ queryKey: ['bootcamp-qna', bootcampId, sessionId] })
      toast.success('Pertanyaan berhasil dikirim!')
    },
    onError: () => toast.error('Gagal mengirim pertanyaan'),
  })

  const handleAssignmentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsUploadingAssignmentFile(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await api.post('/mentee/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      if (res.data?.url) {
        setAssignmentFileUrl(res.data.url)
        setAssignmentFileName(file.name)
        toast.success(`File "${file.name}" berhasil diunggah`)
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Gagal mengunggah file tugas')
    } finally {
      setIsUploadingAssignmentFile(false)
      if (e.target) e.target.value = ''
    }
  }

  const submitAssignmentMutation = useMutation({
    mutationFn: () =>
      api.post(`/mentee/bootcamps/${bootcampId}/sessions/${sessionId}/assignments`, {
        linkUrl: assignmentLink.trim() || undefined,
        fileUrl: assignmentFileUrl.trim() || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['learn-bootcamp', bootcampId, sessionId] })
      toast.success('Tugas berhasil dikumpulkan!')
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Gagal mengumpulkan tugas')
    },
  })

  useEffect(() => {
    if (data?.currentSession) {
      setIsCompleted(data.currentSession.isCompleted)
      completeTriggerRef.current = false
      setAssignmentLink(data.currentSession.assignment?.linkUrl || '')
      setAssignmentFileUrl(data.currentSession.assignment?.fileUrl || '')
      setAssignmentFileName(
        data.currentSession.assignment?.fileUrl
          ? data.currentSession.assignment.fileUrl.split('/').pop() || 'Lampiran Tugas'
          : ''
      )
    }
  }, [data?.currentSession])

  useEffect(() => {
    if (data?.chapters) {
      const currentChapterIdx = data.chapters.findIndex((c) =>
        c.sessions.some((s) => s.id === sessionId)
      )
      if (currentChapterIdx !== -1) {
        setExpandedChapters((prev) => new Set([...prev, String(currentChapterIdx)]))
      }
    }
  }, [data?.chapters, sessionId])

  const isMaterial = data?.currentSession?.type === 'MATERIAL'
  const isAlreadyDone = Boolean(isCompleted || data?.currentSession?.isCompleted)

  const readingDurationSeconds = useMemo(() => {
    if (!data?.currentSession) return 0
    const raw = data.currentSession.videoDuration
    if (raw === undefined || raw === null || raw <= 0) return 0
    return raw < 60 ? raw * 60 : raw
  }, [data?.currentSession])

  const readingMinutes = Math.round(readingDurationSeconds / 60)

  useEffect(() => {
    if (!isMaterial || isAlreadyDone) return
    const interval = setInterval(() => {
      setElapsedReadingSeconds((prev) => {
        const next = prev + 1
        if (readingDurationSeconds > 0 && next >= readingDurationSeconds && !completeTriggerRef.current && !isCompleted && !data?.currentSession?.isCompleted) {
          completeTriggerRef.current = true
          completeMutation.mutate()
        }
        return next
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [isMaterial, isAlreadyDone, sessionId, readingDurationSeconds, isCompleted, data, completeMutation])

  const remainingReadingSeconds = Math.max(0, readingDurationSeconds - elapsedReadingSeconds)
  const isReadingComplete = isAlreadyDone || remainingReadingSeconds <= 0

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return `${m}:${s < 10 ? '0' : ''}${s}`
  }

  const handleProgress = useCallback((state: { playedSeconds: number; played: number }) => {
    setPlayedSeconds(state.playedSeconds)
    setPlayedRatio(state.played)
    if (state.played >= 0.9 && !completeTriggerRef.current && !isCompleted && !data?.currentSession.isCompleted) {
      completeTriggerRef.current = true
      completeMutation.mutate()
    }
  }, [isCompleted, data, completeMutation])

  if (isLoading || !mounted) {
    return (
      <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 16 }}>
        <Loader2 size={36} className="animate-spin" color="var(--color-primary)" />
        <p style={{ color: 'var(--color-text-secondary)', fontSize: '14px' }}>Memuat materi bootcamp...</p>
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 16 }}>
        <p style={{ color: 'var(--color-text-primary)', fontSize: '16px', fontWeight: 600 }}>Sesi tidak ditemukan atau Anda belum terdaftar.</p>
        <Link href={ROUTES.BOOTCAMP_DETAIL(bootcampId)} style={{ color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 600 }}>
          Kembali ke Detail Bootcamp
        </Link>
      </div>
    )
  }

  const { bootcamp, chapters, currentSession, prevSessionId, nextSessionId } = data

  let parsedMaterials: Array<{ name: string; url: string }> = []
  if (currentSession?.materials) {
    if (typeof currentSession.materials === 'string') {
      try {
        parsedMaterials = JSON.parse(currentSession.materials)
      } catch {
        parsedMaterials = []
      }
    } else if (Array.isArray(currentSession.materials)) {
      parsedMaterials = currentSession.materials
    }
  }

  const toggleChapter = (idxStr: string) => {
    setExpandedChapters((prev) => {
      const next = new Set(prev)
      if (next.has(idxStr)) next.delete(idxStr)
      else next.add(idxStr)
      return next
    })
  }

  const formatSchedule = (isoString?: string) => {
    if (!isoString) return '-'
    const d = new Date(isoString)
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d) + ' WIB'
  }

  return (
    <div style={{ height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#f8fafc' }}>
      {/* -- Top Header --------------------------------------- */}
      <header style={{
        background: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        height: 64, padding: '0 24px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0,
        zIndex: 10,
        boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
      }}>
        <Link href={ROUTES.BOOTCAMP_DETAIL(bootcampId)} style={{
          display: 'flex', alignItems: 'center', gap: 12,
          color: '#0f172a', textDecoration: 'none',
          transition: 'all 0.15s',
        }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10, background: '#f1f5f9',
            border: '1px solid #e2e8f0',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#475569', transition: 'all 0.15s',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#e2e8f0'; e.currentTarget.style.color = '#0f172a' }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.color = '#475569' }}
          >
            <ChevronLeft size={18} />
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Bootcamp
            </div>
            <div className="truncate" style={{ maxWidth: 360, fontSize: '15px', fontWeight: 700, color: '#0f172a', lineHeight: 1.2 }}>
              {bootcamp.title}
            </div>
          </div>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: 220 }}>
            <div style={{ flex: 1, height: 7, background: '#e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
              <div style={{ height: '100%', background: 'linear-gradient(90deg, #018556, #FAE653)', width: `${data.progress}%`, transition: 'width 0.5s ease', borderRadius: 4 }} />
            </div>
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
              {data.progress}% Selesai
            </span>
          </div>
          
          {(currentSession.isCompleted || isCompleted) && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '6px 14px', background: '#FAE653',
              border: '1.5px solid #e5cf35',
              color: '#0f172a', borderRadius: 20, fontSize: '12px', fontWeight: 700
            }}>
              Selesai
            </div>
          )}
        </div>
      </header>

      {/* -- Main Layout --------------------------------------- */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        
        {/* Left Side: Video & Content */}
        <div style={{ flex: 1, overflowY: 'auto', background: '#f8fafc' }}>
          <div style={{ maxWidth: 1040, margin: '0 auto', padding: '28px 32px 64px', display: 'flex', flexDirection: 'column', gap: 24 }}>
            
            {/* Celebration Banner when 100% Complete */}
            {data.progress === 100 && (
              <div style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 16,
                padding: '18px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
                flexWrap: 'wrap',
                boxShadow: '0 1px 3px rgba(0,0,0,0.03), 0 6px 16px rgba(0,0,0,0.02)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: '#018556',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ffffff',
                    flexShrink: 0,
                  }}>
                    <Award size={22} color="#ffffff" strokeWidth={2.2} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', margin: '0 0 3px', letterSpacing: '-0.01em' }}>
                      Selamat! Anda Telah Menyelesaikan Bootcamp Ini 🎉
                    </h3>
                    <p style={{ fontSize: '13px', color: '#64748b', margin: 0, lineHeight: 1.5 }}>
                      Sertifikat kelulusan Anda sudah resmi diterbitkan oleh Metro Institute dan siap diunduh.
                    </p>
                  </div>
                </div>

                <Link href={ROUTES.CERTIFICATES} style={{ textDecoration: 'none' }}>
                  <motion.div
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      padding: '10px 20px',
                      background: 'var(--color-primary)',
                      color: '#ffffff',
                      borderRadius: 'var(--radius-md)',
                      fontWeight: 600,
                      fontSize: '13px',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
                      transition: 'background-color 0.15s ease',
                    }}
                  >
                    <Award size={15} color="#ffffff" /> Klaim & Unduh Sertifikat
                  </motion.div>
                </Link>
              </div>
            )}

            {/* Player / Content Based on Type */}
            {currentSession.type === 'VIDEO' && currentSession.videoUrl ? (
              <div style={{
                width: '100%',
                aspectRatio: '16/9',
                borderRadius: 20,
                overflow: 'hidden',
                background: '#000',
                border: '1px solid rgba(0,0,0,0.08)',
                boxShadow: '0 16px 40px -12px rgba(0,0,0,0.14)',
                position: 'relative'
              }}>
                <CourseVideoPlayer
                  url={currentSession.videoUrl}
                  title={currentSession.title}
                  isCompleted={Boolean(currentSession.isCompleted || isCompleted)}
                  onProgress={handleProgress}
                  onEnded={() => {
                    if (!completeTriggerRef.current && !currentSession.isCompleted && !isCompleted) {
                      completeTriggerRef.current = true
                      completeMutation.mutate()
                    }
                  }}
                />
              </div>
            ) : currentSession.type === 'LIVE' ? (
              <div style={{
                background: '#ffffff',
                borderRadius: 20,
                padding: '24px 28px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                display: 'flex',
                flexDirection: 'column',
                gap: 16
              }}>
                {/* Header: Badges & Live Join CTA */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '5px 12px',
                      borderRadius: 8,
                      background: '#dc2626',
                      color: '#ffffff',
                      fontSize: '12px',
                      fontWeight: 700,
                      letterSpacing: '0.04em',
                    }}>
                      <span style={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: '#ffffff',
                        display: 'inline-block'
                      }} />
                      LIVE SESSION
                    </span>

                    {currentSession.liveScheduledAt && (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: '12.5px',
                        color: '#64748b',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        padding: '5px 12px',
                        borderRadius: 8,
                        fontWeight: 600
                      }}>
                        <Calendar size={13} color="#94a3b8" /> {formatSchedule(currentSession.liveScheduledAt)}
                      </span>
                    )}
                  </div>

                  {/* Actions: Join Live button on header right */}
                  {(currentSession.isLiveEnded || currentSession.attendance?.status === 'ABSENT') ? (
                    <div style={{
                      padding: '7px 16px',
                      background: '#f8fafc',
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      color: '#64748b',
                      fontSize: '12.5px',
                      fontWeight: 600
                    }}>
                      Sesi live telah berakhir
                    </div>
                  ) : currentSession.liveUrl ? (
                    <button
                      type="button"
                      onClick={() => setShowJoinLiveModal(true)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '9px 20px',
                        borderRadius: 10,
                        background: 'var(--color-primary)',
                        color: '#fff',
                        border: 'none',
                        fontWeight: 600,
                        fontSize: '13px',
                        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
                        cursor: 'pointer',
                        position: 'relative',
                        zIndex: 2,
                      }}
                    >
                      <Video size={15} /> Masuk Ruang Sesi Live <ExternalLink size={13} />
                    </button>
                  ) : (
                    <div style={{
                      padding: '6px 14px',
                      background: '#f8fafc',
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      color: '#64748b',
                      fontSize: '12.5px',
                      fontWeight: 500
                    }}>
                      Tautan meeting akan aktif saat jadwal sesi dimulai
                    </div>
                  )}
                </div>

                {/* Status Kehadiran Google Meet Otomatis - Hanya tampil jika terverifikasi Hadir/Izin */}
                {(currentSession.attendance?.status === 'PRESENT' || currentSession.attendance?.status === 'MANUAL' || currentSession.attendance?.status === 'EXCUSED') ? (
                  <div style={{
                    padding: '14px 18px',
                    borderRadius: 12,
                    background: '#FAE653',
                    border: '1.5px solid #e5cf35',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                  }}>
                    <CheckCircle2 size={17} color="#0f172a" />
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                      {currentSession.attendance.status === 'EXCUSED' ? 'Izin kehadiran telah disetujui.' : 'Kehadiran sesi live ini telah terverifikasi.'}
                    </span>
                  </div>
                ) : (currentSession.isLiveEnded || currentSession.attendance?.status === 'ABSENT') ? (
                  <div style={{
                    padding: '14px 18px',
                    borderRadius: 12,
                    background: '#fef2f2',
                    border: '1.5px solid #fecaca',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                  }}>
                    <AlertCircle size={18} color="#dc2626" style={{ flexShrink: 0 }} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#991b1b' }}>
                        Sesi Live Sudah Terlewat — Tidak Hadir
                      </span>
                      <span style={{ fontSize: '12.5px', color: '#b91c1c', lineHeight: 1.4 }}>
                        Jadwal sesi live ini telah berakhir dan Anda tidak tercatat hadir di Google Meet (tidak dihitung hadir pada presensi).
                      </span>
                    </div>
                  </div>
                ) : (
                  <div style={{
                    padding: '12px 16px',
                    borderRadius: 12,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                  }}>
                    <Clock size={16} color="#64748b" style={{ flexShrink: 0 }} />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>
                        Presensi Sesi Live:
                      </span>
                      <span style={{ fontSize: '12.5px', color: '#64748b', lineHeight: 1.4 }}>
                        Kehadiran tercatat otomatis saat Anda mengikuti sesi di Google Meet menggunakan akun terdaftar.
                      </span>
                    </div>
                  </div>
                )}

                {/* Video replay if available */}
                {currentSession.videoUrl && (
                  <div style={{ marginTop: 8, borderTop: '1px solid #e2e8f0', paddingTop: 18 }}>
                    <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', marginBottom: 12 }}>
                      Rekaman Sesi Tersedia
                    </h3>
                    <div style={{ width: '100%', aspectRatio: '16/9', borderRadius: 12, overflow: 'hidden', background: '#000' }}>
                      <CourseVideoPlayer url={currentSession.videoUrl} title={`Rekaman - ${currentSession.title}`} />
                    </div>
                  </div>
                )}
              </div>
            ) : currentSession.type === 'ASSIGNMENT' ? (
              <div style={{
                background: '#ffffff',
                borderRadius: 16,
                padding: '24px 28px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                display: 'flex',
                flexDirection: 'column',
                gap: 18
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '4px 10px',
                      borderRadius: 6,
                      background: 'rgba(245, 158, 11, 0.1)',
                      color: '#d97706',
                      fontSize: '12px',
                      fontWeight: 700,
                      letterSpacing: '0.04em'
                    }}>
                      <FileText size={13} /> TUGAS / PROYEK PRAKTIK
                    </span>
                  </div>
                </div>

                <div style={{
                  padding: '18px 22px',
                  background: '#f8fafc',
                  borderRadius: 12,
                  border: '1px solid #e2e8f0'
                }}>
                  <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', margin: '0 0 6px' }}>Instruksi Tugas:</h4>
                  <div style={{ color: '#475569', fontSize: '14px', lineHeight: 1.6, margin: 0 }}>
                    <MarkdownText content={currentSession.assignmentDescription || currentSession.description || 'Silakan kerjakan tugas sesuai arahan mentor dan kirimkan tautan repository GitHub / Google Drive / Figma Anda di bawah ini.'} />
                  </div>
                </div>

                {/* Submission Form: Link URL & File Upload */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* 1. Tautan Link */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>
                      Tautan Tugas (Google Drive / GitHub / Figma):
                    </label>
                    <input
                      type="url"
                      value={assignmentLink}
                      onChange={(e) => setAssignmentLink(e.target.value)}
                      placeholder="https://github.com/... atau https://figma.com/..."
                      style={{
                        width: '100%', padding: '10px 14px', borderRadius: 10,
                        border: '1px solid #cbd5e1', background: '#fff',
                        fontSize: '13.5px', color: '#0f172a', outline: 'none'
                      }}
                    />
                  </div>

                  {/* 2. Upload File (PDF, ZIP, Gambar, Dokumen) */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>
                      Unggah File Tugas (PDF, ZIP, Gambar, atau Dokumen):
                    </label>
                    <input
                      ref={assignmentFileInputRef}
                      type="file"
                      accept=".pdf,.zip,.rar,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg,.webp,.fig,.py,.sql,.js,.ts"
                      onChange={handleAssignmentFileUpload}
                      style={{ display: 'none' }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => assignmentFileInputRef.current?.click()}
                        disabled={isUploadingAssignmentFile}
                        style={{
                          padding: '9px 16px',
                          borderRadius: 10,
                          border: '1px solid #cbd5e1',
                          background: '#f8fafc',
                          color: '#0f172a',
                          fontSize: '13px',
                          fontWeight: 600,
                          cursor: isUploadingAssignmentFile ? 'not-allowed' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        {isUploadingAssignmentFile ? (
                          <>
                            <Loader2 size={15} className="animate-spin" /> Mengunggah File...
                          </>
                        ) : (
                          <>
                            <Upload size={15} /> Pilih File dari Perangkat
                          </>
                        )}
                      </button>

                      {assignmentFileUrl && (
                        <div style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '7px 12px',
                          borderRadius: 8,
                          background: '#f0fdf4',
                          border: '1px solid #bbf7d0',
                          fontSize: '12.5px',
                          color: '#018556',
                          fontWeight: 600,
                        }}>
                          <FileText size={14} />
                          <a
                            href={assignmentFileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: '#018556', textDecoration: 'underline', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          >
                            {assignmentFileName || 'File Terunggah'}
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setAssignmentFileUrl('')
                              setAssignmentFileName('')
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#64748b',
                              cursor: 'pointer',
                              padding: '0 2px',
                              fontSize: '13px',
                              fontWeight: 700,
                            }}
                            title="Hapus file"
                          >
                            ✕
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Submit Button */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => submitAssignmentMutation.mutate()}
                      disabled={submitAssignmentMutation.isPending || isUploadingAssignmentFile || (!assignmentLink.trim() && !assignmentFileUrl.trim())}
                      style={{
                        padding: '10px 22px', borderRadius: 10, border: 'none',
                        background: 'var(--color-primary)', color: '#fff', fontWeight: 600, fontSize: '13.5px',
                        cursor: (assignmentLink.trim() || assignmentFileUrl.trim()) ? 'pointer' : 'not-allowed',
                        opacity: (assignmentLink.trim() || assignmentFileUrl.trim()) ? 1 : 0.55,
                        display: 'inline-flex', alignItems: 'center', gap: 8,
                        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)'
                      }}
                    >
                      <Upload size={15} /> {submitAssignmentMutation.isPending ? 'Mengirim...' : 'Kumpulkan Tugas'}
                    </motion.button>
                  </div>

                  {currentSession.assignment && (
                    <div style={{
                      marginTop: 4, padding: '14px 16px', borderRadius: 12, background: '#f8fafc', border: '1.5px solid var(--color-primary)', display: 'flex', flexDirection: 'column', gap: 8
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '13px', color: '#0f172a' }}>
                          <CheckCircle2 size={16} color="var(--color-primary)" />
                          <span>
                            <strong>Tugas telah dikumpulkan</strong> pada {new Date(currentSession.assignment.submittedAt || Date.now()).toLocaleDateString('id-ID')}.
                          </span>
                        </div>
                        {currentSession.assignment.score !== undefined && currentSession.assignment.score !== null && (
                          <span style={{ padding: '3px 10px', borderRadius: 6, background: '#018556', color: '#fff', fontSize: '12px', fontWeight: 700 }}>
                            Nilai: {currentSession.assignment.score}/100
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        {currentSession.assignment.linkUrl && (
                          <a
                            href={currentSession.assignment.linkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a', fontSize: '12px', fontWeight: 600, textDecoration: 'none' }}
                          >
                            <ExternalLink size={13} /> Buka Tautan Tugas
                          </a>
                        )}
                        {currentSession.assignment.fileUrl && (
                          <a
                            href={currentSession.assignment.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a', fontSize: '12px', fontWeight: 600, textDecoration: 'none' }}
                          >
                            <FileText size={13} /> Buka File Lampiran
                          </a>
                        )}
                      </div>

                      {currentSession.assignment.feedback && (
                        <div style={{ fontSize: '12.5px', color: '#334155', paddingTop: 6, borderTop: '1px solid #e2e8f0' }}>
                          <strong>Feedback Mentor:</strong> {currentSession.assignment.feedback}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : currentSession.type === 'QUIZ' || (currentSession.quizOptions && (Array.isArray(currentSession.quizOptions) ? currentSession.quizOptions.length > 0 : true)) ? (
              <InteractiveQuiz
                title={currentSession.title}
                quizOptions={currentSession.quizOptions}
                isCompleted={currentSession.isCompleted || isCompleted}
                onComplete={() => completeMutation.mutate()}
              />
            ) : null}

            {/* Session Info Header & Quick Actions */}
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              background: '#ffffff',
              padding: '24px 28px',
              borderRadius: 20,
              border: '1px solid #e2e8f0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                    <span style={{
                      padding: '4px 10px', borderRadius: 8, background: '#ffffff', border: '1px solid #e2e8f0', color: 'var(--color-primary)', fontSize: '12px', fontWeight: 700, letterSpacing: '0.02em' }}>
                      Sesi {currentSession.orderIndex || 1}
                    </span>

                    {currentSession.videoDuration && (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '4px 10px',
                        borderRadius: 8,
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                        fontWeight: 600,
                        color: '#64748b'
                      }}>
                        <Clock size={12} /> {formatDuration(currentSession.videoDuration)}
                      </span>
                    )}

                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '4px 10px',
                      borderRadius: 8,
                      background: '#FAE653',
                      border: 'none',
                      fontSize: '12px',
                      fontWeight: 800,
                      color: '#018556'
                    }}>
                      <Zap size={12} fill="#018556" color="#018556" /> +{currentSession.xpReward > 0 ? currentSession.xpReward : 10} XP
                    </span>
                  </div>

                  <h1 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--color-text-primary)', margin: 0, letterSpacing: '-0.01em' }}>
                    {currentSession.title}
                  </h1>
                </div>

                {/* Right: Actions (Nav Prev/Next + Complete) */}
                {(() => {
                  const isLiveVerified = currentSession.type === 'LIVE' && Boolean(
                    currentSession.attendance && (
                      currentSession.attendance.status === 'PRESENT' ||
                      currentSession.attendance.status === 'MANUAL' ||
                      currentSession.attendance.status === 'EXCUSED'
                    )
                  )
                  const isSessionCompleted = Boolean(currentSession.isCompleted || isCompleted || isLiveVerified)

                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      {prevSessionId && (
                        <Link
                          href={ROUTES.LEARN_BOOTCAMP_SESSION(bootcampId, prevSessionId)}
                          style={{ textDecoration: 'none' }}
                        >
                          <motion.div
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            style={{
                              padding: '9px 16px',
                              borderRadius: 10,
                              background: '#ffffff',
                              border: '1px solid #cbd5e1',
                              color: '#0f172a',
                              fontSize: '13px',
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              cursor: 'pointer',
                              boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
                              transition: 'border-color 0.15s ease'
                            }}
                          >
                            <ChevronLeft size={16} /> Sebelumnya
                          </motion.div>
                        </Link>
                      )}

                      {nextSessionId && (
                        (isSessionCompleted || (currentSession.type === 'LIVE' && (currentSession.isLiveEnded || currentSession.attendance?.status === 'ABSENT'))) ? (
                          <Link
                            href={ROUTES.LEARN_BOOTCAMP_SESSION(bootcampId, nextSessionId)}
                            style={{ textDecoration: 'none' }}
                          >
                            <motion.div
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              style={{
                                padding: '9px 16px',
                                borderRadius: 10,
                                background: 'var(--color-primary)',
                                border: '1px solid var(--color-primary)',
                                color: '#ffffff',
                                fontSize: '13px',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                cursor: 'pointer',
                                boxShadow: '0 1px 2px rgba(0, 0, 0, 0.08)',
                                transition: 'border-color 0.15s ease'
                              }}
                            >
                              Selanjutnya <ChevronRight size={16} />
                            </motion.div>
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (currentSession.type === 'VIDEO') {
                                toast.info(`Tonton video minimal 90% untuk melanjutkan (saat ini ${Math.round(playedRatio * 100)}%).`)
                              } else if (currentSession.type === 'LIVE') {
                                toast.info('Sesi ini adalah Live Session. Kehadiran akan tercatat otomatis saat Anda mengikuti sesi di Google Meet.')
                              } else if (parsedMaterials.length > 0 && !hasDownloaded) {
                                toast.info('Unduh dokumen materi terlebih dahulu untuk melanjutkan.')
                              } else if (currentSession.type === 'QUIZ') {
                                toast.info('Selesaikan kuis dengan nilai minimal 80% untuk melanjutkan.')
                              } else if (currentSession.type === 'ASSIGNMENT' && !currentSession.assignment?.submittedAt) {
                                toast.info('Kumpulkan tugas terlebih dahulu untuk melanjutkan.')
                              } else {
                                toast.info('Selesaikan sesi ini terlebih dahulu untuk melanjutkan.')
                              }
                            }}
                            style={{
                              padding: '9px 16px',
                              borderRadius: 10,
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              color: '#94a3b8',
                              fontSize: '13px',
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              cursor: 'not-allowed',
                              opacity: 0.75,
                            }}
                            title="Selesaikan sesi ini terlebih dahulu"
                          >
                            Selanjutnya <Lock size={13} />
                          </button>
                        )
                      )}

                      {/* Status / Tombol Selesai Terbuka Sesuai Syarat */}
                      {isSessionCompleted ? null : currentSession.type === 'LIVE' ? (
                        <button
                          type="button"
                          disabled
                          onClick={() => {
                            toast.info('Presensi sesi live ini otomatis tercatat saat Anda mengikuti sesi di Google Meet.')
                          }}
                          title="Presensi otomatis via Google Meet"
                          style={{
                            padding: '9px 18px',
                            background: '#f8fafc',
                            color: '#94a3b8',
                            border: '1px solid #e2e8f0',
                            borderRadius: 10,
                            fontWeight: 600,
                            fontSize: '13px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            cursor: 'not-allowed',
                            opacity: 0.8
                          }}
                        >
                          <Lock size={14} /> Presensi Otomatis via Meet
                        </button>
                      ) : currentSession.type === 'VIDEO' ? (
                        playedRatio >= 0.9 ? (
                          <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => completeMutation.mutate()}
                            disabled={completeMutation.isPending}
                            style={{
                              padding: '9px 18px',
                              background: 'var(--color-primary)',
                              color: '#fff',
                              border: 'none',
                              borderRadius: 10,
                              fontWeight: 600,
                              fontSize: '13px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              cursor: 'pointer',
                              boxShadow: '0 2px 8px rgba(16, 185, 129, 0.25)'
                            }}
                          >
                            {completeMutation.isPending ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : (
                              <>
                                <CheckCircle2 size={16} /> Tandai Selesai
                              </>
                            )}
                          </motion.button>
                        ) : (
                          <button
                            disabled
                            title="Tonton video hingga minimal 90% untuk membuka tombol selesai"
                            style={{
                              padding: '9px 18px',
                              background: '#f8fafc',
                              color: '#94a3b8',
                              border: '1px solid #e2e8f0',
                              borderRadius: 10,
                              fontWeight: 600,
                              fontSize: '13px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              cursor: 'not-allowed',
                              opacity: 0.8
                            }}
                          >
                            <Lock size={14} /> Tonton min. 90% ({Math.min(99, Math.round(playedRatio * 100))}%)
                          </button>
                        )
                      ) : currentSession.type === 'MATERIAL' ? (
                        isAlreadyDone ? (
                          <div
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '9px 18px',
                              borderRadius: 10,
                              background: '#FAE653',
                              color: '#0f172a',
                              border: '1.5px solid #e5cf35',
                              fontWeight: 700,
                              fontSize: '13px'
                            }}
                          >
                            <CheckCircle2 size={16} color="#0f172a" /> Selesai
                          </div>
                        ) : (
                          <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => completeMutation.mutate()}
                            disabled={completeMutation.isPending}
                            style={{
                              padding: '9px 18px',
                              background: 'var(--color-primary)',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: 10,
                              fontWeight: 700,
                              fontSize: '13px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              cursor: 'pointer',
                              boxShadow: '0 2px 8px rgba(1, 133, 86, 0.25)'
                            }}
                          >
                            {completeMutation.isPending ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : (
                              <>
                                <CheckCircle2 size={16} /> Selesaikan Modul
                              </>
                            )}
                          </motion.button>
                        )
                      ) : currentSession.type === 'QUIZ' ? (
                        <div
                          style={{
                            fontSize: '12.5px',
                            fontWeight: 600,
                            color: '#018556', background: '#ffffff', border: '1px solid #e2e8f0',
                            padding: '7px 14px',
                            borderRadius: 10,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6
                          }}
                        >
                          <HelpCircle size={14} /> Min. Benar 80% untuk Lulus
                        </div>
                      ) : currentSession.type === 'ASSIGNMENT' ? (
                        currentSession.assignment?.submittedAt ? (
                          <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => completeMutation.mutate()}
                            disabled={completeMutation.isPending}
                            style={{
                              padding: '9px 18px',
                              background: 'var(--color-primary)',
                              color: '#fff',
                              border: 'none',
                              borderRadius: 10,
                              fontWeight: 600,
                              fontSize: '13px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              cursor: 'pointer',
                              boxShadow: '0 2px 8px rgba(16, 185, 129, 0.25)'
                            }}
                          >
                            {completeMutation.isPending ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : (
                              <>
                                <CheckCircle2 size={16} /> Tandai Selesai
                              </>
                            )}
                          </motion.button>
                        ) : (
                          <button
                            disabled
                            title="Kumpulkan tugas terlebih dahulu untuk menyelesaikan sesi ini"
                            style={{
                              padding: '9px 18px',
                              background: '#f8fafc',
                              color: '#94a3b8',
                              border: '1px solid #e2e8f0',
                              borderRadius: 10,
                              fontWeight: 600,
                              fontSize: '13px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              cursor: 'not-allowed',
                              opacity: 0.8
                            }}
                          >
                            <Lock size={14} /> Kumpulkan Tugas Dahulu
                          </button>
                        )
                      ) : (
                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => completeMutation.mutate()}
                          disabled={completeMutation.isPending}
                          style={{
                            padding: '9px 18px',
                            background: 'var(--color-primary)',
                            color: '#fff',
                            border: 'none',
                            borderRadius: 10,
                            fontWeight: 600,
                            fontSize: '13px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            cursor: 'pointer',
                            boxShadow: '0 2px 8px rgba(16, 185, 129, 0.25)'
                          }}
                        >
                          {completeMutation.isPending ? (
                            <Loader2 size={16} className="animate-spin" />
                          ) : (
                            <>
                              <CheckCircle2 size={16} /> Tandai Selesai
                            </>
                          )}
                        </motion.button>
                      )}
                    </div>
                  )
                })()}
              </div>
            </div>

            {/* CardTabs */}
            <CardTabs
              items={[
                { id: 'overview', label: currentSession.type === 'MATERIAL' ? 'Materi' : 'Ringkasan', icon: BookOpen },
                { id: 'notes', label: 'Catatan', icon: StickyNote },
                { id: 'qna', label: 'Tanya Jawab', icon: MessageSquare },
              ]}
              activeId={activeTab}
              onChange={(id) => setActiveTab(id as typeof activeTab)}
            >
              <div style={{ minHeight: 280 }}>
                {activeTab === 'overview' && (
                  currentSession.type === 'MATERIAL' ? (
                    <div className="animate-fade-in">
                      {currentSession.description ? (
                        <div style={{
                          background: '#f8fafc',
                          padding: '24px 28px',
                          borderRadius: 14,
                          border: '1px solid #e2e8f0',
                          boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.02)'
                        }}>
                          <MarkdownText content={currentSession.description} />
                        </div>
                      ) : (
                        <div style={{
                          background: '#f8fafc',
                          padding: '24px',
                          borderRadius: 14,
                          border: '1px solid #e2e8f0',
                          textAlign: 'center',
                          color: '#64748b',
                          fontSize: '14px',
                          lineHeight: 1.6
                        }}>
                          <BookOpen size={28} style={{ margin: '0 auto 10px', color: '#94a3b8' }} />
                          <p style={{ fontWeight: 600, color: '#334155', margin: '0 0 4px' }}>Modul Bacaan Siap Dipelajari</p>
                          <p style={{ margin: 0, fontSize: '13px' }}>Belum ada isi materi yang ditambahkan untuk modul ini.</p>
                        </div>
                      )}

                      {/* Tombol Penyelesaian Sesi Langsung di Bawah Artikel */}
                      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
                        {isAlreadyDone ? (
                          <div
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 8,
                              padding: '10px 22px',
                              borderRadius: 'var(--radius-md)',
                              background: '#FAE653',
                              color: '#0f172a',
                              border: '1.5px solid #e5cf35',
                              fontWeight: 700,
                              fontSize: '13.5px',
                            }}
                          >
                            <CheckCircle2 size={16} color="#0f172a" /> Selesai
                          </div>
                        ) : (
                          <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => completeMutation.mutate()}
                            disabled={completeMutation.isPending}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '10px 22px',
                              borderRadius: 'var(--radius-md)',
                              background: '#018556',
                              color: '#ffffff',
                              border: 'none',
                              fontWeight: 700,
                              fontSize: '13.5px',
                              cursor: 'pointer',
                              boxShadow: '0 2px 8px rgba(1, 133, 86, 0.25)',
                            }}
                          >
                            {completeMutation.isPending ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : (
                              'Selesaikan Modul'
                            )}
                          </motion.button>
                        )}
                      </div>

                      {/* Tautan Referensi Tambahan jika ada */}
                      {parsedMaterials.length > 0 && (
                        <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px dashed #e2e8f0', display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Tautan Referensi Tambahan (Opsional)
                          </div>
                          {parsedMaterials.map((mat: any, idx: number) => {
                            const displayName = mat.name && mat.name !== 'Materi' ? mat.name : (currentSession.title ? `Dokumen Referensi - ${currentSession.title}` : `Referensi ${idx + 1}`)
                            return (
                              <a
                                key={idx}
                                href={mat.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 12,
                                  padding: '10px 14px',
                                  border: '1px solid #e2e8f0',
                                  borderRadius: 10,
                                  textDecoration: 'none',
                                  background: '#f8fafc',
                                  transition: 'all 0.15s ease',
                                  cursor: 'pointer'
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.borderColor = 'var(--color-primary)';
                                  e.currentTarget.style.background = '#ffffff';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.borderColor = '#e2e8f0';
                                  e.currentTarget.style.background = '#f8fafc';
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                                  <FileText size={16} color="var(--color-primary)" />
                                  <span style={{
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    color: '#334155',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap'
                                  }}>
                                    {displayName}
                                  </span>
                                </div>
                                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-primary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  Buka Referensi <ExternalLink size={12} />
                                </span>
                              </a>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="animate-fade-in">
                      <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a', marginBottom: 12 }}>
                        Tentang Sesi Ini
                      </h3>
                      <div style={{ color: '#475569', lineHeight: 1.75, fontSize: '14.5px', margin: 0 }}>
                        <MarkdownText content={currentSession.assignmentDescription || currentSession.description || 'Sesi ini akan membahas materi bootcamp secara intensif sesuai kurikulum yang telah disusun.'} />
                      </div>
                    </div>
                  )
                )}

                {activeTab === 'notes' && (
                  <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                    <div style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
                      <input
                        value={note} onChange={(e) => setNote(e.target.value)}
                        placeholder="Tulis catatan penting dari sesi ini..."
                        style={{
                          flex: 1, padding: '12px 18px', borderRadius: 10,
                          border: '1px solid #e2e8f0', background: '#f8fafc',
                          fontSize: '14px', color: '#0f172a', outline: 'none'
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && addNoteMutation.mutate()}
                      />
                      <button
                        onClick={() => addNoteMutation.mutate()} disabled={addNoteMutation.isPending || !note.trim()}
                        style={{
                          padding: '0 20px', borderRadius: 10, border: 'none',
                          background: 'var(--color-primary)', color: '#fff', fontWeight: 600, fontSize: '13px',
                          cursor: note.trim() ? 'pointer' : 'not-allowed', opacity: note.trim() ? 1 : 0.6,
                          display: 'flex', alignItems: 'center', gap: 6
                        }}
                      >
                        <Plus size={16} /> Simpan
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {(notes as Array<{ id: string; content: string; timestamp: number }>).map((n) => (
                        <div key={n.id} style={{
                          padding: '14px 18px', border: '1px solid #e2e8f0',
                          borderRadius: 12, background: '#f8fafc', display: 'flex', alignItems: 'flex-start', gap: 14
                        }}>
                          <div style={{
                            padding: '3px 8px', background: '#f8fafc', border: '1px solid #e2e8f0', color: 'var(--color-primary)', borderRadius: 6, fontSize: '11px', fontWeight: 700, fontFamily: 'monospace'
                          }}>
                            {formatDuration(n.timestamp)}
                          </div>
                          <p style={{ flex: 1, margin: 0, color: '#334155', fontSize: '14px', lineHeight: 1.5 }}>{n.content}</p>
                        </div>
                      ))}
                      {notes.length === 0 && (
                        <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
                          <StickyNote size={40} opacity={0.3} style={{ margin: '0 auto 12px' }} />
                          <p style={{ fontSize: '14px', margin: 0 }}>Belum ada catatan untuk sesi ini.</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'qna' && (
                  <div className="animate-fade-in">
                    <div style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
                      <input
                        value={qnaMessage} onChange={(e) => setQnaMessage(e.target.value)}
                        placeholder="Tanyakan sesuatu tentang materi ini ke mentor..."
                        style={{
                          flex: 1, padding: '12px 18px', borderRadius: 10,
                          border: '1px solid #e2e8f0', background: '#f8fafc',
                          fontSize: '14px', color: '#0f172a', outline: 'none'
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && addQnaMutation.mutate()}
                      />
                      <button
                        onClick={() => addQnaMutation.mutate()} disabled={addQnaMutation.isPending || !qnaMessage.trim()}
                        style={{
                          padding: '0 20px', borderRadius: 10, border: 'none',
                          background: 'var(--color-primary)', color: '#fff', fontWeight: 600, fontSize: '13px',
                          cursor: qnaMessage.trim() ? 'pointer' : 'not-allowed', opacity: qnaMessage.trim() ? 1 : 0.6,
                          display: 'flex', alignItems: 'center', gap: 6
                        }}
                      >
                        <Send size={16} /> Kirim
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {(qnaMessages as Array<{ id: string; content: string; user: { name: string }; createdAt: string }>).map((msg) => (
                        <div key={msg.id} style={{ padding: '16px 20px', border: '1px solid #e2e8f0', borderRadius: 14, background: '#f8fafc' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                            <div style={{
                              width: 32, height: 32, borderRadius: '50%', background: '#e2e8f0',
                              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 700, color: '#334155'
                            }}>
                              {msg.user?.name ? msg.user.name[0] : 'U'}
                            </div>
                            <div>
                              <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>{msg.user?.name || 'Peserta'}</div>
                              <div style={{ fontSize: '11px', color: '#94a3b8' }}>{new Date(msg.createdAt).toLocaleString('id-ID')}</div>
                            </div>
                          </div>
                          <p style={{ fontSize: '14px', color: '#334155', lineHeight: 1.6, margin: 0 }}>{msg.content}</p>
                        </div>
                      ))}
                      {qnaMessages.length === 0 && (
                        <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
                          <MessageSquare size={40} opacity={0.3} style={{ margin: '0 auto 12px' }} />
                          <p style={{ fontSize: '14px', margin: 0 }}>Jadilah yang pertama bertanya di sesi ini!</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </CardTabs>
          </div>
        </div>

        {/* Right Side: Curriculum Sidebar */}
        <div style={{
          width: 360,
          background: '#fff',
          borderLeft: '1px solid var(--color-border)',
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
          boxShadow: '-4px 0 24px rgba(0,0,0,0.02)',
          zIndex: 10
        }}>
          {/* Header */}
          <div style={{ padding: '24px', borderBottom: '1px solid var(--color-border-subtle)', flexShrink: 0 }}>
            <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--color-text-primary)' }}>Kurikulum Bootcamp</h3>
            <div style={{ marginTop: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: '13px', color: 'var(--color-text-secondary)', fontWeight: 500 }}>Progres Belajar</span>
                <span style={{ fontSize: '13px', color: 'var(--color-primary)', fontWeight: 700 }}>{data.progress}%</span>
              </div>
              <div style={{ height: 6, background: 'var(--color-bg)', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{ height: '100%', background: 'linear-gradient(90deg, #018556, #FAE653)', width: `${data.progress}%`, transition: 'width 0.5s ease' }} />
              </div>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '16px 0' }}>
            {chapters.map((chapter, idx) => {
              const isOpen = expandedChapters.has(String(idx))
              const completedCount = chapter.sessions.filter((s) => s.isCompleted).length
              return (
                <div key={chapter.id} style={{ marginBottom: 8 }}>
                  <button
                    onClick={() => toggleChapter(String(idx))}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '16px 24px', background: 'transparent', border: 'none', cursor: 'pointer',
                      transition: 'background 0.2s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--color-bg)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <div style={{ textAlign: 'left', flex: 1, paddingRight: 16 }}>
                      <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--color-text-primary)', marginBottom: 4 }}>
                        {chapter.title}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--color-text-tertiary)', fontWeight: 500 }}>
                        {completedCount}/{chapter.sessions.length} Sesi Selesai
                      </div>
                    </div>
                    <div style={{
                      width: 28, height: 28, borderRadius: '50%', background: 'var(--color-bg)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                    }}>
                      <ChevronDown size={16} color="var(--color-text-secondary)"
                        style={{ transform: isOpen ? 'rotate(-180deg)' : 'rotate(0deg)', transition: 'transform 0.3s' }} />
                    </div>
                  </button>
                  
                  <div
                    style={{
                      display: 'grid',
                      transition: 'all 400ms cubic-bezier(0.4, 0, 0.2, 1)',
                      gridTemplateRows: isOpen ? '1fr' : '0fr',
                      opacity: isOpen ? 1 : 0,
                    }}
                  >
                    <div style={{ overflow: 'hidden' }}>
                      <div style={{ padding: '8px 16px' }}>
                        {chapter.sessions.map((sess, sIdx) => {
                          const isActive = sess.id === sessionId
                          const unlockInfo = sessionUnlockMap?.[sess.id]
                          const isUnlocked = unlockInfo ? unlockInfo.isUnlocked : true

                          const content = (
                            <div
                              key={sess.id}
                              style={{
                                display: 'flex', alignItems: 'flex-start', gap: 12,
                                padding: '12px 16px',
                                background: isActive ? '#ffffff' : 'transparent', borderRadius: 12, marginBottom: 4, border: isActive ? '1.5px solid var(--color-primary)' : '1px solid transparent', boxShadow: isActive ? '0 2px 6px rgba(0, 0, 0, 0.04)' : 'none', transition: 'all 0.2s',
                                opacity: isUnlocked ? 1 : 0.55,
                                cursor: isUnlocked ? 'pointer' : 'not-allowed',
                              }}
                              onClick={(e) => {
                                if (!isUnlocked) {
                                  e.preventDefault()
                                  if (unlockInfo?.lockedReason === 'NOT_STARTED') {
                                    toast.info(`Sesi ini baru dibuka pada jadwal ${sess.liveScheduledAt ? formatDate(sess.liveScheduledAt) : 'sesi'}.`)
                                  } else if (unlockInfo?.lockedReason === 'WAITING_LIVE_END') {
                                    toast.info('Kuis & tugas otomatis terbuka setelah Sesi Live Google Meet selesai.')
                                  } else {
                                    toast.info('Selesaikan sesi sebelumnya terlebih dahulu untuk membuka sesi ini.')
                                  }
                                }
                              }}
                              onMouseEnter={(e) => { if (!isActive && isUnlocked) e.currentTarget.style.background = '#f8fafc' }}
                              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent' }}
                            >
                              <div style={{ marginTop: 2 }}>
                                {!isUnlocked ? (
                                  <Lock size={17} color="#94a3b8" />
                                ) : sess.isCompleted ? (
                                  <CheckCircle2 size={18} color="var(--color-primary)" />
                                ) : sess.type === 'LIVE' ? (
                                  <Video size={18} color={isActive ? 'var(--color-primary)' : '#cbd5e1'} />
                                ) : sess.type === 'QUIZ' ? (
                                  <HelpCircle size={18} color={isActive ? 'var(--color-primary)' : '#cbd5e1'} />
                                ) : sess.type === 'ASSIGNMENT' ? (
                                  <FileEdit size={18} color={isActive ? 'var(--color-primary)' : '#cbd5e1'} />
                                ) : (
                                  <PlayCircle size={18} color={isActive ? 'var(--color-primary)' : '#cbd5e1'} />
                                )}
                              </div>
                              <div style={{ flex: 1 }}>
                                <div style={{
                                  fontSize: '13px', fontWeight: isActive ? 700 : 500,
                                  color: isActive ? 'var(--color-primary)' : isUnlocked ? 'var(--color-text-secondary)' : '#94a3b8',
                                  lineHeight: 1.4, marginBottom: 4
                                }}>
                                  {sIdx + 1}. {sess.title}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '11px', color: 'var(--color-text-tertiary)' }}>
                                  <span style={{ textTransform: 'capitalize' }}>{sess.type.toLowerCase()}</span>
                                  {sess.videoDuration && (
                                    <>
                                      <span>•</span>
                                      <span>{formatDuration(sess.videoDuration)}</span>
                                    </>
                                  )}
                                  {!isUnlocked && (
                                    <>
                                      <span>•</span>
                                      <span style={{ color: '#94a3b8', fontWeight: 600 }}>Terkunci</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          )

                          return isUnlocked ? (
                            <Link key={sess.id} href={ROUTES.LEARN_BOOTCAMP_SESSION(bootcampId, sess.id)} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
                              {content}
                            </Link>
                          ) : (
                            content
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <LiveJoinConfirmModal
        isOpen={showJoinLiveModal}
        onClose={() => setShowJoinLiveModal(false)}
        meetingUrl={currentSession?.liveUrl}
        sessionTitle={currentSession?.title}
      />
    </div>
  )
}

function InteractiveQuiz({
  title,
  quizOptions,
  onComplete,
  isCompleted,
}: {
  title: string
  quizOptions: any
  onComplete: () => void
  isCompleted: boolean
}) {
  const [currentQIdx, setCurrentQIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [showResult, setShowResult] = useState(false)
  const [score, setScore] = useState(0)
  const [isStarted, setIsStarted] = useState(false)

  // Normalize quiz questions safely
  const questions: QuizQuestion[] = useMemo(() => {
    let raw = quizOptions
    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw)
      } catch {
        raw = []
      }
    }
    if (!Array.isArray(raw)) return []

    return raw
      .map((q: any, idx: number) => {
        if (q && q.question && Array.isArray(q.options)) {
          return {
            id: q.id || `q-${idx}`,
            question: q.question,
            explanation: q.explanation || '',
            options: q.options.map((opt: any, oIdx: number) => ({
              id: opt.id || String.fromCharCode(65 + oIdx),
              text: opt.text || '',
              isCorrect: !!opt.isCorrect,
            })),
          }
        }
        return null
      })
      .filter(Boolean) as QuizQuestion[]
  }, [quizOptions])

  useEffect(() => {
    setCurrentQIdx(0)
    setAnswers({})
    setShowResult(false)
    setIsStarted(false)
  }, [quizOptions])

  const totalQ = questions.length
  const currentQ = questions[currentQIdx]
  const answeredCount = Object.keys(answers).length

  const handleSubmit = () => {
    let correct = 0
    questions.forEach((q) => {
      const correctOpt = q.options.find((o) => o.isCorrect)
      if (correctOpt && answers[q.id] === correctOpt.id) {
        correct++
      }
    })
    const calculatedScore = totalQ > 0 ? Math.round((correct / totalQ) * 100) : 100
    setScore(calculatedScore)
    setShowResult(true)
    if (calculatedScore >= 80) {
      if (!isCompleted) {
        onComplete()
      }
    } else {
      toast.error(`Nilai Anda ${calculatedScore}%. Minimal benar 80% untuk lulus sesi kuis ini. Silakan ulangi kuis.`)
    }
  }

  // 1. Empty state if no questions
  if (totalQ === 0) {
    return (
      <div
        className="animate-fade-in"
        style={{
          background: '#ffffff',
          borderRadius: 16,
          padding: '40px 24px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
        }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: 'var(--color-primary)', boxShadow: '0 2px 8px rgba(1, 133, 86, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 14,
          }}
        >
          <HelpCircle size={24} color="#ffffff" strokeWidth={1.8} />
        </div>
        <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', marginBottom: 4, letterSpacing: '-0.01em' }}>
          Kuis: {title}
        </h2>
        <p style={{ color: '#64748b', fontSize: '14px', maxWidth: 420, textAlign: 'center', margin: 0 }}>
          Belum ada pertanyaan yang disediakan untuk kuis ini.
        </p>
      </div>
    )
  }

  // 2. Result state
  if (showResult) {
    const isPassed = score >= 80
    return (
      <div
        className="animate-fade-in"
        style={{
          background: '#ffffff',
          borderRadius: 16,
          border: '1px solid #e2e8f0',
          padding: '44px 32px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
        }}
      >
        {/* Score Ring */}
        <div
          style={{
            width: 110,
            height: 110,
            borderRadius: '50%',
            background: `conic-gradient(var(--color-primary) ${score * 3.6}deg, #e2e8f0 0deg)`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 18,
          }}
        >
          <div
            style={{
              width: 88,
              height: 88,
              borderRadius: '50%',
              background: '#ffffff',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span style={{ fontSize: '24px', fontWeight: 800, color: 'var(--color-primary)' }}>
              {score}%
            </span>
            <span style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase' }}>
              Skor
            </span>
          </div>
        </div>

        <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>
          {isPassed ? 'Kuis Berhasil Diselesaikan! 🎉' : 'Nilai Belum Mencapai Batas Minimal (80%)'}
        </h2>
        <p style={{ color: '#64748b', fontSize: '14px', maxWidth: 460, lineHeight: 1.6, marginBottom: 24, margin: '0 auto 24px' }}>
          {isPassed
            ? `Selamat! Anda berhasil memperoleh skor ${score}% (lulus syarat minimal 80%). Sesi ini telah ditandai selesai dan Anda dapat melanjutkan.`
            : `Skor Anda saat ini ${score}%. Sesuai aturan, Anda wajib menjawab minimal 80% soal dengan benar untuk menyelesaikan sesi kuis ini dan melanjutkan ke materi berikutnya.`}
        </p>

        {/* Riwayat Jawaban & Pembahasan */}
        <div style={{ width: '100%', maxWidth: 640, marginTop: 8, marginBottom: 24, textAlign: 'left' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>📋</span> Riwayat Jawaban & Pembahasan:
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {questions.map((q, qIndex) => {
              const selectedOptId = answers[q.id]
              const correctOpt = q.options.find((o) => o.isCorrect)
              const isQCorrect = selectedOptId && correctOpt && selectedOptId === correctOpt.id
              const selectedOpt = q.options.find((o) => o.id === selectedOptId)

              return (
                <div
                  key={q.id}
                  style={{
                    padding: '16px',
                    borderRadius: 12,
                    background: isQCorrect ? '#f0fdf4' : '#fffbeb',
                    border: `1px solid ${isQCorrect ? '#bbf7d0' : '#fde68a'}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                    <h4 style={{ fontSize: '13.5px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                      {qIndex + 1}. {q.question}
                    </h4>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 6,
                        fontSize: '11px',
                        fontWeight: 700,
                        background: isQCorrect ? '#dcfce7' : '#fee2e2',
                        color: isQCorrect ? '#166534' : '#991b1b',
                        flexShrink: 0,
                      }}
                    >
                      {isQCorrect ? 'BENAR' : 'SALAH'}
                    </span>
                  </div>

                  <div style={{ fontSize: '12.5px', color: '#475569', marginBottom: 6 }}>
                    <strong>Pilihan Anda:</strong> {selectedOpt ? selectedOpt.text : 'Tidak dijawab'}{' '}
                    {isQCorrect ? '✅' : '❌'}
                  </div>

                  {!isQCorrect && correctOpt && (
                    <div style={{ fontSize: '12.5px', color: '#166534', marginBottom: 8 }}>
                      <strong>Kunci Jawaban:</strong> {correctOpt.text} ✅
                    </div>
                  )}

                  <div
                    style={{
                      marginTop: 8,
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      fontSize: '12.5px',
                      color: '#334155',
                      lineHeight: 1.5,
                    }}
                  >
                    <span style={{ fontWeight: 700, color: '#0f172a' }}>💡 Pembahasan: </span>
                    {q.explanation && q.explanation.trim()
                      ? q.explanation
                      : correctOpt
                      ? `Jawaban yang benar adalah "${correctOpt.text}".`
                      : 'Pelajari materi kembali untuk memahami topik ini.'}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          {isPassed && (
            <Link
              href={ROUTES.CERTIFICATES}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '11px 24px',
                borderRadius: 8,
                background: 'var(--color-primary)',
                color: '#ffffff',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '13.5px',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)',
                transition: 'all 0.15s ease',
              }}
            >
              <Award size={16} /> Klaim & Lihat Sertifikat
            </Link>
          )}

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              setShowResult(false)
              setCurrentQIdx(0)
              setAnswers({})
              setIsStarted(false)
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '11px 20px',
              borderRadius: 8,
              border: '1px solid #e2e8f0',
              background: '#f8fafc',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '13px',
              color: '#475569',
              transition: 'all 0.15s ease',
            }}
          >
            <RotateCcw size={14} strokeWidth={2} /> Coba Lagi Kuis
          </motion.button>
        </div>
      </div>
    )
  }

  // 3. Start Screen state (!isStarted)
  if (!isStarted) {
    return (
      <div
        className="animate-fade-in"
        style={{
          background: '#ffffff',
          borderRadius: 16,
          border: '1px solid #e2e8f0',
          padding: '40px 24px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: 'var(--color-primary)', boxShadow: '0 2px 8px rgba(1, 133, 86, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 16,
            color: 'var(--color-primary)',
          }}
        >
          <HelpCircle size={24} strokeWidth={1.8} />
        </div>

        <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginBottom: 6, letterSpacing: '-0.01em' }}>
          Siap untuk Mulai Kuis?
        </h2>
        <p style={{ color: '#64748b', fontSize: '14px', maxWidth: 440, lineHeight: 1.6, margin: '0 auto 16px' }}>
          Kuis ini terdiri dari <strong style={{ color: '#0f172a' }}>{totalQ} pertanyaan</strong>. Pastikan Anda sudah memahami materi sesi ini sebelum memulai.
        </p>

        {isCompleted && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 12px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              color: '#475569',
              borderRadius: 8,
              fontSize: '12.5px',
              fontWeight: 600,
              marginBottom: 20,
            }}
          >
            <CheckCircle2 size={14} color="var(--color-primary)" strokeWidth={2} /> Kuis Sudah Pernah Dikerjakan
          </div>
        )}

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setIsStarted(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: '12px 28px',
            background: 'var(--color-primary)',
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            fontWeight: 700,
            fontSize: '14px',
            cursor: 'pointer',
          }}
        >
          <PlayCircle size={16} strokeWidth={2} />
          {isCompleted ? 'Kerjakan Ulang Kuis' : 'Mulai Kuis'}
        </motion.button>
      </div>
    )
  }

  // 4. Questions state - Clean layout
  return (
    <div
      className="animate-fade-in"
      style={{
        background: '#ffffff',
        borderRadius: 16,
        border: '1px solid #e2e8f0',
        padding: '32px 32px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
      }}
    >
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        {/* Header Question counter & Answered */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                padding: '3px 9px',
                borderRadius: 6,
                background: '#ffffff', border: '1px solid #e2e8f0',
                color: 'var(--color-primary)',
                fontSize: '12px',
                fontWeight: 700,
              }}
            >
              Pertanyaan {currentQIdx + 1}
            </span>
            <span style={{ fontSize: '13px', color: '#64748b' }}>dari {totalQ}</span>
          </div>

          <div style={{ fontSize: '13px', fontWeight: 600, color: '#64748b' }}>
            <span style={{ color: 'var(--color-primary)', fontWeight: 700 }}>{answeredCount}</span>/{totalQ} Terjawab
          </div>
        </div>

        {/* Progress Bar */}
        <div
          style={{
            height: 5,
            background: '#f1f5f9',
            borderRadius: 3,
            marginBottom: 24,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              background: 'linear-gradient(90deg, #018556, #FAE653)',
              width: `${(answeredCount / totalQ) * 100}%`,
              transition: 'width 0.3s ease',
              borderRadius: 3,
            }}
          />
        </div>

        {/* Question Prompt */}
        <div
          style={{
            background: '#f8fafc',
            borderRadius: 10,
            padding: '20px 22px',
            border: '1px solid #e2e8f0',
            marginBottom: 18,
          }}
        >
          <p
            style={{
              fontSize: '15.5px',
              fontWeight: 600,
              lineHeight: 1.6,
              color: '#0f172a',
              margin: 0,
            }}
          >
            {currentQ.question}
          </p>
        </div>

        {/* Options */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 24 }}>
          {currentQ.options.map((opt, idx) => {
            const isSelected = answers[currentQ.id] === opt.id
            return (
              <button
                key={opt.id}
                onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: opt.id }))}
                style={{
                  padding: '13px 16px',
                  borderRadius: 8,
                  border: isSelected ? '2px solid var(--color-primary)' : '1px solid #e2e8f0',
                  background: '#ffffff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  textAlign: 'left',
                  transition: 'all 0.15s ease',
                  outline: 'none',
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.borderColor = '#cbd5e1'
                    e.currentTarget.style.background = '#f8fafc'
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.borderColor = '#e2e8f0'
                    e.currentTarget.style.background = '#ffffff'
                  }
                }}
              >
                <div
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 6,
                    border: isSelected ? '2px solid var(--color-primary)' : '1px solid #cbd5e1',
                    background: isSelected ? 'var(--color-primary)' : '#f8fafc',
                    color: isSelected ? '#ffffff' : '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '12px',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {String.fromCharCode(65 + idx)}
                </div>
                <span
                  style={{
                    fontSize: '14px',
                    fontWeight: isSelected ? 600 : 500,
                    color: isSelected ? '#0f172a' : '#334155',
                    flex: 1,
                  }}
                >
                  {opt.text}
                </span>
              </button>
            )
          })}
        </div>

        {/* Navigation buttons with Lanjut Belajar styling */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <motion.button
            whileHover={currentQIdx > 0 ? { scale: 1.02 } : {}}
            whileTap={currentQIdx > 0 ? { scale: 0.98 } : {}}
            onClick={() => setCurrentQIdx((i) => Math.max(0, i - 1))}
            disabled={currentQIdx === 0}
            style={{
              padding: '9px 18px',
              borderRadius: 8,
              border: '1px solid #e2e8f0',
              background: '#f8fafc',
              fontWeight: 600,
              fontSize: '13px',
              cursor: currentQIdx === 0 ? 'not-allowed' : 'pointer',
              opacity: currentQIdx === 0 ? 0.4 : 1,
              color: '#475569',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <ChevronLeft size={16} /> Sebelumnya
          </motion.button>

          {currentQIdx === totalQ - 1 ? (
            <motion.button
              whileHover={answeredCount === totalQ ? { scale: 1.02 } : {}}
              whileTap={answeredCount === totalQ ? { scale: 0.98 } : {}}
              onClick={handleSubmit}
              disabled={answeredCount < totalQ}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '10px 24px',
                borderRadius: 8,
                border: 'none',
                background: 'var(--color-primary)',
                color: '#fff',
                fontWeight: 700,
                fontSize: '13.5px',
                cursor: answeredCount < totalQ ? 'not-allowed' : 'pointer',
                opacity: answeredCount < totalQ ? 0.5 : 1,
              }}
            >
              <CheckCircle2 size={16} strokeWidth={2} /> Selesaikan Kuis
            </motion.button>
          ) : (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setCurrentQIdx((i) => Math.min(totalQ - 1, i + 1))}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '10px 22px',
                borderRadius: 8,
                border: 'none',
                background: '#0f172a',
                color: '#fff',
                fontWeight: 700,
                fontSize: '13.5px',
                cursor: 'pointer',
              }}
            >
              Selanjutnya <ChevronRight size={16} />
            </motion.button>
          )}
        </div>
      </div>
    </div>
  )
}