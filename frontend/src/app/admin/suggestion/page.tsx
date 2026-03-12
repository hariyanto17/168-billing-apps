'use client'

import Modal from '@/components/modal'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import {
  type Suggestion,
  useGetSuggestionsQuery,
  useUpdateSuggestionMutation,
} from '@/lib/redux/api/suggestionApi'
import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

const Suggestion = () => {
  const [suggestionDetail, setSuggestionDetail] = useState<
    Suggestion | undefined
  >()
  const [filter, setFilter] = useState<'ALL' | 'I' | 'G' | 'B' | 'D'>('ALL')

  const { showSuccessAlert, showErrorAlert } = useAppDispatch()
  const { currentUser } = useSelector((state: RootState) => state.user)

  const {
    data: suggestionsData,
    isLoading: loading,
    refetch,
  } = useGetSuggestionsQuery()
  const [updateSuggestion] = useUpdateSuggestionMutation()

  const suggestions = suggestionsData?.data || []

  const handleReview = useCallback(
    async (value: Suggestion['status']) => {
      if (!suggestionDetail || !currentUser) return

      try {
        await updateSuggestion({
          id: suggestionDetail.id,
          data: { status: value },
        }).unwrap()

        refetch()

        setSuggestionDetail(undefined)
        showSuccessAlert('Saran berhasil ditinjau dan diperbarui.')
      } catch (error) {
        console.error(error)
        showErrorAlert('Gagal memperbarui status saran. Silakan coba lagi.')
      }
    },
    [suggestionDetail, currentUser, refetch, showSuccessAlert, showErrorAlert]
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
                {new Date(item.createdAt).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>

              <p className="text-sm text-gray-300">{item.suggestion}</p>

              {item.rating && (
                <div className="mt-3 flex items-center gap-2">
                  <span className="text-xs text-gray-400">Kepuasan:</span>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      item.rating >= 4
                        ? 'bg-green-900/30 text-green-500'
                        : item.rating >= 3
                          ? 'bg-yellow-900/30 text-yellow-500'
                          : 'bg-red-900/30 text-red-500'
                    }`}
                  >
                    {item.rating}/5 -
                    {item.rating === 5
                      ? 'Sangat Puas'
                      : item.rating === 4
                        ? 'Puas'
                        : item.rating === 3
                          ? 'Netral'
                          : item.rating === 2
                            ? 'Tidak Puas'
                            : 'Sangat Tidak Puas'}
                  </span>
                </div>
              )}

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
                    {new Date(item.reviewAt).toLocaleDateString('id-ID', {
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
                {new Date(suggestionDetail.createdAt).toLocaleDateString(
                  'id-ID',
                  {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  }
                )}
              </p>

              <p className="mb-6 text-sm text-gray-300">
                {suggestionDetail.suggestion}
              </p>

              {suggestionDetail.rating && (
                <div className="mb-6 flex items-center gap-2">
                  <span className="text-sm text-gray-400">Kepuasan:</span>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      suggestionDetail.rating >= 4
                        ? 'bg-green-900/30 text-green-500'
                        : suggestionDetail.rating >= 3
                          ? 'bg-yellow-900/30 text-yellow-500'
                          : 'bg-red-900/30 text-red-500'
                    }`}
                  >
                    {suggestionDetail.rating}/5 -
                    {suggestionDetail.rating === 5
                      ? 'Sangat Puas'
                      : suggestionDetail.rating === 4
                        ? 'Puas'
                        : suggestionDetail.rating === 3
                          ? 'Netral'
                          : suggestionDetail.rating === 2
                            ? 'Tidak Puas'
                            : 'Sangat Tidak Puas'}
                  </span>
                </div>
              )}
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
