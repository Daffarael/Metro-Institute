'use client'

import MarkdownTextarea from '@/components/ui/MarkdownTextarea'
// src/app/admin/mini-course/[courseId]/curriculum/page.tsx
// Kelola kurikulum mini course (DnD sessions)
// Sesuai concept doc Section 5C — Tipe: VIDEO | MATERIAL | CHALLENGE (tidak ada LIVE)

import { useState, useEffect, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { Plus, GripVertical, Trash2, X, Info, Edit } from 'lucide-react'
import { motion, AnimatePresence } from 'motion/react'
import api from '@/lib/axios'
import AdminPageHeader from '@/components/admin/AdminPageHeader'
import AdminTableSkeleton from '@/components/admin/AdminTableSkeleton'
import AdminConfirmModal from '@/components/admin/AdminConfirmModal'
import CleanCombobox from '@/components/admin/CleanCombobox'
import VideoInputWithUpload from '@/components/admin/VideoInputWithUpload'
import { toast } from 'sonner'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

interface CourseSession {
  id: string; title: string; type: 'VIDEO' | 'MATERIAL' | 'QUIZ'
  videoUrl?: string; materialUrl?: string; materials?: any; isFreePreview: boolean; order: number; xpReward?: number
  description?: string
}
interface MiniCourse { id: string; title: string }

const SESSION_TYPE_COLORS: Record<string, { bg: string; color: string; border?: string }> = {
  VIDEO:     { bg: 'var(--color-surface)', color: 'var(--color-text-secondary)', border: '1px solid var(--color-border)' },
  MATERIAL:  { bg: 'var(--color-surface)', color: 'var(--color-text-secondary)', border: '1px solid var(--color-border)' },
  QUIZ:      { bg: 'var(--color-surface)', color: 'var(--color-text-secondary)', border: '1px solid var(--color-border)' },
}

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-md)',
  border: '1px solid var(--color-border)', fontSize: 'var(--text-sm)',
  background: 'var(--color-surface)', color: 'var(--color-text-primary)', outline: 'none',
}

function SortableSessionItem({
  session,
  index,
  onEdit,
  onDelete
}: {
  session: CourseSession
  index: number
  onEdit: (s: CourseSession) => void
  onDelete: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `session-${session.id}`,
    data: { type: 'session', session }
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 10 : 1,
  }

  const tc = SESSION_TYPE_COLORS[session.type] ?? { bg: 'var(--color-surface)', color: 'var(--color-text-secondary)', border: '1px solid var(--color-border)' }

  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
        padding: 'var(--space-3) var(--space-4)',
        borderBottom: '1px solid var(--color-border-subtle)',
        background: isDragging ? 'var(--color-bg)' : 'transparent',
        cursor: isDragging ? 'grabbing' : undefined,
        transition: 'background var(--transition-fast)'
      }}
      onMouseEnter={e => { if (!isDragging) e.currentTarget.style.background = 'var(--color-bg)' }}
      onMouseLeave={e => { if (!isDragging) e.currentTarget.style.background = 'transparent' }}
    >
      <div
        {...attributes}
        {...listeners}
        className="syllabus-drag-handle"
        style={{
          cursor: isDragging ? 'grabbing' : 'grab',
          display: 'flex',
          padding: 4,
          borderRadius: 4,
          touchAction: 'none'
        }}
      >
        <GripVertical size={16} color="var(--color-text-tertiary)" style={{ flexShrink: 0 }} />
      </div>
      <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-tertiary)', width: 24, textAlign: 'center', fontWeight: 700 }}>
        {index + 1}
      </span>
      <span style={{ flex: 1, fontSize: 'var(--text-sm)', fontWeight: 500 }}>{session.title}</span>
      <span style={{ padding: '3px 10px', borderRadius: 'var(--radius-full)', background: tc.bg, color: tc.color, border: tc.border || '1px solid var(--color-border)', fontSize: '11px', fontWeight: 700 }}>
        {session.type}
      </span>
      {session.isFreePreview && (
        <span style={{ padding: '2px 8px', borderRadius: 'var(--radius-full)', background: 'var(--color-accent-light)', color: '#856404', fontSize: '11px', fontWeight: 600 }}>
          Preview
        </span>
      )}

      <button
        onClick={() => onEdit(session)}
        style={{ width: 28, height: 28, borderRadius: 'var(--radius-md)', border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-tertiary)', transition: 'color 0.15s ease' }}
        onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-primary)')}
        onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-text-tertiary)')}
        title="Edit Sesi"
      >
        <Edit size={15} />
      </button>

      <button
        onClick={() => onDelete(session.id)}
        style={{ width: 28, height: 28, borderRadius: 'var(--radius-md)', border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-tertiary)', transition: 'color 0.15s ease' }}
        onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-error)')}
        onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-text-tertiary)')}
        title="Hapus Sesi"
      >
        <Trash2 size={15} />
      </button>
    </div>
  )
}

