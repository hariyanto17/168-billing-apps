'use client'

import EmployeeContract from '@/components/EmployeeContract'
import { EmployeeRole, FormEmployeeContract } from '@/utils/interface'
import { PDFViewer } from '@react-pdf/renderer'
import { useCallback, useEffect, useState } from 'react'
import { useForm } from '@/hooks/useForm'
import { useSelector } from 'react-redux'
import { RootState } from '@/lib/redux/store'
import Input from '@/components/input'
import Button from '@/components/button'
import InputSelect from '@/components/inputSelect'
import DateTimePicker from '@/components/ui/DateTimePicker'

type ContractDateField = 'createdAt' | 'dob' | 'effectiveDate' | 'endDate'

const toDatePickerValue = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const parseDatePickerValue = (value: string | null) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null

  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return date
}

const Contract = () => {
  const [showForm, setshowForm] = useState(true)
  const [imageUrl, setImageUrl] = useState('')
  const [isMobile, setIsMobile] = useState(false)
  const { currentUser } = useSelector((state: RootState) => state.user)

  const {
    formData,
    errors,
    isSubmitting,
    handleChange,
    handleSubmit,
    setErrors,
    resetForm,
    setFormData,
  } = useForm<FormEmployeeContract>({
    createdAt: new Date(),
    creator: currentUser.name,
    creatorJobTitle: 'Manager',
    employeeName: '',
    employeeRole: 'RACKER',
    dob: new Date(),
    PlaceofBirth: '',
    address: '',
    idNumber: '',
    effectiveDate: new Date(),
    endDate: new Date(),
    salary: 1000000,
  })

  const handleContractDateChange = (
    field: ContractDateField,
    value: string | null
  ) => {
    const date = parseDatePickerValue(value)
    if (!date) return
    setFormData((previous) => ({ ...previous, [field]: date }))
  }

  useEffect(() => {
    const appLogoUrl = `${window.location.origin}/images/app-logo.png`
    setImageUrl(appLogoUrl)
    setIsMobile(window.innerWidth <= 768)
  }, [])

  const onSubmit = useCallback(async () => {
    if (isMobile) {
      try {
        const response = await fetch('/api/downloadPdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ formData, appLogoUrl: imageUrl }),
        })
        if (!response.ok) throw new Error('Gagal download PDF')
        const blob = await response.blob()
        const url = window.URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.setAttribute(
          'download',
          `Kontrak-Kerja-${formData.employeeName}.pdf`
        )
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.URL.revokeObjectURL(url)
      } catch (error) {
        console.error('Gagal mendownload PDF:', error)
      }
      return
    }
    setshowForm(false)
  }, [isMobile, formData, imageUrl])

  if (!imageUrl) return null

  if (showForm) {
    return (
      <div className="bg-secondary-dark flex w-full max-w-md flex-col rounded-xl p-8 shadow-lg">
        <div className="pb-6 text-center">
          <h1 className="text-accent-silver mb-2 text-3xl font-bold">
            Kontrak karyawan
          </h1>
          <p className="text-sm font-normal text-gray-400">
            Buat kontrak untuk karyawan anda
          </p>
        </div>
        <form
          className="mb-5 flex flex-col gap-5"
          onSubmit={handleSubmit(onSubmit)}
        >
          <DateTimePicker
            mode="date"
            label="Tanggal Pembuatan Kontrak"
            value={toDatePickerValue(formData.createdAt)}
            onChange={(value) => handleContractDateChange('createdAt', value)}
            error={errors.createdAt}
            required
          />
          <Input
            label="Penanggung jawab"
            value={formData.creator}
            name="creator"
            onChange={handleChange}
            error={errors.creator}
          />
          <InputSelect
            label="Jabatan"
            value={formData.creatorJobTitle}
            onChange={(e) =>
              setFormData((prev) => ({
                ...prev,
                creatorJobTitle: e.target.value as
                  | 'Chief Executive Officer'
                  | 'Manager',
              }))
            }
            error={errors.creatorJobTitle}
          >
            <option value="Chief Executive Officer">
              Chief Executive Officer
            </option>
            <option value="Manager">Manager</option>
          </InputSelect>
          <Input
            label="Nama Karyawan"
            value={formData.employeeName}
            name="employeeName"
            onChange={handleChange}
            error={errors.employeeName}
          />
          <InputSelect
            label="Jabatan Karyawan"
            value={formData.employeeRole}
            onChange={(e) =>
              setFormData((prev) => ({
                ...prev,
                employeeRole: e.target.value as EmployeeRole,
              }))
            }
            error={errors.employeeRole}
          >
            <option value="RACKER">Racker</option>
            <option value="WAITERS">Waiters</option>
            <option value="OB">Office Boy</option>
            <option value="BARISTA">Barista</option>
          </InputSelect>

          <Input
            label="Tempat Lahir"
            value={formData.PlaceofBirth}
            name="PlaceofBirth"
            onChange={handleChange}
            error={errors.PlaceofBirth}
          />
          <DateTimePicker
            mode="date"
            label="Tanggal Lahir"
            value={toDatePickerValue(formData.dob)}
            onChange={(value) => handleContractDateChange('dob', value)}
            error={errors.dob}
            required
          />
          <Input
            label="Alamat"
            value={formData.address}
            name="address"
            onChange={handleChange}
            error={errors.address}
          />
          <Input
            label="Nomor KTP"
            value={formData.idNumber}
            name="idNumber"
            onChange={handleChange}
            error={errors.idNumber}
          />
          <DateTimePicker
            mode="date"
            label="Tanggal Berlaku"
            value={toDatePickerValue(formData.effectiveDate)}
            onChange={(value) =>
              handleContractDateChange('effectiveDate', value)
            }
            error={errors.effectiveDate}
            required
          />
          <DateTimePicker
            mode="date"
            label="Tanggal Berakhir"
            value={toDatePickerValue(formData.endDate)}
            onChange={(value) => handleContractDateChange('endDate', value)}
            error={errors.endDate}
            required
          />
          <Input
            label="Gaji Pokok"
            value={formData.salary}
            name="salary"
            onChange={handleChange}
            error={errors.salary}
          />

          <Button type="submit">
            {isSubmitting ? 'Tunggu sebentar' : 'Buat Kontrak'}
          </Button>
        </form>
      </div>
    )
  }

  return (
    <div>
      <button
        className="text-accent-silver fixed right-8 bottom-8 rounded-md border border-cyan-800 px-4 py-2 font-bold transition hover:border-cyan-400 hover:text-cyan-200"
        onClick={() => {
          setshowForm(true)
          resetForm()
        }}
      >
        Buat Lagi
      </button>
      <div className="mb-6" />
      <PDFViewer style={{ width: '100%', height: '80vh' }}>
        <EmployeeContract appLogoUrl={imageUrl} formData={formData} />
      </PDFViewer>
    </div>
  )
}

export default Contract
