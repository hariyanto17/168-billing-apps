import { FormEmployeeContract } from '@/utils/interface'
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import Footer from './Footer'
import Header from './Header'
import { roleConfig } from './roleConfig'
import Watermarks from './Watermark'
import { getSafeDate } from '@/utils/getSafeDate'

const styles = StyleSheet.create({
  page: {
    paddingTop: 100,
    paddingBottom: 40,
    paddingHorizontal: 40,
    fontSize: 11,
    lineHeight: 1.6,
    fontFamily: 'Helvetica',
  },
  title: {
    fontSize: 14,
    textAlign: 'center',
    fontWeight: 'bold',
    marginBottom: 8,
  },
  subtitle: {
    textAlign: 'center',
    marginBottom: 12,
  },
  section: {
    marginBottom: 10,
  },
  bold: {
    fontWeight: 'bold',
  },
  bab: {
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 10,
  },
  listItem: {
    marginLeft: 12,
  },
  signatureWrapper: {
    marginTop: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  signatureBlock: {
    width: '40%',
    textAlign: 'center',
  },
  watermark: {
    position: 'absolute',
  },
  row: {
    flexDirection: 'row',
  },
  label: {
    width: 140,
  },
})

const getMonthDifference = (startDate: Date, endDate: Date) => {
  return (
    endDate.getMonth() -
    startDate.getMonth() +
    12 * (endDate.getFullYear() - startDate.getFullYear())
  )
}

const formatIDR = (value: number | string) => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number(value))
}

type ContractPreviewProps = {
  appLogoUrl: string
  formData: FormEmployeeContract
}

