'use client'

import Modal from '@/components/modal'
import { firestoreDb } from '@/config/firebase'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore'
import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

interface SuggestionData {
  id: string
  name: string
  suggestion: string
  createdAt: Timestamp
  createIn: string
  reviewBy: string | null
  reviewAt: Timestamp | null
  status: 'I' | 'G' | 'B' | 'D'
  // I = Belum ditinjau
  // G = Saran positif & perlu ditindaklanjuti
  // B = Kritik tidak konstruktif & tidak perlu ditindaklanjuti
  // D = Saran positif & suda ditindaklanjuti
}

const Suggestion = () => {
  const [suggestions, setSuggestions] = useState<SuggestionData[]>([])
  const [suggestionDetail, setSuggestionDetail] = useState<
    SuggestionData | undefined
  >()
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'ALL' | 'I' | 'G' | 'B' | 'D'>('ALL')

  const { showSuccessAlert, showErrorAlert } = useAppDispatch()
  const { currentUser } = useSelector((state: RootState) => state.user)

  const fetchSuggestions = useCallback(async () => {
    try {
      const q = query(
        collection(firestoreDb, 'suggestions'),
        orderBy('createdAt', 'desc')
      )
      const snapshot = await getDocs(q)
      const data = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as SuggestionData[]

      setSuggestions(data)
    } catch (error) {
      console.error(error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchSuggestions()
  }, [])

  const handleReview = useCallback(
    async (value: SuggestionData['status']) => {
      if (!suggestionDetail || !currentUser) return

      try {
        await updateDoc(doc(firestoreDb, 'suggestions', suggestionDetail.id), {
          status: value,
          reviewBy: currentUser.name,
          reviewAt: serverTimestamp(),
        })

        fetchSuggestions()

        setSuggestionDetail(undefined)
        showSuccessAlert('Saran berhasil ditinjau dan diperbarui.')
      } catch (error) {
        console.error(error)
        showErrorAlert('Gagal memperbarui status saran. Silakan coba lagi.')
      }
    },
    [suggestionDetail, currentUser]
  )

  const filteredSuggestions = suggestions.filter((item) => {
    if (filter === 'ALL') return true
    return item.status === filter
  })

  return (
    <div className="flex h-full w-full flex-col p-6">
      <h1 className="text-accent-silver mb-6 text-xl font-bold">
        Saran & Masukan Pengguna
      </h1>

      <span className="mb-3 text-sm font-semibold text-gray-400">
        Filter saran:
      </span>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <button
          onClick={() => setFilter('ALL')}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
            filter === 'ALL'
              ? 'bg-gray-500 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
          }`}
        >
          Semua
        </button>

        <button
          onClick={() => setFilter('I')}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
            filter === 'I'
              ? 'bg-yellow-600 text-white'
              : 'bg-yellow-900/30 text-yellow-500 hover:bg-yellow-900/50'
          }`}
        >
          Belum ditinjau
        </button>

        <button
          onClick={() => setFilter('G')}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
            filter === 'G'
              ? 'bg-green-600 text-white'
              : 'bg-green-900/30 text-green-500 hover:bg-green-900/50'
          }`}
        >
          Perlu ditindaklanjuti
        </button>

        <button
          onClick={() => setFilter('D')}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
            filter === 'D'
              ? 'bg-blue-600 text-white'
              : 'bg-blue-900/30 text-blue-400 hover:bg-blue-900/50'
          }`}
        >
          Sudah ditindaklanjuti
        </button>

        <button
          onClick={() => setFilter('B')}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
            filter === 'B'
              ? 'bg-red-600 text-white'
              : 'bg-red-900/30 text-red-500 hover:bg-red-900/50'
          }`}
        >
          Kritik tidak konstruktif
        </button>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center text-gray-400">
          Memuat data saran...
        </div>
      ) : filteredSuggestions.length === 0 ? (
        <div className="flex h-64 items-center justify-center text-gray-500">
          {filter === 'ALL'
            ? 'Belum ada saran yang masuk saat ini.'
            : 'Tidak ada saran dengan status ini.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredSuggestions.map((item) => (
            <div
              key={item.id}
              onClick={() => setSuggestionDetail(item)}
              className="bg-secondary-dark cursor-pointer rounded-xl border border-gray-700 p-5 transition hover:border-gray-500"
            >
              <h3 className="text-lg font-semibold text-white">
                {item.name || 'Anonim'}
              </h3>

              <p className="mb-3 text-xs text-gray-400">
                {item.createdAt.toDate().toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>

              <p className="text-sm text-gray-300">{item.suggestion}</p>

              <span
                className={`mt-4 inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  item.status === 'I'
                    ? 'bg-yellow-900/30 text-yellow-500'
                    : item.status === 'G'
                      ? 'bg-green-900/30 text-green-500'
                      : item.status === 'D'
                        ? 'bg-blue-900/30 text-blue-400'
                        : 'bg-red-900/30 text-red-500'
                }`}
              >
                {item.status === 'I'
                  ? 'Belum ditinjau'
                  : item.status === 'G'
                    ? 'Perlu ditindaklanjuti'
                    : item.status === 'D'
                      ? 'Sudah ditindaklanjuti'
                      : 'Kritik tidak konstruktif'}
              </span>

              {item.reviewBy && item.reviewAt && (
                <div className="mt-3 text-xs text-gray-400">
                  <p>Ditinjau oleh {item.reviewBy}</p>
                  <p className="mb-4 text-xs text-gray-400">
                    {item.reviewAt.toDate().toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        show={!!suggestionDetail}
        onClose={() => setSuggestionDetail(undefined)}
        extraClasses="flex flex-col flex-1 h-full"
      >
        {suggestionDetail && (
          <div className="flex flex-1 flex-col">
            <div className="flex-1">
              <h3 className="mb-1 text-lg font-semibold text-white">
                {suggestionDetail.name || 'Anonim'}
              </h3>

              <p className="mb-4 text-xs text-gray-400">
                {suggestionDetail.createdAt
                  .toDate()
                  .toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
              </p>

              <p className="mb-6 text-sm text-gray-300">
                {suggestionDetail.suggestion}
              </p>
            </div>

            {suggestionDetail.status === 'I' && (
              <>
                <button
                  onClick={() => handleReview('G')}
                  className="mb-3 w-full rounded-xl bg-green-900/30 py-2 font-semibold text-green-500"
                >
                  Tandai sebagai saran positif & tindak lanjuti
                </button>

                <button
                  onClick={() => handleReview('B')}
                  className="mb-3 w-full rounded-xl bg-red-900/30 py-2 font-semibold text-red-500"
                >
                  Tandai sebagai kritik tidak konstruktif
                </button>
              </>
            )}

            {suggestionDetail.status === 'G' && (
              <>
                <button
                  onClick={() => handleReview('B')}
                  className="mb-3 w-full rounded-xl bg-red-900/30 py-2 font-semibold text-red-500"
                >
                  Tandai sebagai kritik tidak konstruktif
                </button>
                <button
                  onClick={() => handleReview('D')}
                  className="mb-3 w-full rounded-xl bg-blue-900/30 py-2 font-semibold text-blue-400"
                >
                  Sudah ditindaklanjuti
                </button>
              </>
            )}

            {suggestionDetail.status === 'B' && (
              <button
                onClick={() => handleReview('G')}
                className="mb-3 w-full rounded-xl bg-green-900/30 py-2 font-semibold text-green-500"
              >
                Tandai sebagai saran positif & tindak lanjuti
              </button>
            )}

            <button
              onClick={() => setSuggestionDetail(undefined)}
              className="w-full rounded-xl bg-gray-800 py-2 font-semibold text-gray-300"
            >
              Tutup
            </button>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default Suggestion
