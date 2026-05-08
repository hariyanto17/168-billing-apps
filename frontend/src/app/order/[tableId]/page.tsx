'use client'

import { useState, useMemo } from 'react'
import { useParams } from 'next/navigation'
import Image from 'next/image'
import {
  useGetCategoriesQuery,
  useGetProductsQuery,
  useCreateOrderMutation,
  Product,
  ProductCategory,
} from '@/lib/redux/api/productApi'

// Cart item type
interface CartItem {
  product: Product
  quantity: number
}

export default function OrderPage() {
  const params = useParams()
  const tableId = params.tableId as string

  // State
  const [cart, setCart] = useState<CartItem[]>([])
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [note, setNote] = useState('')
  const [paymentType, setPaymentType] = useState('tunai')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [orderSuccess, setOrderSuccess] = useState(false)
  const [showCart, setShowCart] = useState(false)

  // API calls
  const { data: categoriesData } = useGetCategoriesQuery()
  const { data: productsData } = useGetProductsQuery()
  const [createOrder] = useCreateOrderMutation()

  const categories: ProductCategory[] = categoriesData?.data || []
  const products: Product[] = productsData?.data || []

  // Filter products by selected category and search query
  const filteredProducts = useMemo(() => {
    let result = products.filter((p) => p.isAvailable)
    
    if (selectedCategory) {
      result = result.filter((p) => p.categoryId === selectedCategory)
    }
    
    if (searchQuery) {
      const query = searchQuery.toLowerCase()
      result = result.filter((p) => p.name.toLowerCase().includes(query))
    }
    
    return result
  }, [products, selectedCategory, searchQuery])

  // Calculate total
  const totalAmount = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  }, [cart])

  // Format currency
  const formatRupiah = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
    }).format(amount)
  }

  // Add to cart
  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id)
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        )
      }
      return [...prev, { product, quantity: 1 }]
    })
  }

  // Remove from cart
  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId))
  }

  // Update quantity
  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity < 1) {
      removeFromCart(productId)
      return
    }
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, quantity } : item
      )
    )
  }

  // Submit order
  const handleSubmitOrder = async () => {
    if (cart.length === 0) return

    setIsSubmitting(true)
    try {
      const orderData = {
        tableId,
        note: note || undefined,
        paymentType,
        items: cart.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
          price: item.product.price,
        })),
      }

      await createOrder(orderData).unwrap()
      setOrderSuccess(true)
      setCart([])
      setNote('')
      setPaymentType('tunai')
      setShowCart(false)
    } catch (error) {
      console.error('Failed to create order:', error)
      alert('Gagal membuat pesanan. Silakan coba lagi.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Show success message
  if (orderSuccess) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
        <div className="bg-gray-800 rounded-xl p-8 max-w-md w-full text-center">
          <div className="mb-4">
            <svg
              className="w-20 h-20 text-green-500 mx-auto"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">
            Pesanan Berhasil!
          </h1>
          <p className="text-gray-400 mb-6">
            Pesanan Anda telah dikirim ke kasir. Mohon tunggu sebentar.
          </p>
          <button
            onClick={() => setOrderSuccess(false)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-lg w-full transition"
          >
            Buat Pesanan Lain
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-900 pb-24">
      {/* Header */}
      <header className="bg-gray-800 sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h1 className="text-xl font-bold text-white">168 Billiard Cafe</h1>
              <p className="text-gray-400 text-sm">Meja: {tableId}</p>
            </div>
          </div>
          {/* Search Input */}
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari produk..."
              className="w-full bg-gray-700 border border-gray-600 rounded-lg pl-10 pr-4 py-2 text-white placeholder-gray-400 focus:outline-none focus:border-blue-500"
            />
            <svg
              className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>
        </div>
      </header>

      {/* Category Tabs */}
      <div className="bg-gray-800 border-b border-gray-700 sticky top-24 z-10">
        <div className="container mx-auto px-4 py-3 overflow-x-auto">
          <div className="flex gap-2 min-w-max">
            <button
              onClick={() => setSelectedCategory(null)}
              className={`px-4 py-2 rounded-lg font-medium transition ${
                selectedCategory === null
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              Semua
            </button>
            {categories.map((category) => (
              <button
                key={category.id}
                onClick={() => setSelectedCategory(category.id)}
                className={`px-4 py-2 rounded-lg font-medium transition whitespace-nowrap ${
                  selectedCategory === category.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                }`}
              >
                {category.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Products Grid */}
      <main className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {filteredProducts.map((product) => {
            const cartItem = cart.find((item) => item.product.id === product.id)
            const quantity = cartItem?.quantity || 0

            return (
              <div
                key={product.id}
                className="bg-gray-800 rounded-xl overflow-hidden hover:bg-gray-750 transition"
              >
                <div className="aspect-square relative bg-gray-700">
                  {product.imageUrl ? (
                    <Image
                      src={product.imageUrl}
                      alt={product.name}
                      fill
                      className="object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <svg
                        className="w-12 h-12 text-gray-600"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                        />
                      </svg>
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <h3 className="font-semibold text-white truncate">
                    {product.name}
                  </h3>
                  <p className="text-green-400 font-bold mb-2">
                    {formatRupiah(product.price)}
                  </p>
                  {/* Counter */}
                  <div className="flex items-center justify-center gap-2">
                    <button
                      onClick={() => quantity > 0 ? updateQuantity(product.id, quantity - 1) : removeFromCart(product.id)}
                      className="w-8 h-8 bg-gray-700 hover:bg-gray-600 rounded flex items-center justify-center text-white transition"
                    >
                      -
                    </button>
                    <span className="text-white w-8 text-center font-medium">
                      {quantity}
                    </span>
                    <button
                      onClick={() => quantity > 0 ? updateQuantity(product.id, quantity + 1) : addToCart(product)}
                      className="w-8 h-8 bg-blue-600 hover:bg-blue-700 rounded flex items-center justify-center text-white transition"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {filteredProducts.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-500">Tidak ada produk tersedia</p>
          </div>
        )}
      </main>

      {/* Bottom Cart Button */}
      {cart.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 bg-gray-800 border-t border-gray-700 p-4 z-10">
          <button
            onClick={() => setShowCart(true)}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-lg flex items-center justify-between transition"
          >
            <div className="flex items-center gap-3">
              <div className="relative">
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
                  />
                </svg>
                <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center">
                  {cart.reduce((sum, item) => sum + item.quantity, 0)}
                </span>
              </div>
              <span>Lihat Keranjang</span>
            </div>
            <span className="font-bold">{formatRupiah(totalAmount)}</span>
          </button>
        </div>
      )}

      {/* Cart Modal */}
      {showCart && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end md:items-center justify-center">
          <div className="bg-gray-800 w-full max-w-lg max-h-[80vh] rounded-t-2xl md:rounded-2xl flex flex-col">
            {/* Cart Header */}
            <div className="flex items-center justify-between p-4 border-b border-gray-700">
              <h2 className="text-xl font-bold text-white">Keranjang</h2>
              <button
                onClick={() => setShowCart(false)}
                className="p-2 text-gray-400 hover:text-white"
              >
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {/* Cart Items */}
            <div className="flex-1 overflow-y-auto p-4">
              {cart.length === 0 ? (
                <p className="text-center text-gray-500 py-8">
                  Keranjang kosong
                </p>
              ) : (
                <div className="space-y-3">
                  {cart.map((item) => (
                    <div
                      key={item.product.id}
                      className="flex items-center gap-3 bg-gray-700 rounded-lg p-3"
                    >
                      <div className="flex-1">
                        <h4 className="font-medium text-white">
                          {item.product.name}
                        </h4>
                        <p className="text-green-400 text-sm">
                          {formatRupiah(item.product.price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() =>
                            updateQuantity(item.product.id, item.quantity - 1)
                          }
                          className="w-8 h-8 bg-gray-600 rounded flex items-center justify-center text-white"
                        >
                          -
                        </button>
                        <span className="text-white w-6 text-center">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() =>
                            updateQuantity(item.product.id, item.quantity + 1)
                          }
                          className="w-8 h-8 bg-gray-600 rounded flex items-center justify-center text-white"
                        >
                          +
                        </button>
                      </div>
                      <button
                        onClick={() => removeFromCart(item.product.id)}
                        className="p-2 text-red-400 hover:text-red-300"
                      >
                        <svg
                          className="w-5 h-5"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Cart Footer */}
            {cart.length > 0 && (
              <div className="p-4 border-t border-gray-700">
                {/* Note Input */}
                <div className="mb-4">
                  <label className="block text-gray-400 text-sm mb-2">
                    Catatan (opsional)
                  </label>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Contoh: tanpa es, lebih manis, dll"
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg p-3 text-white placeholder-gray-400 focus:outline-none focus:border-blue-500"
                    rows={2}
                  />
                </div>

                {/* Payment Type Selection */}
                <div className="mb-4">
                  <label className="block text-gray-400 text-sm mb-2">
                    Metode Pembayaran
                  </label>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setPaymentType('tunai')}
                      className={`w-full flex items-center gap-3 p-3 rounded-lg cursor-pointer transition ${
                        paymentType === 'tunai'
                          ? 'bg-green-900/30 border-2 border-green-500'
                          : 'bg-gray-700 border-2 border-transparent hover:bg-gray-650'
                      }`}
                    >
                      <div className="flex-1 text-left">
                        <span className="text-white font-medium">Tunai</span>
                        <p className="text-gray-400 text-xs">Bayar langsung di kasir</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentType('qris')}
                      className={`w-full flex items-center gap-3 p-3 rounded-lg cursor-pointer transition ${
                        paymentType === 'qris'
                          ? 'bg-green-900/30 border-2 border-green-500'
                          : 'bg-gray-700 border-2 border-transparent hover:bg-gray-650'
                      }`}
                    >
                      <div className="flex-1 text-left">
                        <span className="text-white font-medium">QRIS</span>
                        <p className="text-gray-400 text-xs">Waiters akan membawakan QRIS saat mengantar makanan</p>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Total */}
                <div className="flex items-center justify-between mb-4">
                  <span className="text-gray-400">Total</span>
                  <span className="text-2xl font-bold text-green-400">
                    {formatRupiah(totalAmount)}
                  </span>
                </div>

                {/* Submit Button */}
                <button
                  onClick={handleSubmitOrder}
                  disabled={isSubmitting}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white font-semibold py-3 rounded-lg transition"
                >
                  {isSubmitting ? 'Mengirim...' : 'Pesan Sekarang'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