function AddSessionModal({ courseId, editSession, onClose }: { courseId: string; editSession?: CourseSession; onClose: () => void }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({ 
    title: editSession?.title || '', 
    description: editSession?.description || '',
    type: editSession?.type || '', 
    videoUrl: editSession?.videoUrl || '', 
    materialUrl: (editSession?.materials as any)?.[0]?.url || (editSession as any)?.materialUrl || '', 
    assignmentDescription: (editSession as any)?.assignmentDescription || '',
    durationMin: (editSession as any)?.videoDuration !== undefined && (editSession as any)?.videoDuration !== null
      ? ((editSession as any).videoDuration > 120 ? Math.round((editSession as any).videoDuration / 60) : (editSession as any).videoDuration)
      : ((editSession as any)?.durationMin !== undefined ? (editSession as any).durationMin : (editSession?.type === 'MATERIAL' ? 0 : 3)),
    isPreview: editSession?.isFreePreview ?? ((editSession as any)?.isPreview ?? false),
    xpReward: (editSession as any)?.xpReward !== undefined ? (editSession as any).xpReward : 10
  })

  const [quizOptions, setQuizOptions] = useState<any[]>(
    (editSession as any)?.quizOptions && Array.isArray((editSession as any).quizOptions) && (editSession as any).quizOptions.length > 0
      ? (editSession as any).quizOptions
      : [
          { id: Math.random().toString(36).substr(2, 9), question: '', explanation: '', options: [{ id: 'A', text: '', isCorrect: true }, { id: 'B', text: '', isCorrect: false }, { id: 'C', text: '', isCorrect: false }, { id: 'D', text: '', isCorrect: false }] }
        ]
  )

  const mutation = useMutation({
    mutationFn: () => {
      if (!form.type) {
        throw new Error('Harap pilih tipe konten terlebih dahulu.')
      }
      if (form.type === 'VIDEO' && form.videoUrl && (form.videoUrl.includes('youtube.com') || form.videoUrl.includes('youtu.be'))) {
        throw new Error('Harap hapus atau ganti tautan YouTube dengan video baru sebelum menyimpan.')
      }
      const rawDurMin = form.durationMin === '' || form.durationMin === null || form.durationMin === undefined ? 0 : Number(form.durationMin)
      const safeDurMin = isNaN(rawDurMin) ? 0 : Math.max(0, rawDurMin)
      const payload: any = { 
        ...form, 
        durationMin: safeDurMin,
        videoDuration: safeDurMin * 60,
        isFreePreview: form.isPreview,
        materials: form.materialUrl ? [{ name: 'Materi', url: form.materialUrl }] : [],
        materialUrl: form.materialUrl,
        quizOptions: (form.type as any) === 'QUIZ' ? quizOptions : null 
      }
      if (editSession) {
        return api.put(`/admin/courses/sessions/${editSession.id}`, payload)
      } else {
        return api.post(`/admin/courses/${courseId}/sessions`, { ...payload, order: 0 })
      }
    },
    onSuccess: () => {
      toast.success(editSession ? 'Sesi diperbarui.' : 'Sesi ditambahkan.')
      qc.invalidateQueries({ queryKey: ['admin', 'course', courseId, 'curriculum']})
      onClose()
    },
    onError: (err: any) => toast.error(err?.message || (editSession ? 'Gagal memperbarui sesi.' : 'Gagal menambah sesi.')),
  })

  const f = (key: keyof typeof form, val: any) => setForm(p => ({ ...p, [key]: val }))

  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])
