'use client'

import { TransactionDoc, getSafeDate } from '@/utils/interface'
import * as d3 from 'd3'
import { useEffect, useRef, useState } from 'react'

type TransactionDetail = TransactionDoc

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

  const getTrxDate = (dateValue: Date | string | undefined): Date =>
    getSafeDate(dateValue)

  useEffect(() => {
    if (
      !transactions ||
      transactions.length === 0 ||
      !svgRef.current ||
      !tooltipRef.current ||
      dimensions.width === 0
    )
      return

    // 1. Aggregate active table sessions per operating hour.
    const hoursOfInterest = [
      11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3,
    ]
    const hourCounts: Record<number, number> = {}

    hoursOfInterest.forEach((h) => {
      hourCounts[h] = 0
    })

    transactions.forEach((trx) => {
      if (trx.transactionKind === 'product') return

      const start = getTrxDate(trx.startTime)
      const endHour = getTrxDate(trx.endTime).getHours()
      let hour = start.getHours()

      while (true) {
        if (Object.hasOwn(hourCounts, hour)) hourCounts[hour]++
        if (hour === endHour) break
        hour = (hour + 1) % 24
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
    const width = dimensions.width - margin.left - margin.right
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

    const maxCount = d3.max(data, (d) => d.count) || 10

    const y = d3.scaleLinear().domain([0, maxCount]).range([height, 0])

    // 4. Gambar Sumbu (Axes)
    const xAxis = d3.axisBottom(x).tickFormat((d) => `${d}:00`)
    const yAxis = d3.axisLeft(y).ticks(5)

    chart
      .append('g')
      .attr('transform', `translate(0,${height})`)
      .call(xAxis)
      .selectAll('text')
      .style('fill', '#9ca3af')
    chart.append('g').call(yAxis).selectAll('text').style('fill', '#9ca3af')

    chart.selectAll('.domain').remove()

    // 4.5 Tambahkan Label Sumbu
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

    chart
      .append('text')
      .attr('x', width / 2)
      .attr('y', height + margin.bottom - 10)
      .style('text-anchor', 'middle')
      .style('fill', '#9ca3af')
      .style('font-size', '12px')
      .text('Jam Operasional')

    // 5. Definisikan warna untuk setiap tipe
    const color = '#60a5fa'

    const path = chart
      .append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', color)
      .attr('stroke-width', 2.5)
      .attr(
        'd',
        d3
          .line<HourlyData>()
          .x((d) => x(d.hour.toString())!)
          .y((d) => y(d.count))
          .curve(d3.curveMonotoneX)
      )

    const pathLength = path.node()!.getTotalLength()
    path
      .attr('stroke-dasharray', pathLength)
      .attr('stroke-dashoffset', pathLength)
      .transition()
      .duration(1500)
      .ease(d3.easeSin)
      .attr('stroke-dashoffset', 0)

    const circles = chart
      .selectAll('circle.table-visits')
      .data(data)
      .enter()
      .append('circle')
      .attr('class', 'table-visits')
      .attr('cx', (d) => x(d.hour.toString())!)
      .attr('cy', (d) => y(d.count))
      .attr('r', 0)
      .attr('fill', color)
      .attr('stroke', '#111827')
      .attr('stroke-width', 2)

    circles
      .on('mouseover', function (event, d) {
        d3.select(this).transition().duration(150).attr('r', 6)
        tooltip
          .style('opacity', 1)
          .html(
            `<strong>Meja</strong>: <strong>${d.count}</strong> kunjungan pada jam <strong>${d.hour}:00</strong>`
          )
      })
      .on('mousemove', function (event) {
        const [x, y] = d3.pointer(event, containerRef.current)
        tooltip.style('left', `${x + 15}px`).style('top', `${y - 28}px`)
      })
      .on('mouseout', function () {
        d3.select(this).transition().duration(150).attr('r', 4)
        tooltip.style('opacity', 0)
      })

    circles
      .transition()
      .delay((d, i) => i * 80)
      .duration(500)
      .attr('r', 4)
  }, [transactions, dimensions])

  return (
    <div
      ref={containerRef}
      className="card relative col-span-1 p-6 md:col-span-2"
    >
      <h2 className="text-accent-silver mb-4 text-xl font-semibold">
        Grafik Kunjungan per Jam
      </h2>
      <div className="mb-4 flex gap-4">
        <div className="flex items-center gap-2">
          <div
            className="h-3 w-3 rounded-full"
            style={{ backgroundColor: '#60a5fa' }}
          ></div>
          <span className="text-sm text-gray-300">Meja</span>
        </div>
      </div>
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
