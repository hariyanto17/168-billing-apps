'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { useCreateSuggestionMutation } from '@/lib/redux/api/suggestionApi'
import { useState } from 'react'

const Suggestion = () => {
  const [name, setName] = useState('')
  const [suggestion, setSuggestion] = useState('')
  const [rating, setRating] = useState<number>(0)
  const [createSuggestion, { isLoading }] = useCreateSuggestionMutation()
  const { showSuccessAlert, showErrorAlert } = useAppDispatch()

  const handleSubmit = async () => {
    if (!suggestion.trim()) {
      showErrorAlert('Mohon isi saran atau kritik Anda')
      return
    }

    try {
      await createSuggestion({
        name: name.trim() || 'Anonymous',
        suggestion: suggestion.trim(),
        rating: rating || undefined,
        createIn: 'umum',
      }).unwrap()
      showSuccessAlert('Terima kasih atas saran Anda!')
      setName('')
      setSuggestion('')
      setRating(0)
    } catch (error: any) {
      console.error('Error adding suggestion: ', error)
      showErrorAlert('Gagal mengirim saran. Silakan coba lagi.')
    }
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-accent-silver mb-4 text-center text-xl font-bold">
        Kotak Saran
      </h1>

      <p className="text-accent-silver mb-4 text-center">
        Kami sangat menghargai setiap masukan dari Anda. Saran dan kritik yang
        diberikan akan membantu kami menjadi lebih baik ke depannya.
      </p>

      <Input
        label="Nama"
        value={name}
        onChange={(e) => setName(e.target.value)}
        description="Opsional. Anda dapat mengosongkan kolom ini jika ingin menyampaikan saran secara anonim."
        placeholder="Masukkan nama Anda (opsional)"
      />

      <div className="mb-4">
        <label className="text-accent-silver mb-2 block font-medium">
          Seberapapuas Anda dengan layanan kami?
        </label>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRating(value)}
              className={`h-12 w-12 rounded-lg text-sm font-bold transition-all ${
                rating === value
                  ? 'bg-primary text-white'
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              {value}
            </button>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-gray-400">
          <span>Sangat Tidak Puas</span>
          <span>Sangat Puas</span>
        </div>
      </div>

      <Input
        label="Saran"
        value={suggestion}
        onChange={(e) => setSuggestion(e.target.value)}
        description="Silakan tuliskan saran atau kritik Anda di sini. Setiap masukan akan kami baca dan pertimbangkan dengan serius."
        placeholder="Tulis saran Anda di sini..."
      />

      <div className="mb-4">
        <label className="text-accent-silver mb-2 block font-medium">
          Seberapapuas Anda dengan layanan kami?
        </label>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRating(value)}
              className={`h-12 w-12 rounded-lg text-sm font-bold transition-all ${
                rating === value
                  ? 'bg-primary text-white'
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              {value}
            </button>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-gray-400">
          <span>Sangat Tidak Puas</span>
          <span>Sangat Puas</span>
        </div>
      </div>

      <Button onClick={handleSubmit} disabled={isLoading}>
        {isLoading ? 'Mengirim...' : 'Kirim Saran'}
      </Button>
    </div>
  )
}

export default Suggestion
