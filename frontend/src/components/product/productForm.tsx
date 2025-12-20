'use client'

import { firestoreDb } from '@/config/firebase'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { useForm } from '@/hooks/useForm'
import { errorMessage } from '@/utils/errorMessage'
import { Product, newProduct } from '@/utils/interface'
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import { useEffect } from 'react'
import Button from '../button'
import Input from '../input'

const validateProduct = (values: Partial<Product>) => {
  const errors: Partial<Record<keyof newProduct | keyof Product, string>> = {}
  if (!values.name) {
    errors.name = 'Nama produk tidak boleh kosong'
  }
  if (!values.price) {
    errors.price = 'Harga tidak boleh kosong'
  } else if (isNaN(Number(values.price))) {
    errors.price = 'Harga harus berupa angka'
  }

  if (!values.stock) {
    errors.stock = 'stock tidak boleh kosong'
  } else if (isNaN(Number(values.stock))) {
    errors.stock = 'stock harus berupa angka'
  }
  return errors
}

interface ProductFormProps {
  product?: Product | null
  onSuccess?: () => void
}

const ProductForm = ({ product, onSuccess }: ProductFormProps) => {
  const { showErrorAlert, showSuccessAlert } = useAppDispatch()
  const {
    formData,
    errors,
    isSubmitting,
    handleChange,
    handleSubmit,
    setErrors,
    resetForm,
    setFormData,
  } = useForm<Partial<Product>>(
    {
      name: '',
      description: '',
      image: '',
      price: 0,
      stock: 0,
    },
    validateProduct
  )

  useEffect(() => {
    if (product) setFormData(product)
  }, [product, setFormData])

  const onSubmit = async (values: Partial<Product>) => {
    try {
      const newValue: Partial<Product> = {
        name: values.name,
        description: values.description,
        price: Number(values.price),
        stock: Number(values.stock),
      }

      if (product) {
        // Create price change history
        if (newValue.price !== undefined && product.price !== newValue.price) {
          const historyCollectionRef = collection(
            firestoreDb,
            'products',
            product.id,
            'history'
          )
          await addDoc(historyCollectionRef, {
            // productId tidak lagi diperlukan karena sudah berada di bawah produk
            type: 'price',
            previousValue: product.price,
            newValue: newValue.price,
            createdAt: serverTimestamp(),
          })
        }
        // Create stock change history
        if (newValue.stock !== undefined && product.stock !== newValue.stock) {
          const historyCollectionRef = collection(
            firestoreDb,
            'products',
            product.id,
            'history'
          )
          await addDoc(historyCollectionRef, {
            // productId tidak lagi diperlukan
            type: 'stock',
            previousValue: product.stock,
            newValue: newValue.stock,
            createdAt: serverTimestamp(),
          })
        }
        const productRef = doc(firestoreDb, 'products', product.id)
        await updateDoc(productRef, newValue)
        showSuccessAlert('Produk berhasil diperbarui!')
      } else {
        await addDoc(collection(firestoreDb, 'products'), newValue)
        showSuccessAlert('Produk berhasil ditambahkan!')
      }

      // Clear service worker cache
      if ('caches' in window) {
        const cacheNames = await caches.keys()
        await Promise.all(
          cacheNames.map((cacheName) => caches.delete(cacheName))
        )
      }

      resetForm()
      if (onSuccess) {
        onSuccess()
      }
    } catch (error) {
      const toastMessage = product
        ? 'Gagal memperbarui produk.'
        : 'Gagal menambahkan produk.'
      showErrorAlert(toastMessage)
      const message = errorMessage(error)
      setErrors((prev) => ({
        ...prev,
        form: message,
      }))
    }
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)}>
      <h2 className="text-accent-silver text-xl font-bold">
        {product ? 'Update Produk' : 'Tambah Produk Baru'}
      </h2>
      <Input
        label="Nama Produk"
        value={formData.name}
        name="name"
        onChange={handleChange}
        error={errors.name}
        id="product-name-input"
      />
      <Input
        label="Deskripsi"
        value={formData.description}
        name="description"
        onChange={handleChange}
        error={errors.description}
        id="product-description-input"
      />
      <Input
        label="Harga"
        value={formData.price || ''}
        name="price"
        onChange={handleChange}
        error={errors.price}
        id="product-price-input"
        type="number"
      />
      <Input
        label="stok"
        value={formData.stock || ''}
        name="stock"
        onChange={handleChange}
        error={errors.stock}
        id="product-stock-input"
        type="number"
      />

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting
          ? 'Menyimpan...'
          : product
            ? 'Update Produk'
            : 'Simpan Produk'}
      </Button>
    </form>
  )
}

export default ProductForm
