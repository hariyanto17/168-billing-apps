'use client'

import { Product } from '@/utils/interface'
import Input from '../input'
import { useState } from 'react'
import ProductCard from '../productCard'
import Button from '../button'
import Modal from '../modal'
import CartList from './CartList'

interface CashierComponentProps {
  products: Product[]
  onRefresh: () => void
  isRefreshing: boolean
}

const CasierComponent = ({
  products,
  onRefresh,
  isRefreshing,
}: CashierComponentProps) => {
  const [searchQuery, setSearchQuery] = useState('')
  const [showCartModal, setshowCartModal] = useState(false)

  const render = () => {
    const filteredProducts = products.filter((product) =>
      product.name.toLowerCase().includes(searchQuery.toLowerCase())
    )

    if (products.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center gap-4">
          <p className="text-accent-silver text-xl font-bold">
            Anda belum memiliki product
          </p>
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
          <div className="flex min-w-48 gap-2">
            <Button onClick={onRefresh} disabled={isRefreshing}>
              {isRefreshing ? 'Memperbarui...' : 'Perbarui'}
            </Button>
            <Button onClick={() => setshowCartModal(true)}>keranjang</Button>
          </div>
        </div>
        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} {...product} type="cashier" />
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
        show={showCartModal}
        onClose={() => {
          setshowCartModal(false)
        }}
      >
        <CartList />
      </Modal>
    </>
  )
}

export default CasierComponent
