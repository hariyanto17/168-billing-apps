'use client'

import { ProductItem, TransactionDoc } from '@/utils/interface'
import React, { useEffect, useRef, useState } from 'react'
import * as d3 from 'd3'

interface TransactionDetail extends TransactionDoc {
  id: string
  items: ProductItem[]
}

interface HourlyVisitsChartProps {
  transactions: TransactionDetail[]
}

interface HourlyData {
  hour: number
  count: number
}

const HourlyVisitsChart = ({ transactions }: HourlyVisitsChartProps) => {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const tooltipRef = useRef<HTMLDivElement | null>(null)
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 })

  // Effect untuk mengamati perubahan ukuran kontainer
  useEffect(() => {
    if (!containerRef.current) return

    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return
      const { width, height } = entries[0].contentRect
      setDimensions({ width, height })
    })

    resizeObserver.observe(containerRef.current)

    return () => resizeObserver.disconnect()
  }, [])

  useEffect(() => {
    if (
      !transactions ||
      transactions.length === 0 ||
      !svgRef.current ||
      !tooltipRef.current ||
      dimensions.width === 0
    )
      return

    // 1. Proses Data: Agregasi jumlah transaksi per jam (11 AM - 3 AM)
    const hoursOfInterest = [
      11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3,
    ]
    const hourCounts: Record<number, number> = {}
    hoursOfInterest.forEach((h) => (hourCounts[h] = 0))

    transactions.forEach((trx) => {
      const startHour = trx.startTime.toDate().getHours()
      const endHour = trx.endTime.toDate().getHours()

      for (let hour = startHour; hour <= endHour; hour++) {
        if (hourCounts.hasOwnProperty(hour)) {
          hourCounts[hour]++
        }
      }
    })

    const data: HourlyData[] = hoursOfInterest.map((h) => ({
      hour: h,
      count: hourCounts[h],
    }))

    // 2. Setup D3 Chart
    const svg = d3.select(svgRef.current)
    const tooltip = d3.select(tooltipRef.current)
    svg.selectAll('*').remove() // Bersihkan SVG sebelum menggambar ulang

    const margin = { top: 40, right: 30, bottom: 50, left: 40 }
    // Gunakan lebar dari state dimensions yang di-update oleh ResizeObserver
    const width = dimensions.width - margin.left - margin.right
    // Menyesuaikan tinggi agar proporsional
    const height =
      Math.min(dimensions.width * 0.5, 300) - margin.top - margin.bottom

    const chart = svg
      .attr('width', width + margin.left + margin.right)
      .attr('height', height + margin.top + margin.bottom)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    // 3. Definisikan Skala (Scales)
    const x = d3
      .scalePoint()
      .domain(data.map((d) => d.hour.toString()))
      .range([0, width])
      .padding(0.5)

    const y = d3
      .scaleLinear()
      .domain([0, d3.max(data, (d) => d.count) || 10])
      .range([height, 0])

    // 4. Gambar Sumbu (Axes)
    const xAxis = d3.axisBottom(x).tickFormat((d) => `${d}:00`)
    const yAxis = d3.axisLeft(y).ticks(5)

    chart
      .append('g')
      .attr('transform', `translate(0,${height})`)
      .call(xAxis)
      .selectAll('text')
      .style('fill', '#9ca3af') // Warna teks sumbu X
    chart.append('g').call(yAxis).selectAll('text').style('fill', '#9ca3af') // Warna teks sumbu Y

    // Hapus garis domain (garis sumbu) untuk tampilan lebih bersih
    chart.selectAll('.domain').remove()

    // 4.5 Tambahkan Label Sumbu
    // Label Sumbu Y
    chart
      .append('text')
      .attr('transform', 'rotate(-90)')
      .attr('y', 0 - margin.left)
      .attr('x', 0 - height / 2)
      .attr('dy', '1em')
      .style('text-anchor', 'middle')
      .style('fill', '#9ca3af')
      .style('font-size', '12px')
      .text('Jumlah Kunjungan')

    // Label Sumbu X
    chart
      .append('text')
      .attr('x', width / 2)
      .attr('y', height + margin.bottom - 10)
      .style('text-anchor', 'middle')
      .style('fill', '#9ca3af')
      .style('font-size', '12px')
      .text('Jam Operasional')

    // 5. Gambar Garis (Line)
    const line = d3
      .line<HourlyData>()
      .x((d) => x(d.hour.toString())!)
      .y((d) => y(d.count))
      .curve(d3.curveMonotoneX) // Membuat garis lebih mulus

    const path = chart
      .append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', '#a7f3d0') // accent-light
      .attr('stroke-width', 2.5)
      .attr('d', line)

    // Animasi "menggambar" garis
    const pathLength = path.node()!.getTotalLength()
    path
      .attr('stroke-dasharray', pathLength)
      .attr('stroke-dashoffset', pathLength)
      .transition()
      .duration(1500)
      .ease(d3.easeSin)
      .attr('stroke-dashoffset', 0)

    // 6. Tambahkan Titik (Circles) pada setiap data point
    const circles = chart
      .selectAll('circle')
      .data(data)
      .enter()
      .append('circle')
      .attr('cx', (d) => x(d.hour.toString())!)
      .attr('cy', (d) => y(d.count))
      .attr('r', 0) // Mulai dengan radius 0 untuk animasi
      .attr('fill', '#34d399') // primary-cta
      .attr('stroke', '#111827') // bg-primary-dark
      .attr('stroke-width', 2)

    // 7. Tambahkan Event Listeners untuk Tooltip ke SELEKSI, bukan transisi
    circles
      .on('mouseover', function (event, d) {
        // Gunakan 'function' agar 'this' merujuk ke elemen circle
        d3.select(this).transition().duration(150).attr('r', 6)

        tooltip
          .style('opacity', 1)
          .html(
            `<strong>${d.count}</strong> kunjungan pada jam <strong>${d.hour}:00</strong>`
          )
      })
      .on('mousemove', function (event) {
        // Posisikan tooltip di dekat kursor mouse
        const [x, y] = d3.pointer(event, containerRef.current)
        tooltip.style('left', `${x + 15}px`).style('top', `${y - 28}px`)
      })
      .on('mouseout', function () {
        d3.select(this).transition().duration(150).attr('r', 4)

        tooltip.style('opacity', 0)
      })

    // 8. Jalankan animasi SETELAH event listeners ditambahkan
    circles
      .transition()
      .delay((d, i) => i * 80) // Beri jeda agar titik muncul berurutan
      .duration(500)
      .attr('r', 4) // Animasikan ke ukuran akhir
  }, [transactions, dimensions])

  return (
    <div
      ref={containerRef}
      className="card relative col-span-1 p-6 md:col-span-2"
    >
      <h2 className="text-accent-silver mb-4 text-xl font-semibold">
        Grafik Kunjungan per Jam
      </h2>
      <div className="flex w-full justify-center">
        <svg ref={svgRef}></svg>
      </div>
      <div
        ref={tooltipRef}
        className="pointer-events-none absolute rounded-md bg-gray-800 p-2 text-sm text-white opacity-0 shadow-lg transition-opacity"
      ></div>
    </div>
  )
}

export default HourlyVisitsChart
