import { firestoreDb } from '@/config/firebase'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import { moneyFormat } from '@/utils/moneyFormat'
import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useSelector } from 'react-redux'
import Button from '../button'
import Input from '../input'

const CartList = () => {
  const [customerName, setCustomerName] = useState('')
  const [payment, setPayment] = useState('')
  const [paymentType, setPaymentType] = useState<undefined | 'qris' | 'tunai'>()
  const [isLoading, setIsLoading] = useState(false)

  const {
    showSuccessAlert,
    showErrorAlert,
    showWarningAlert,
    clearproductCart,
  } = useAppDispatch()
  const router = useRouter()
  const { cart } = useSelector((state: RootState) => state.cart)
  // Assuming you have an 'auth' state with the logged-in user's information
  const { currentUser: user } = useSelector((state: RootState) => state.user)

  const totalPrice = cart.reduce((total, item) => {
    return total + item.price * item.quantity
  }, 0)

  const returnMoney = Number(payment) - totalPrice

  const handleCreateTranaction = async () => {
    if (!paymentType || !customerName || !user?.uid) {
      showWarningAlert(
        'Harap lengkapi nama pelanggan, jenis pembayaran, dan pastikan Anda sudah login.'
      )
      return
    }
    setIsLoading(true)

    try {
      // Use runTransaction for safe (atomic) read-write operations
      await runTransaction(firestoreDb, async (transaction) => {
        // 1. Create a reference for the new transaction document with a unique ID
        const transactionRef = doc(collection(firestoreDb, 'transactions'))
        const productUpdates = []

        // --- READ PHASE ---
        // First loop: Perform all 'get' operations and stock validation first.
        for (const item of cart) {
          const productRef = doc(firestoreDb, 'products', item.id)
          const productDoc = await transaction.get(productRef)

          if (!productDoc.exists()) {
            throw new Error(`Produk "${item.name}" tidak ditemukan.`)
          }

          const currentStock = productDoc.data().stock
          if (currentStock < item.quantity) {
            throw new Error(
              `Stok untuk "${item.name}" tidak mencukupi. Sisa stok: ${currentStock}`
            )
          }

          const newStock = currentStock - item.quantity
          productUpdates.push({ ref: productRef, newStock: newStock })
        }

        // --- WRITE PHASE ---
        const transactionData = {
          customerName,
          paymentType,
          transactionType: 'product',
          createBy: user.name,
          totalAmount: totalPrice,
          createdAt: serverTimestamp(),
        }
        transaction.set(transactionRef, transactionData)

        for (const update of productUpdates) {
          transaction.update(update.ref, { stock: update.newStock })
        }

        for (const item of cart) {
          const itemRef = doc(
            collection(firestoreDb, 'transactions', transactionRef.id, 'items')
          )
          transaction.set(itemRef, {
            productId: item.id,
            productName: item.name,
            quantity: item.quantity,
            price: item.price,
          })
        }
      })

      showSuccessAlert('Transaksi berhasil disimpan!')

      // Clear service worker cache
      if ('caches' in window) {
        const cacheNames = await caches.keys()
        await Promise.all(
          cacheNames.map((cacheName) => caches.delete(cacheName))
        )
      }

      clearproductCart()
      setCustomerName('')
      setPayment('')
      setPaymentType(undefined)
      router.refresh()
    } catch (error) {
      // Safely handle errors of type 'unknown'
      let errorMessage = 'Terjadi kesalahan yang tidak diketahui.'
      if (error instanceof Error) {
        // If the error is an instance of Error, we can safely access .message
        errorMessage = error.message
      }
      console.error('Error creating transaction: ', error)
      showErrorAlert(`Gagal menyimpan transaksi: ${errorMessage}`)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <>
      {cart.length > 0 ? (
        <div>
          <p className="text-accent-silver text-center text-2xl font-bold">
            Keranjang Belanja
          </p>
          {cart.map((item) => (
            <div
              key={item.id}
              className="text-accent-silver mb-2 flex flex-col border-b border-b-blue-950 p-2"
            >
              <p className="text-xl font-semibold">{item.name}</p>
              <div className="flex flex-row justify-between">
                <p>Harga: {moneyFormat(item.price)}</p>
                <p>Jumlah: {item.quantity}</p>
                <p className="font-semibold">
                  Total: {moneyFormat(item.price * item.quantity)}
                </p>
              </div>
            </div>
          ))}
          <div className="text-accent-silver mb-6 flex flex-row justify-between border-b border-b-blue-950 p-2">
            <p>Total Harga: </p>
            <p className="font-semibold">{moneyFormat(totalPrice)}</p>
          </div>
          <div>
            <Input
              label="Customer"
              placeholder="Nama customer atau nomor meja"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />

            <p className="text-accent-silver mb-6 font-semibold">
              Jenis Pembayaran | {paymentType}
            </p>

            <div className="mb-6 flex flex-row gap-2">
              <button
                onClick={() => setPaymentType('qris')}
                className={`border-accent-silver text-accent-silver rounded-md border p-2 ${
                  paymentType === 'qris' ? 'border-primary-cta' : ''
                }`}
              >
                Qris
              </button>
              <button
                onClick={() => setPaymentType('tunai')}
                className={`border-accent-silver text-accent-silver rounded-md border p-2 ${
                  paymentType === 'tunai' ? 'border-primary-cta' : ''
                }`}
              >
                Tunai
              </button>
            </div>

            {paymentType === 'tunai' && (
              <>
                <Input
                  label="Pembayaran"
                  placeholder="Jumlah uang yang di terimah"
                  type="number"
                  value={payment}
                  onChange={(e) => setPayment(e.target.value)}
                />
                <div className="mb-6 flex flex-row gap-2">
                  <button
                    onClick={() => setPayment('20000')}
                    className="border-accent-silver text-accent-silver rounded-md border p-2"
                  >
                    {moneyFormat(20000)}
                  </button>
                  <button
                    onClick={() => setPayment('50000')}
                    className="border-accent-silver text-accent-silver rounded-md border p-2"
                  >
                    {moneyFormat(50000)}
                  </button>
                  <button
                    onClick={() => setPayment('100000')}
                    className="border-accent-silver text-accent-silver rounded-md border p-2"
                  >
                    {moneyFormat(100000)}
                  </button>
                </div>
                <Input
                  value={moneyFormat(returnMoney)}
                  readOnly
                  label="Uang kembalian"
                />
              </>
            )}
          </div>
          <Button onClick={handleCreateTranaction} disabled={isLoading}>
            {isLoading ? 'Memproses...' : 'Bayar'}
          </Button>
        </div>
      ) : (
        <p>Kosong</p>
      )}
    </>
  )
}

export default CartList
