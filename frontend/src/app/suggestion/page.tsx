'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import { firestoreDb } from '@/config/firebase'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { useState } from 'react'

const Suggestion = () => {
  const [name, setName] = useState('')
  const [suggestion, setSuggestion] = useState('')
  const [loading, setLoading] = useState(false)
  const { showSuccessAlert, showErrorAlert } = useAppDispatch()

  const handleSubmit = async () => {
    if (!suggestion.trim()) {
      showErrorAlert('Mohon isi saran atau kritik Anda')
      return
    }

    setLoading(true)
    try {
      await addDoc(collection(firestoreDb, 'suggestions'), {
        name: name.trim() || 'Anonymous',
        suggestion: suggestion,
        createdAt: serverTimestamp(),
        createIn: 'umum',
        status: 'I',
        reviewBy: null,
        reviewAt: null,
      })
      showSuccessAlert('Terima kasih atas saran Anda!')
      setName('')
      setSuggestion('')
    } catch (error) {
      console.error('Error adding suggestion: ', error)
      showErrorAlert('Gagal mengirim saran. Silakan coba lagi.', error.message)
    } finally {
      setLoading(false)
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

      <Input
        label="Saran"
        value={suggestion}
        onChange={(e) => setSuggestion(e.target.value)}
        description="Silakan tuliskan saran atau kritik Anda di sini. Setiap masukan akan kami baca dan pertimbangkan dengan serius."
        placeholder="Tulis saran Anda di sini..."
      />

      <Button onClick={handleSubmit} disabled={loading}>
        {loading ? 'Mengirim...' : 'Kirim Saran'}
      </Button>
    </div>
  )
}

export default Suggestion
