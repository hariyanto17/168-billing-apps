import React from 'react'

const Price = () => {
  return (
    <section id="pricing" className="bg-gray-900 px-4 py-16">
      <div className="container mx-auto text-center">
        <h2 className="text-gradient mb-12 rounded-md p-2 text-4xl font-bold">
          Pilihan Harga Terbaik
        </h2>
        <div className="mx-auto grid max-w-4xl grid-cols-1 gap-8 md:grid-cols-2">
          <div className="card mx-auto max-w-xl p-8 text-gray-300 md:col-span-2">
            Tarif mengikuti konfigurasi meja yang berlaku. Hubungi kami untuk
            informasi harga dan reservasi.
          </div>
        </div>
        <p className="mt-8 text-gray-400">
          Tarif diperbarui sesuai konfigurasi meja yang berlaku.
        </p>
      </div>
    </section>
  )
}

export default Price
