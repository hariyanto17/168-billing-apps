'use client'

import Button from '@/components/button'
import Input from '@/components/input'
import Modal from '@/components/modal'
import { useErrorHandler } from '@/hooks/useErrorHandler'
import { useForm } from '@/hooks/useForm'
import {
  CreateNewPricingTierRequest,
  PricingTier,
  useCreatePriceTierMutation,
  useDeletePricingTierMutation,
  useGetPricingTiersQuery,
  useUpdatePricingTierMutation,
} from '@/lib/redux/api/pricingTierApi'
import { useMemo, useState } from 'react'
import { isError } from 'util'

type CreateNewPricingTierRequestStringified = {
  [K in keyof CreateNewPricingTierRequest]: string
}

const PricingTierAdminPage = () => {
  const { formData, setFormData, resetForm, handleChange, handleSubmit } =
    useForm<CreateNewPricingTierRequestStringified>({
      name: '',
      fromHour: '',
      toHour: '',
      price: '',
    })
  const [editingId, setEditingId] = useState<string | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [mutate, { isError: isCreateError, error: createError }] =
    useCreatePriceTierMutation()
  const [deletePricingTier, { isError: isDeleteError, error: deleteError }] =
    useDeletePricingTierMutation()
  const [updatePricingTier, { isError: isUpdateError, error: updateError }] =
    useUpdatePricingTierMutation()
  const {
    data,
    isError: isGetPricingTierError,
    error: getPricingTierError,
  } = useGetPricingTiersQuery()

  useErrorHandler(
    isCreateError || isDeleteError || isUpdateError || isGetPricingTierError,
    createError || deleteError || updateError || getPricingTierError
  )

  const pricingTiers = useMemo(() => data?.data || [], [data])

  const onSubmit = async (value: CreateNewPricingTierRequestStringified) => {
    const newValue: CreateNewPricingTierRequest = {
      name: value.name,
      fromHour: Number(value.fromHour),
      toHour: Number(value.toHour),
      price: Number(value.price),
    }

    if (editingId) {
      await updatePricingTier({ id: editingId, data: newValue }).unwrap()
    } else {
      await mutate(newValue).unwrap()
    }
    handleCloseModal()
  }

  const handleCreate = () => {
    resetForm()
    setEditingId(null)
    setIsModalOpen(true)
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    resetForm()
    setEditingId(null)
  }

  const handleEdit = (tier: PricingTier) => {
    setFormData({
      name: tier.name,
      fromHour: tier.fromHour.toString(),
      toHour: tier.toHour.toString(),
      price: tier.price.toString(),
    })
    setEditingId(tier.id)
    setIsModalOpen(true)
  }

  const handleDelete = async (id: string) => {
    await deletePricingTier(id)
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-accent-silver w-full flex-1 text-2xl font-bold">
          Pengaturan Harga
        </h1>
        <Button
          extraClasses="max-w-2xs px-3 py-1 text-sm"
          onClick={handleCreate}
        >
          Harga Baru
        </Button>
      </div>
      <div>
        <h1 className="text-accent-silver mb-4 text-2xl font-bold">
          List Harga
        </h1>
        {pricingTiers.map((tier) => (
          <div
            key={tier.id}
            className="mb-4 flex items-center justify-between rounded-lg border p-4 shadow-sm"
          >
            <div>
              <h2 className="text-accent-silver text-xl font-semibold">
                {tier.name}
              </h2>
              <div className="mt-2 text-sm text-gray-400">
                From: {tier.fromHour} - To: {tier.toHour} - Price: {tier.price}
              </div>
            </div>
            <div>
              <button
                type="button"
                className="mr-2 rounded p-2 text-blue-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                onClick={() => handleEdit(tier)}
                aria-label="Edit"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path d="M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z" />
                  <path
                    fillRule="evenodd"
                    d="M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
              <button
                type="button"
                className="rounded p-2 text-red-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                onClick={() => handleDelete(tier.id)}
                aria-label="Delete"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V8z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
            </div>
          </div>
        ))}
      </div>
      <Modal show={isModalOpen} onClose={handleCloseModal}>
        <h1 className="text-accent-silver mb-4 text-2xl font-bold">
          {editingId ? 'Update Price Tier' : 'Create New Price Tier'}
        </h1>
        <form onSubmit={handleSubmit(onSubmit)}>
          <Input
            label="Name"
            value={formData.name || ''}
            name="name"
            onChange={handleChange}
          />
          <Input
            label="From Hour"
            type="number"
            placeholder="From Hour"
            name="fromHour"
            value={formData.fromHour || ''}
            onChange={handleChange}
          />
          <Input
            label="To Hour"
            type="number"
            placeholder="To Hour"
            name="toHour"
            value={formData.toHour || ''}
            onChange={handleChange}
          />
          <Input
            label="Price"
            type="number"
            placeholder="Price"
            name="price"
            value={formData.price || ''}
            onChange={handleChange}
          />
          <div className="mt-4 flex gap-2">
            <Button extraClasses="px-3 py-1 text-sm" type="submit">
              {editingId ? 'Update' : 'Create'}
            </Button>
            <Button
              type="button"
              extraClasses="bg-gray-500 px-3 py-1 text-sm"
              onClick={handleCloseModal}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

export default PricingTierAdminPage