return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: 'easeInOut' }}
       style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 'var(--z-modal)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 10 }}
        transition={{ type: 'spring', damping: 28, stiffness: 300, mass: 0.8 }}
       style={{ background: 'var(--color-surface)', borderRadius: 20, boxShadow: 'var(--shadow-xl)', width: '100%', maxWidth: form.type === 'QUIZ' ? 640 : 480, maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', border: '1px solid var(--color-border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 24px', borderBottom: '1px solid var(--color-border-subtle)', background: 'var(--color-surface)', flexShrink: 0 }}>
          <h3 style={{ fontWeight: 700, fontSize: 'var(--text-lg)', margin: 0 }}>{editSession ? 'Edit Sesi Kurikulum' : 'Tambah Sesi Kurikulum'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 4, borderRadius: 6 }}><X size={18} /></button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <div>
            <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text-secondary)', display: 'block', marginBottom: 4 }}>Judul Sesi <span style={{ color: 'var(--color-error)' }}>*</span></label>
            <input value={form.title} onChange={e => f('title', e.target.value)} placeholder="Pengenalan Figma Interface" style={inputStyle} autoFocus />
          </div>
          <div>
            <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text-secondary)', display: 'block', marginBottom: 4 }}>Tipe Konten</label>
            <div style={{ width: '100%' }}>
              <CleanCombobox
                value={form.type}
                onChange={val => f('type', val as any)}
                options={[
                  { value: 'VIDEO', label: 'Video Pembelajaran' },
                  { value: 'MATERIAL', label: 'Materi Teks' },
                  { value: 'QUIZ', label: 'Kuis' }
                ]}
                placeholder="Pilih tipe konten"
              />
            </div>
          </div>
          {form.type === 'VIDEO' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              <div>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text-secondary)', display: 'block', marginBottom: 6 }}>
                  Konten Video Pembelajaran <span style={{ color: 'var(--color-error)' }}>*</span>
                </label>
                <VideoInputWithUpload
                  value={form.videoUrl}
                  onChange={(url) => f('videoUrl', url)}
                />
              </div>
              <div>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text-secondary)', display: 'block', marginBottom: 6 }}>
                  Deskripsi / Ringkasan Video (Tentang Sesi Ini)
                </label>
                <MarkdownTextarea 
                  value={form.description} 
                  onChange={v => f('description', v)} 
                  placeholder="Tulis ringkasan atau penjelasan materi video di sini..." 
                  rows={4}
                  minHeight={120}
                />
              </div>
            </div>
          )}
          {form.type === 'MATERIAL' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              <div>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text-secondary)', display: 'block', marginBottom: 4 }}>
                  Durasi Membaca Minimum (Menit) <span style={{ color: 'var(--color-error)' }}>*</span>
                </label>
                <input 
                  type="number" 
                  min={0} 
                  max={120} 
                  value={form.durationMin !== undefined && form.durationMin !== null ? form.durationMin : ''} 
                  onChange={e => {
                    const val = e.target.value
                    f('durationMin', val === '' ? '' : Math.max(0, Number(val)))
                  }} 
                  placeholder="0" 
                  style={inputStyle} 
                />
                <span style={{ fontSize: '11px', color: '#64748b', marginTop: 4, display: 'block' }}>
                  Mentee wajib membaca materi selama durasi ini sebelum tombol &quot;Selesaikan Modul&quot; aktif (isi 0 jika tanpa batas waktu).
                </span>
              </div>
              <div>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text-secondary)', display: 'block', marginBottom: 6 }}>
                  Isi Tulisan / Artikel Materi Pembelajaran (In-App Reading) <span style={{ color: 'var(--color-error)' }}>*</span>
                </label>
                <MarkdownTextarea 
                  value={form.description} 
                  onChange={v => f('description', v)} 
                  placeholder="Tulis isi materi pembelajaran di sini..." 
                  rows={8}
                  minHeight={180}
                />
              </div>
            </div>
          )}
          {form.type === 'QUIZ' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <div>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text-secondary)', display: 'block', marginBottom: 4 }}>Instruksi Kuis <span style={{ color: 'var(--color-error)' }}>*</span></label>
                <MarkdownTextarea 
                  value={form.assignmentDescription} 
                  onChange={v => f('assignmentDescription', v)} 
                  placeholder="Jelaskan instruksi kuis ini secara umum..." 
                  rows={4}
                  minHeight={100}
                />
              </div>

              <div style={{ padding: '20px', background: '#f8f9fc', borderRadius: '16px', border: '1px solid rgba(0,0,0,0.04)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <label style={{ fontSize: '14px', fontWeight: 700, color: 'var(--color-text-primary)', margin: 0 }}>Daftar Soal Kuis ({quizOptions.length} Soal)</label>
                </div>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                  {quizOptions.map((q, qIndex) => (
                    <div key={q.id} style={{ background: '#fff', padding: '16px', borderRadius: '12px', border: '1px solid var(--color-border)', position: 'relative' }}>
                      {quizOptions.length > 1 && (
                        <button type="button" onClick={() => setQuizOptions(quizOptions.filter((_, i) => i !== qIndex))} style={{ position: 'absolute', top: 12, right: 12, background: '#DC2626', color: '#FFFFFF', border: 'none', borderRadius: '6px', width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 2px 4px rgba(220,38,38,0.25)', transition: 'all 0.2s ease' }} onMouseOver={e => { e.currentTarget.style.background = '#B91C1C' }} onMouseOut={e => { e.currentTarget.style.background = '#DC2626' }} title="Hapus Soal">
                          <Trash2 size={13} strokeWidth={2.5} />
                        </button>
                      )}
                      <h4 style={{ fontSize: '13px', fontWeight: 700, marginBottom: 12, color: 'var(--color-text-primary)' }}>Soal {qIndex + 1}</h4>
                      
                      <input
                        value={q.question}
                        onChange={(e) => {
                          const newQuiz = [...quizOptions];
                          newQuiz[qIndex].question = e.target.value;
                          setQuizOptions(newQuiz);
                        }}
                        placeholder="Ketik pertanyaan di sini..."
                        style={{ ...inputStyle, padding: '10px 14px', marginBottom: 16 }}
                      />

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {q.options.map((opt: any, optIndex: number) => (
                          <div key={opt.id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div style={{ width: 28, height: 28, borderRadius: '6px', background: 'var(--color-bg)', border: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', flexShrink: 0 }}>
                              {['A', 'B', 'C', 'D'][optIndex] || optIndex + 1}
                            </div>
                            <input
                              value={opt.text}
                              onChange={(e) => {
                                const newQuiz = [...quizOptions];
                                newQuiz[qIndex].options[optIndex].text = e.target.value;
                                setQuizOptions(newQuiz);
                              }}
                              placeholder={`Pilihan ${['A', 'B', 'C', 'D'][optIndex] ?? optIndex + 1}...`}
                              style={{ ...inputStyle, flex: 1, padding: '8px 12px', fontSize: '13px' }}
                            />
                            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', padding: '0 4px', height: 28 }}>
                              <input 
                                type="radio" 
                                name={`correct-${q.id}`} 
                                checked={opt.isCorrect}
                                onChange={() => {
                                  const newQuiz = [...quizOptions];
                                  newQuiz[qIndex].options.forEach((o: any) => o.isCorrect = false);
                                  newQuiz[qIndex].options[optIndex].isCorrect = true;
                                  setQuizOptions(newQuiz);
                                }}
                                style={{ width: 16, height: 16, accentColor: 'var(--color-success)' }} 
                              />
                            </label>
                          </div>
                        ))}
                      </div>

                      {/* Input Penjelasan / Pembahasan Soal */}
                      <div style={{ marginTop: 14 }}>
                        <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                          <span>💡</span> Penjelasan / Pembahasan Soal:
                        </label>
                        <textarea
                          value={q.explanation || ''}
                          onChange={(e) => {
                            const newQuiz = [...quizOptions];
                            newQuiz[qIndex].explanation = e.target.value;
                            setQuizOptions(newQuiz);
                          }}
                          placeholder="Tuliskan pembahasan atau alasan mengapa jawaban ini benar..."
                          rows={2}
                          style={{ ...inputStyle, resize: 'vertical', fontSize: '13px', lineHeight: 1.5 }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Tombol Tambah Soal tepat di bawah soal terakhir */}
                <button 
                  type="button" 
                  onClick={() => setQuizOptions([
                    ...quizOptions, 
                    { 
                      id: Math.random().toString(36).substr(2, 9), 
                      question: '', 
                      explanation: '',
                      options: [
                        { id: 'A', text: '', isCorrect: true }, 
                        { id: 'B', text: '', isCorrect: false }, 
                        { id: 'C', text: '', isCorrect: false }, 
                        { id: 'D', text: '', isCorrect: false }
                      ] 
                    }
                  ])} 
                  style={{ 
                    marginTop: 16, 
                    width: '100%', 
                    padding: '10px 16px', 
                    borderRadius: '8px', 
                    background: '#fff', 
                    border: '1px solid var(--color-border)', 
                    color: 'var(--color-text-primary)', 
                    fontSize: '13px', 
                    fontWeight: 600, 
                    cursor: 'pointer', 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'center', 
                    gap: 6,
                    transition: 'all 0.2s ease',
                  }}
                  onMouseOver={e => {
                    e.currentTarget.style.borderColor = 'var(--color-border-heavy)'
                    e.currentTarget.style.background = 'var(--color-surface)'
                  }}
                  onMouseOut={e => {
                    e.currentTarget.style.borderColor = 'var(--color-border)'
                    e.currentTarget.style.background = '#fff'
                  }}
                >
                  <Plus size={15} /> Tambah Soal
                </button>
              </div>
            </div>
          )}
          <div>
            <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text-secondary)', display: 'block', marginBottom: 4 }}>Reward XP</label>
            <input 
              type="number"
              min={0}
              value={form.xpReward} 
              onChange={e => f('xpReward', Number(e.target.value))} 
              placeholder="10" 
              style={inputStyle} 
            />
          </div>

          {/* Clean Neutral Preview Toggle Card */}
          <div
            onClick={() => f('isPreview', !form.isPreview)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 14px',
              borderRadius: '10px',
              border: '1px solid #e5e7eb',
              background: '#ffffff',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              userSelect: 'none',
              marginTop: 6
            }}
            onMouseEnter={e => e.currentTarget.style.borderColor = '#d1d5db'}
            onMouseLeave={e => e.currentTarget.style.borderColor = '#e5e7eb'}
          >
            <div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#111827' }}>
                Preview Gratis
              </div>
              <div style={{ fontSize: '11px', color: '#6b7280', marginTop: 1 }}>
                Izinkan sesi ini ditonton calon mentee tanpa harus membeli kursus
              </div>
            </div>

            {/* Clean iOS style toggle switch */}
            <div style={{
              width: 38,
              height: 22,
              borderRadius: 12,
              background: form.isPreview ? 'var(--color-primary)' : '#e5e7eb',
              padding: 2,
              transition: 'background 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              flexShrink: 0
            }}>
              <div style={{
                width: 18,
                height: 18,
                borderRadius: '50%',
                background: '#ffffff',
                boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
                transform: form.isPreview ? 'translateX(16px)' : 'translateX(0)',
                transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
              }} />
            </div>
          </div>
        </div>

        {/* Clean Modal Action Buttons */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', padding: '16px 24px', borderTop: '1px solid var(--color-border-subtle)', background: 'var(--color-surface)', flexShrink: 0 }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: '1px solid #e5e7eb',
              background: '#ffffff',
              color: '#4b5563',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = '#f9fafb'
              e.currentTarget.style.color = '#111827'
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = '#ffffff'
              e.currentTarget.style.color = '#4b5563'
            }}
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!form.title.trim() || !form.type || mutation.isPending}
            onClick={() => mutation.mutate()}
            style={{
              padding: '8px 18px',
              borderRadius: '8px',
              border: 'none',
              background: (!form.title.trim() || !form.type || mutation.isPending) ? '#9ca3af' : 'var(--color-primary)',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 600,
              cursor: (!form.title.trim() || !form.type || mutation.isPending) ? 'not-allowed' : 'pointer',
              boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={e => {
              if (form.title.trim() && form.type && !mutation.isPending) {
                e.currentTarget.style.background = 'var(--color-primary-dark)'
              }
            }}
            onMouseLeave={e => {
              if (form.title.trim() && form.type && !mutation.isPending) {
                e.currentTarget.style.background = 'var(--color-primary)'
              }
            }}
          >
            {mutation.isPending ? 'Menyimpan...' : (editSession ? 'Simpan Perubahan' : 'Tambah Sesi')}
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}

export default function MiniCourseCurriculumPage() {
  const params = useParams<{ courseId: string }>()
  const { courseId } = params
  const qc = useQueryClient()
  const [showAdd, setShowAdd] = useState(false)
  const [editSession, setEditSession] = useState<CourseSession | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [localSessions, setLocalSessions] = useState<CourseSession[]>([])

  const { data: course } = useQuery<MiniCourse>({
    queryKey: ['admin', 'course', courseId], placeholderData: keepPreviousData,
    queryFn: () => api.get(`/courses/${courseId}`).then(r => r.data.data),
  })

  const { data: sessions, isLoading } = useQuery<CourseSession[]>({
    queryKey: ['admin', 'course', courseId, 'curriculum'], placeholderData: keepPreviousData,
    queryFn: () => api.get(`/admin/courses/${courseId}/sessions`).then(r => r.data.data ?? []),
    staleTime: 2 * 60 * 1000,
  })

  // Sync server data to local state for fast UI optimistic updates
  useEffect(() => {
    if (sessions) {
      setLocalSessions([...sessions].sort((a, b) => a.order - b.order))
    }
  }, [sessions])

  // Cleanup dragging class on unmount
  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.classList.remove('is-syllabus-dragging')
      }
    }
  }, [])

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/courses/sessions/${id}`),
    onSuccess: () => {
      toast.success('Sesi dihapus.')
      qc.invalidateQueries({ queryKey: ['admin', 'course', courseId, 'curriculum']})
      setDeleteId(null)
    },
    onError: () => toast.error('Gagal menghapus.'),
  })

  const reorderMutation = useMutation({
    mutationFn: (data: { sessions: { id: string; order: number }[] }) =>
      api.put(`/admin/courses/${courseId}/sessions/reorder`, data),
    onSuccess: () => toast.success('Urutan materi berhasil diperbarui!'),
    onError: () => {
      toast.error('Gagal menyimpan urutan materi.')
      qc.invalidateQueries({ queryKey: ['admin', 'course', courseId, 'curriculum'] })
    }
  })

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleDragStart = () => {
    if (typeof document !== 'undefined') {
      document.body.classList.add('is-syllabus-dragging')
    }
  }

  const handleDragCancel = () => {
    if (typeof document !== 'undefined') {
      document.body.classList.remove('is-syllabus-dragging')
    }
  }

  const handleDragEnd = (event: DragEndEvent) => {
    if (typeof document !== 'undefined') {
      document.body.classList.remove('is-syllabus-dragging')
    }
    const { active, over } = event
    if (!over || active.id === over.id) return

    setLocalSessions(prev => {
      const oldIndex = prev.findIndex(s => `session-${s.id}` === active.id)
      const newIndex = prev.findIndex(s => `session-${s.id}` === over.id)
      if (oldIndex === -1 || newIndex === -1) return prev

      const newArr = arrayMove(prev, oldIndex, newIndex)
      const payload = newArr.map((s, i) => ({ id: s.id, order: i }))
      reorderMutation.mutate({ sessions: payload })
      return newArr
    })
  }

  const sessionIds = useMemo(() => localSessions.map(s => `session-${s.id}`), [localSessions])

  return (
    <div>
      <style dangerouslySetInnerHTML={{__html: `
        .syllabus-drag-handle {
          cursor: grab !important;
          user-select: none;
          -webkit-user-select: none;
        }
        .syllabus-drag-handle:active {
          cursor: grabbing !important;
        }
        body.is-syllabus-dragging,
        body.is-syllabus-dragging * {
          cursor: grabbing !important;
          user-select: none !important;
          -webkit-user-select: none !important;
        }
      `}} />
      <AdminPageHeader
        title="Kelola Kurikulum"
        description={course?.title}
        breadcrumbs={[
          { label: 'Mini Course', href: '/admin/mini-course' },
          { label: course?.title ?? '...', href: '/admin/mini-course' },
          { label: 'Kurikulum' },
        ]}
        action={
          <button onClick={() => setShowAdd(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', borderRadius: 'var(--radius-md)', background: 'var(--color-primary)', color: '#fff', border: 'none', fontSize: 'var(--text-sm)', fontWeight: 700, cursor: 'pointer' }}>
            <Plus size={16} /> Tambah Sesi
          </button>
        }
      />

      <div style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', background: 'var(--color-bg)', color: 'var(--color-text-secondary)', fontSize: 'var(--text-sm)', fontWeight: 500, marginBottom: 'var(--space-6)', border: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8, background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)' }}>
          <Info size={18} />
        </div>
        <div>
          <strong style={{ display: 'block', marginBottom: 2, color: 'var(--color-text-primary)' }}>Tips Drag & Drop</strong>
          Tarik icon <GripVertical size={14} style={{ display: 'inline', verticalAlign: 'middle', margin: '0 2px' }} /> untuk mengatur urutan materi. Perubahan akan tersimpan otomatis.
        </div>
      </div>

      {isLoading ? <AdminTableSkeleton rows={6} cols={5} /> : (
        <div className="card" style={{ overflow: 'hidden' }}>
          {localSessions.length === 0 ? (
            <div style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
              <p style={{ fontWeight: 700, marginBottom: 8 }}>Kurikulum kosong</p>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)', marginBottom: 16 }}>Tambahkan sesi pertama untuk memulai.</p>
              <button onClick={() => setShowAdd(true)} style={{ padding: '9px 20px', borderRadius: 'var(--radius-md)', background: 'var(--color-primary)', color: '#fff', border: 'none', fontWeight: 700, cursor: 'pointer' }}>+ Tambah Sesi</button>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onDragCancel={handleDragCancel}
            >
              <SortableContext items={sessionIds} strategy={verticalListSortingStrategy}>
                {localSessions.map((s, i) => (
                  <SortableSessionItem
                    key={`session-${s.id}`}
                    session={s}
                    index={i}
                    onEdit={setEditSession}
                    onDelete={setDeleteId}
                  />
                ))}
              </SortableContext>
            </DndContext>
          )}
        </div>
      )}

      {(showAdd || editSession) && <AddSessionModal courseId={courseId} editSession={editSession || undefined} onClose={() => { setShowAdd(false); setEditSession(null); }} />}
      <AdminConfirmModal
        isOpen={deleteId !== null}
        title="Hapus Sesi?"
        description="Sesi materi ini akan dihapus permanen dari kurikulum."
        confirmLabel="Hapus"
        isDangerous
        isLoading={deleteMutation.isPending}
        onConfirm={() => { if (deleteId) deleteMutation.mutate(deleteId) }}
        onClose={() => setDeleteId(null)}
      />
    </div>
  )
}