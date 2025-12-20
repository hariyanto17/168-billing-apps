'use client'

import { firestoreDb } from '@/config/firebase'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { Product } from '@/utils/interface'
import { deleteDoc, doc } from 'firebase/firestore'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import Button from '../button'
import Modal from '../modal'
import ProductForm from './productForm'
import Input from '../input'
import ProductCard from '../productCard'

interface ProductComponentProps {
  products: Product[]
  error?: string
}

const ProductComponent = ({ products, error }: ProductComponentProps) => {
  const router = useRouter()
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()

  const [showAddProductModal, setshowAddProductModal] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  const handleSuccess = () => {
    setshowAddProductModal(false)
    setSelectedProduct(null)
    router.refresh()
  }

  const handleUpdate = (product: Product) => {
    setSelectedProduct(product)
    setshowAddProductModal(true)
  }

  const handleNewProduct = () => {
    setSelectedProduct(null)
    setshowAddProductModal(true)
  }

  const handleDelete = async (id: string) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus produk ini?')) {
      try {
        await deleteDoc(doc(firestoreDb, 'products', id))
        showSuccessAlert('Produk berhasil dihapus!')

        // Clear service worker cache
        if ('caches' in window) {
          const cacheNames = await caches.keys()
          await Promise.all(
            cacheNames.map((cacheName) => caches.delete(cacheName))
          )
        }

        // Refresh the page to fetch fresh data
        router.refresh()
      } catch (error) {
        console.error('Error deleting product:', error)
        showErrorAlert('Gagal menghapus produk.')
      }
    }
  }

  const render = () => {
    if (error) {
      return <div className="text-red-500">Error: {error}</div>
    }

    const filteredProducts = products.filter((product) =>
      product.name.toLowerCase().includes(searchQuery.toLowerCase())
    )

    if (products.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center gap-4">
          <p className="text-accent-silver text-xl font-bold">
            Anda belum memiliki product
          </p>
          <div>
            <Button onClick={handleNewProduct}>Tambah Product</Button>
          </div>
        </div>
      )
    }

    return (
      <div className="container mx-auto py-2">
        <div className="mb-4 flex flex-col justify-between gap-3 md:mb-0.5 md:flex-row md:items-center">
          <div className="w-full max-w-3xl">
            <Input
              label="Cari produk..."
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="min-w-48">
            <Button onClick={handleNewProduct}>Tambah Product</Button>
          </div>
        </div>
        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                {...product}
                type="admin"
                onUpdate={handleUpdate}
                onDelete={handleDelete}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-4 py-10">
            <p className="text-accent-silver text-xl font-bold">
              Produk tidak ditemukan.
            </p>
            <p className="text-gray-400">
              Coba kata kunci pencarian yang lain.
            </p>
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <div className="mb-4 flex justify-end"></div>
      {render()}
      <Modal
        show={showAddProductModal}
        onClose={() => {
          setshowAddProductModal(false)
          setSelectedProduct(null)
        }}
      >
        <ProductForm onSuccess={handleSuccess} product={selectedProduct} />
      </Modal>
    </>
  )
}

export default ProductComponent
