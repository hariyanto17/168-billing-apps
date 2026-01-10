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
import DatePicker from '@/components/DatePicker'
import { toDDMMYYYY } from '@/utils/toYYYYMMDD'

const Contract = () => {
  const [showForm, setshowForm] = useState(true)
  const [focusDatepicker, setFocusDatepicker] = useState<string | undefined>(
    undefined
  )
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
          <Input
            label="Tanggal Pembuatan Kontrak"
            value={toDDMMYYYY(formData.createdAt)}
            name="createdAt"
            onChange={handleChange}
            error={errors.dob}
            onFocus={() => {
              console.log('focus')
              setFocusDatepicker('createdAt')
            }}
            readOnly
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
          <Input
            label="Tanggal Lahir"
            value={toDDMMYYYY(formData.dob)}
            name="dob"
            onChange={handleChange}
            error={errors.dob}
            onFocus={() => {
              console.log('focus')
              setFocusDatepicker('dob')
            }}
            readOnly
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
          <Input
            label="Tanggal Berlaku"
            value={toDDMMYYYY(formData.effectiveDate)}
            name="effectiveDate"
            onChange={handleChange}
            error={errors.dob}
            onFocus={() => {
              console.log('focus')
              setFocusDatepicker('effectiveDate')
            }}
            readOnly
          />
          <Input
            label="Tanggal Berakhir"
            value={toDDMMYYYY(formData.endDate)}
            name="endDate"
            onChange={handleChange}
            error={errors.dob}
            onFocus={() => {
              console.log('focus')
              setFocusDatepicker('endDate')
            }}
            readOnly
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

        {focusDatepicker !== undefined && (
          <div className="fixed inset-0 z-10 flex items-end justify-center bg-transparent">
            <DatePicker
              value={formData.dob}
              onCancel={() => setFocusDatepicker(undefined)}
              onConfirm={(d) => {
                console.log('focusDatepicker', focusDatepicker)
                setFormData((prev) => ({
                  ...prev,
                  [focusDatepicker]: d,
                }))
                setFocusDatepicker(undefined)
              }}
            />
          </div>
        )}
      </div>
    )
  }

  return (
    <div>
      <button
        className="text-accent-silver fixed right-8 bottom-8 rounded-md border border-purple-800 px-4 py-2 font-bold"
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
