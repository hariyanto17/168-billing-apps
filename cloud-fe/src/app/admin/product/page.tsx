'use client'

import { useState } from 'react'
import Image from 'next/image'
import {
  useGetProductsQuery,
  useGetCategoriesQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useDeleteProductMutation,
  Product,
  ProductCategory,
} from '@/lib/redux/api/productApi'
import ProductInventoryModal from '@/components/product/ProductInventoryModal'
import CurrencyInput from '@/components/ui/CurrencyInput'

export default function ProductPage() {
  // State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '',
    imageUrl: '',
    categoryId: '',
    isAvailable: true,
    initialStock: '0',
  })
  const [inventoryProduct, setInventoryProduct] = useState<Product | null>(null)

  // API calls
  const { data: productsData, isLoading: isLoadingProducts, refetch: refetchProducts } = useGetProductsQuery()
  const { data: categoriesData, refetch: refetchCategories } = useGetCategoriesQuery()
  const [createProduct, { isLoading: isCreating }] = useCreateProductMutation()
  const [updateProduct, { isLoading: isUpdating }] = useUpdateProductMutation()
  const [deleteProduct] = useDeleteProductMutation()

  const products: Product[] = productsData?.data || []
  const categories: ProductCategory[] = categoriesData?.data || []
  const activeCategories = categories.filter((category) => category.isActive)

  // Open modal for new product
  const handleOpenModal = (product?: Product) => {
    if (product) {
      setEditingProduct(product)
      setFormData({
        name: product.name,
        description: product.description || '',
        price: product.price.toString(),
        imageUrl: product.imageUrl || '',
        categoryId: product.categoryId,
        isAvailable: product.isAvailable,
        initialStock: '0',
      })
    } else {
      setEditingProduct(null)
      setFormData({
        name: '',
        description: '',
        price: '',
        imageUrl: '',
        categoryId: activeCategories[0]?.id || '',
        isAvailable: true,
        initialStock: '0',
      })
    }
    setIsModalOpen(true)
  }

  // Close modal
  const handleCloseModal = () => {
    setIsModalOpen(false)
    setEditingProduct(null)
    setFormData({
      name: '',
      description: '',
      price: '',
      imageUrl: '',
      categoryId: '',
      isAvailable: true,
      initialStock: '0',
    })
  }

  // Submit form
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editingProduct) {
        await updateProduct({
          id: editingProduct.id,
          data: {
            name: formData.name,
            description: formData.description,
            price: parseFloat(formData.price),
            imageUrl: formData.imageUrl,
            categoryId: formData.categoryId,
            isAvailable: formData.isAvailable,
          },
        }).unwrap()
      } else {
        await createProduct({
          name: formData.name,
          description: formData.description,
          price: parseFloat(formData.price),
          imageUrl: formData.imageUrl,
          categoryId: formData.categoryId,
          isAvailable: formData.isAvailable,
          initialStock: Number.parseInt(formData.initialStock, 10),
        }).unwrap()
      }
      handleCloseModal()
      refetchProducts()
    } catch (error) {
      console.error('Failed to save product:', error)
      alert('Gagal menyimpan produk')
    }
  }

  // Delete product
  const handleDelete = async (id: string) => {
    if (!confirm('Apakah Anda yakin ingin menghapus produk ini?')) return
    try {
      await deleteProduct(id).unwrap()
      refetchProducts()
    } catch (error) {
      console.error('Failed to delete product:', error)
      alert('Gagal menghapus produk')
    }
  }

  // Toggle availability
  const toggleAvailability = async (product: Product) => {
    try {
      await updateProduct({
        id: product.id,
        data: { isAvailable: !product.isAvailable },
      }).unwrap()
      refetchProducts()
    } catch (error) {
      console.error('Failed to toggle availability:', error)
    }
  }

  // Format currency
  const formatRupiah = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
    }).format(amount)
  }

  // Get category name
  const getCategoryName = (categoryId: string) => {
    const category = categories.find((c) => c.id === categoryId)
    return category?.name || '-'
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Produk</h1>
          <p className="text-gray-400">Kelola produk</p>
        </div>
        <button
          onClick={() => handleOpenModal()}
          disabled={activeCategories.length === 0}
          className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-lg flex items-center gap-2"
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
              d="M12 4v16m8-8H4"
            />
          </svg>
          Tambah Produk
        </button>
      </div>

      {activeCategories.length === 0 && (
        <div className="bg-yellow-900/50 border border-yellow-700 rounded-lg p-4 mb-4">
          <p className="text-yellow-300">
            Silakan buat kategori produk terlebih dahulu di menu Kategori Produk
          </p>
        </div>
      )}
      {inventoryProduct && (
        <ProductInventoryModal
          product={products.find((item) => item.id === inventoryProduct.id) ?? inventoryProduct}
          onClose={() => setInventoryProduct(null)}
          onUpdated={refetchProducts}
        />
      )}

      {/* Products Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {isLoadingProducts ? (
          <div className="col-span-full text-center text-gray-400 py-8">
            Memuat...
          </div>
        ) : products.length === 0 ? (
          <div className="col-span-full text-center text-gray-400 py-8">
            Tidak ada produk
          </div>
        ) : (
          products.map((product) => (
            <div
              key={product.id}
              className={`bg-gray-800 rounded-xl overflow-hidden ${
                !product.isAvailable ? 'opacity-60' : ''
              }`}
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
                <div className="absolute top-2 right-2">
                  <span
                    className={`px-2 py-1 rounded text-xs font-medium ${
                      product.isAvailable
                        ? 'bg-green-600 text-white'
                        : 'bg-red-600 text-white'
                    }`}
                  >
                    {product.isAvailable ? 'Tersedia' : 'Tidak Tersedia'}
                  </span>
                </div>
              </div>
              <div className="p-4">
                <h3 className="font-semibold text-white truncate">
                  {product.name}
                </h3>
                <p className="text-gray-400 text-sm truncate">
                  {getCategoryName(product.categoryId)}
                </p>
                <p className="text-green-400 font-bold text-lg mt-1">
                  {formatRupiah(product.price)}
                </p>
                <p className="mt-1 text-sm text-gray-300">
                  Stok: {product.stockOnHand}
                </p>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => setInventoryProduct(product)}
                    className="px-3 py-2 bg-cyan-700 hover:bg-cyan-600 rounded text-white"
                  >
                    Stok
                  </button>
                  <button
                    onClick={() => toggleAvailability(product)}
                    className={`flex-1 py-2 rounded text-sm font-medium ${
                      product.isAvailable
                        ? 'bg-yellow-600 hover:bg-yellow-700 text-white'
                        : 'bg-green-600 hover:bg-green-700 text-white'
                    }`}
                  >
                    {product.isAvailable ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                  <button
                    onClick={() => handleOpenModal(product)}
                    className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded text-white"
                  >
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                      />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleDelete(product.id)}
                    className="px-3 py-2 bg-red-600 hover:bg-red-700 rounded text-white"
                  >
                    <svg
                      className="w-4 h-4"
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
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center overflow-y-auto">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md my-8 mx-4">
            <h2 className="text-xl font-bold text-white mb-4">
              {editingProduct ? 'Edit Produk' : 'Tambah Produk'}
            </h2>
            <form onSubmit={handleSubmit}>
              <div className="mb-4">
                <label className="block text-gray-400 text-sm mb-2">
                  Nama Produk
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg p-3 text-white focus:outline-none focus:border-blue-500"
                  required
                />
              </div>
              {!editingProduct && (
                <div className="mb-4">
                  <label className="block text-gray-400 text-sm mb-2">
                    Stok awal (opsional)
                  </label>
                  <input
                    type="number"
                    value={formData.initialStock}
                    onChange={(e) =>
                      setFormData({ ...formData, initialStock: e.target.value })
                    }
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg p-3 text-white focus:outline-none focus:border-blue-500"
                    min="0"
                    step="1"
                  />
                </div>
              )}
              <div className="mb-4">
                <label className="block text-gray-400 text-sm mb-2">
                  Kategori
                </label>
                <select
                  value={formData.categoryId}
                  onChange={(e) =>
                    setFormData({ ...formData, categoryId: e.target.value })
                  }
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg p-3 text-white focus:outline-none focus:border-blue-500"
                  required
                >
                  <option value="">Pilih Kategori</option>
                  {activeCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
              <CurrencyInput
                label="Harga"
                value={formData.price}
                onChange={(value) =>
                  setFormData({ ...formData, price: String(value) })
                }
                min={0}
                required
                className="mb-4"
              />
              <div className="mb-4">
                <label className="block text-gray-400 text-sm mb-2">
                  Deskripsi (opsional)
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg p-3 text-white focus:outline-none focus:border-blue-500"
                  rows={2}
                />
              </div>
              <div className="mb-4">
                <label className="block text-gray-400 text-sm mb-2">
                  URL Gambar (opsional)
                </label>
                <input
                  type="url"
                  value={formData.imageUrl}
                  onChange={(e) =>
                    setFormData({ ...formData, imageUrl: e.target.value })
                  }
                  placeholder="https://..."
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg p-3 text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="mb-6">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.isAvailable}
                    onChange={(e) =>
                      setFormData({ ...formData, isAvailable: e.target.checked })
                    }
                    className="w-5 h-5 rounded bg-gray-700 border-gray-600 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-white">Tersedia untuk dipesan</span>
                </label>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isCreating || isUpdating}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white py-3 rounded-lg"
                >
                  {isCreating || isUpdating ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
