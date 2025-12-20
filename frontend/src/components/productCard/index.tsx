'use client'

import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import { Product } from '@/utils/interface'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useMemo } from 'react'
import { useSelector } from 'react-redux'
import { moneyFormat } from '@/utils/moneyFormat'

interface CashierProductCardProps extends Product {
  type: 'cashier'
}

interface AdminProductCardProps extends Product {
  type: 'admin'
  onUpdate: (product: Product) => void
  onDelete: (id: string) => void
}

const ProductCard = (
  props: AdminProductCardProps | CashierProductCardProps
) => {
  const { id, name, price, stock, image } = props
  const router = useRouter()
  const productImage = useMemo(
    () => (image ? image : '/images/dummy-product.png'),
    []
  )
  const {
    showSuccessAlert,
    addProductToCart,
    incrementProductQuantity,
    decrementProductQuantity,
    showWarningAlert,
  } = useAppDispatch()

  const cartItem = useSelector((state: RootState) =>
    state.cart.cart.find((item) => item.id === id)
  )
  const quantity = cartItem?.quantity ?? 0

  const handleAddToCart = () => {
    addProductToCart(props)
    showSuccessAlert(`${name} ditambahkan ke keranjang`)
  }

  const handleIncrement = () => {
    if (quantity >= stock) {
      showWarningAlert(
        'Stok tidak mencukupi',
        `Sisa stok untuk ${name} hanya ${stock}.`
      )
      return
    }
    incrementProductQuantity(id)
  }

  const handleDecrement = () => {
    decrementProductQuantity(id)
  }

  const handleCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // Mencegah navigasi jika yang diklik adalah tombol di dalam card
    if ((e.target as HTMLElement).closest('button')) {
      return
    }

    if (props.type === 'admin') {
      router.push(`/admin/product-history/${id}`)
    }
  }

  return (
    <div
      className={`card relative flex flex-col justify-between rounded-lg p-4 shadow-md transition-all duration-300 hover:shadow-xl ${props.type === 'admin' ? 'cursor-pointer' : ''}`}
      onClick={handleCardClick}
    >
      <div className="bg-primary-cta flex justify-center rounded-md">
        <Image src={productImage} alt="productImage" width={120} height={120} />
      </div>
      <div>
        <h3 className="text-accent-silver mb-2 text-xl font-semibold">
          {name}
        </h3>
        <div className="text-accent-silver mb-4 space-y-1 text-sm">
          <p className="text-accent-silver text-md mb-2 font-semibold">
            {moneyFormat(price)}
          </p>
          <p className="text-sm text-gray-300">Stok: {stock}</p>
          <div className="border-b-2 border-b-blue-950" />
        </div>
      </div>
      {props.type === 'admin' && (
        <div className="bg-secondary-dark flex items-center justify-end gap-2 rounded-md rounded-t-none rounded-b-none p-1">
          <button
            onClick={() => props.onUpdate(props)}
            aria-label="Update Produk"
            className="rounded-md border p-1 text-blue-500 hover:bg-blue-500/10"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="1.5"
              stroke="currentColor"
              className="h-4 w-4"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125"
              />
            </svg>
          </button>
          <button
            onClick={() => props.onDelete(id)}
            aria-label="Hapus Produk"
            className="rounded-md border p-1 text-red-500 hover:bg-red-500/10"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="1.5"
              stroke="currentColor"
              className="h-4 w-4"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.134-2.033-2.134H8.033C6.91 2.75 6 3.704 6 4.884v.916m7.5 0a48.667 48.667 0 00-7.5 0"
              />
            </svg>
          </button>
        </div>
      )}
      {props.type === 'cashier' && (
        <>
          {quantity === 0 ? (
            stock === 0 ? (
              <p className="text-xl font-bold text-red-600">Stok Habis</p>
            ) : (
              <button
                className="text-accent-silver rounded-xl border border-gray-600 p-2"
                onClick={handleAddToCart}
                disabled={stock === 0}
              >
                Tambah ke Keranjang
              </button>
            )
          ) : (
            <div className="flex items-center justify-evenly gap-2">
              <button
                onClick={handleDecrement}
                className="text-accent-silver border-accent-silver rounded-sm border px-2.5 py-0.5 font-extrabold"
              >
                -
              </button>
              <span className="text-accent-silver rounded-sm px-2 py-0.5 font-semibold">
                {quantity}
              </span>
              <button
                onClick={handleIncrement}
                className="text-accent-silver border-accent-silver rounded-sm border px-2.5 py-0.5 font-extrabold"
              >
                +
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default ProductCard