const EmployeeContract = ({ appLogoUrl, formData }: ContractPreviewProps) => {
  const { title, duties, sop } = roleConfig[formData.employeeRole]
  return (
    <Document>
      <Page size="FOLIO" style={styles.page}>
        <Header logo={appLogoUrl} title={title} />
        <Watermarks logo={appLogoUrl} />
        <View style={styles.section}>
          <Text>
            Perjanjian Kerjasama ini dibuat di Bone pada hari{' '}
            {getSafeDate(formData.createdAt).toLocaleDateString('id-ID', {
              weekday: 'long',
            })}{' '}
            tanggal {getSafeDate(formData.createdAt).getDate()} bulan{' '}
            {getSafeDate(formData.createdAt).toLocaleDateString('id-ID', {
              month: 'long',
            })}{' '}
            tahun {getSafeDate(formData.createdAt).getFullYear()}, oleh dan
            antara
          </Text>
        </View>
        {/* PIHAK PERTAMA */}
        <View style={styles.section}>
          <Text style={styles.bold}>Pihak Pertama (Perusahaan)</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Nama</Text>
            <Text>: {formData.creator}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Jawaban</Text>
            <Text>: {formData.creatorJobTitle}</Text>
          </View>
        </View>
        <Text style={{ marginBottom: 10 }}>
          Dalam hal ini bertindak untuk dan atas nama Perusahaan, yang
          selanjutnya disebut <Text style={styles.bold}>Pihak Pertama</Text>,
          dengan
        </Text>

        {/* PIHAK KEDUA */}
        <View style={styles.section}>
          <Text style={styles.bold}>Pihak Kedua (Karyawan)</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Nama</Text>
            <Text>: {formData.employeeName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Tempat/Tgl Lahir</Text>
            <Text>
              : {formData.PlaceofBirth} /{' '}
              {getSafeDate(formData.dob).toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Alamat</Text>
            <Text>: {formData.address}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>No. KTP</Text>
            <Text>: {formData.idNumber}</Text>
          </View>
        </View>

        <Text style={{ marginBottom: 10 }}>
          Dalam hal ini bertindak untuk dan atas nama diri sendiri sebagai
          Pekerja Kontrak, yang selanjutnya disebut{' '}
          <Text style={styles.bold}>Pihak Kedua</Text>
        </Text>
        <Text style={{ marginBottom: 10 }}>
          Pihak Pertama dan Pihak Kedua secara bersama-sama selanjutnya
          disebutsebagai Para Pihak.
        </Text>

        <Text style={{ marginBottom: 10 }}>
          Para Pihak sepakat untuk mengadakan dan saling mengikatkan diri
          kedalam Perjanjian Kerja Waktu Tertentu yang selanjutnya cukup
          disingkat “Perjanjian” dengan ketentuan seperti tersebut dalam pasal-
          pasal sebagai berikut:
        </Text>

        {/* PASAL 1 */}
        <View style={styles.section}>
          <View style={styles.bab}>
            <Text style={styles.bold}>Pasal 1</Text>
            <Text style={styles.bold}>Status dan Masa Kerja</Text>
          </View>
          <Text>Pihak Kedua dipekerjakan sebagai {formData.employeeRole}.</Text>
          <Text>
            Perjanjian kerja berlaku selama{' '}
            {getMonthDifference(
              getSafeDate(formData.effectiveDate),
              getSafeDate(formData.endDate)
            )}{' '}
            bulan, terhitung sejak{' '}
            {getSafeDate(formData.effectiveDate).toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}{' '}
            sampai{' '}
            {getSafeDate(formData.endDate).toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
            .
          </Text>
          <Text>
            Kontrak dapat diperpanjang berdasarkan evaluasi kinerja dan
            kebutuhan operasional.
          </Text>
        </View>

        {/* PASAL 2 */}
        <View style={styles.section}>
          <View style={styles.bab}>
            <Text style={styles.bold}>Pasal 2</Text>
            <Text style={styles.bold}>Jam Kerja dan Sistem Shift</Text>
          </View>
          <Text>
            Jam kerja 8 (delapan) jam per hari. Sistem kerja menggunakan shift
            rolling, yaitu:
          </Text>
          <Text style={styles.listItem}>• Shift Pagi : 11.00 – 19.00 WIB</Text>
          <Text style={styles.listItem}>• Shift Malam : 19.00 – 02.00 WIB</Text>
          <Text>
            Jadwal shift ditentukan oleh Pihak Pertama dan dapat berubah sesuai
            kebutuhan usaha.
          </Text>
          <Text>
            {formData.employeeRole} wajib hadir 15 menit sebelum shift dimulai.
          </Text>
        </View>

        {/* PASAL 3 */}
        <View style={styles.section}>
          <View style={styles.bab}>
            <Text style={styles.bold}>Pasal 3</Text>
            <Text style={styles.bold}>
              Tugas dan Tanggung Jawab {formData.employeeRole}
            </Text>
          </View>
          {duties.map((duty) => (
            <Text key={duty} style={styles.listItem}>
              • {duty}
            </Text>
          ))}
        </View>

        {/* PASAL 4 */}
        <View style={styles.section}>
          <View style={styles.bab}>
            <Text style={styles.bold}>Pasal 4</Text>
            <Text style={styles.bold}>
              SOP (Standard Operating Procedure) {formData.employeeRole}
            </Text>
          </View>
          {sop.map((sopItem) => (
            <Text key={sopItem} style={styles.listItem}>
              • {sopItem}
            </Text>
          ))}
        </View>

        {/* PASAL 5 */}
        <View style={styles.section}>
          <View style={styles.bab}>
            <Text style={styles.bold}>Pasal 5</Text>
            <Text style={styles.bold}>Upah, Gaji, dan Bonus</Text>
          </View>
          <Text>
            Upah {formData.employeeRole} sebesar {formatIDR(formData.salary)} /
            bulan. Gaji dibayarkan setiap tanggal 27.
          </Text>
          <Text>Bonus kinerja bersifat tidak tetap berdasarkan:</Text>
          <Text style={styles.listItem}>• Kepatuhan terhadap SOP</Text>
          <Text style={styles.listItem}>• Kecepatan dan ketepatan kerja</Text>
          <Text style={styles.listItem}>• Kedisiplinan dan sikap kerja</Text>
          <Text>Kelalaian kerja dapat mengurangi nilai bonus.</Text>
        </View>

        {/* PASAL 6 */}
        <View style={styles.section}>
          <View style={styles.bab}>
            <Text style={styles.bold}>Pasal 6</Text>
            <Text style={styles.bold}>Penilaian Kinerja</Text>
          </View>
          <Text style={styles.listItem}>• Kepatuhan terhadap SOP</Text>
          <Text style={styles.listItem}>
            • Ketepatan dan kecepatan menaikkan bola
          </Text>
          <Text style={styles.listItem}>
            • Sikap dan pelayanan kepada pelanggan
          </Text>
          <Text style={styles.listItem}>• Kedisiplinan hadir dan bekerja</Text>
        </View>

        {/* PASAL 7 */}
        <View style={styles.section}>
          <View style={styles.bab}>
            <Text style={styles.bold}>Pasal 7</Text>
            <Text style={styles.bold}>Larangan</Text>
          </View>
          <Text style={styles.listItem}>
            • Dilarang menggunakan handphone saat jam kerja, kecuali panggilan
            darurat dari orang tua.
          </Text>
          <Text style={styles.listItem}>
            • Dilarang duduk santai, bermain, atau mengobrol berlebihan.
          </Text>
          <Text style={styles.listItem}>
            • Dilarang meninggalkan area meja tanpa izin.
          </Text>
          <Text style={styles.listItem}>
            • Dilarang mengonsumsi alkohol atau narkoba.
          </Text>
          <Text style={styles.listItem}>
            • Dilarang berkelahi atau membuat keributan.
          </Text>
          <Text style={styles.listItem}>
            • Dilarang melakukan pencurian atau kecurangan.
          </Text>
        </View>

        {/* PASAL 8 */}
        <View style={styles.section}>
          <View style={styles.bab}>
            <Text style={styles.bold}>Pasal 8</Text>
            <Text style={styles.bold}>Sanksi</Text>
          </View>
          <Text>Pelanggaran ringan: teguran lisan atau tertulis.</Text>
          <Text>Pelanggaran berulang: pengurangan bonus.</Text>
          <Text>
            Pelanggaran berat atau kelalaian terus-menerus: pemutusan kontrak
            secara sepihak.
          </Text>
        </View>

        {/* PASAL 9 */}
        <View style={styles.section}>
          <View style={styles.bab}>
            <Text style={styles.bold}>Pasal 9</Text>
            <Text style={styles.bold}>Pemutusan Hubungan Kerja</Text>
          </View>
          <Text>
            Salah satu pihak dapat mengakhiri kontrak dengan pemberitahuan
            minimal 1 Bulan sebelumnya.
          </Text>
          <Text>
            Pihak Pertama berhak memutus kontrak tanpa pemberitahuan apabila
            terjadi pelanggaran berat.
          </Text>
        </View>

        {/* PASAL 10 */}
        <View style={styles.section}>
          <View style={styles.bab}>
            <Text style={styles.bold}>Pasal 10</Text>
            <Text style={styles.bold}>Penutup</Text>
          </View>
          <Text>
            Kontrak ini dibuat dalam keadaan sadar dan tanpa paksaan. Berlaku
            sejak ditandatangani. Dibuat rangkap dua dan memiliki kekuatan hukum
            yang sama.
          </Text>
        </View>

        {/* TANDA TANGAN */}
        <View style={styles.signatureWrapper}>
          <View style={styles.signatureBlock}>
            <Text>Pihak Pertama</Text>
            <Text>{'\n'}</Text>
            <Text>{'\n'}(____________________)</Text>
            <Text>{formData.creator}</Text>
          </View>
          <View style={styles.signatureBlock}>
            <Text>Pihak Kedua</Text>
            <Text>Materai Rp10.000</Text>
            <Text>{'\n'}(____________________)</Text>
            <Text>{formData.employeeName}</Text>
          </View>
        </View>
        <Footer />
      </Page>
    </Document>
  )
}

export default EmployeeContract
