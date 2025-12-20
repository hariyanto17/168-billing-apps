'use client'

import { TransactionDoc } from '@/utils/interface'
import { toYYYYMMDD } from '@/utils/toYYYYMMDD'
import React, { useEffect, useRef, useState } from 'react'
import * as d3 from 'd3'

interface TransactionDetail extends TransactionDoc {
  id: string
}

interface DailyIncomeBarChartProps {
  transactions: TransactionDetail[]
}

interface DailyData {
  date: string
  totalIncome: number
}

const DailyIncomeBarChart = ({ transactions }: DailyIncomeBarChartProps) => {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const tooltipRef = useRef<HTMLDivElement | null>(null)
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 })

  useEffect(() => {
    if (!containerRef.current) return

    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return
      const { width } = entries[0].contentRect
      setDimensions({ width, height: 300 }) // Tinggi tetap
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

    // 1. Proses Data: Agregasi pendapatan per hari
    const incomeByDate: Record<string, number> = {}
    transactions.forEach((trx) => {
      const dateStr = toYYYYMMDD(trx.createdAt.toDate())
      incomeByDate[dateStr] = (incomeByDate[dateStr] || 0) + trx.totalAmount
    })

    const data: DailyData[] = Object.entries(incomeByDate)
      .map(([date, totalIncome]) => ({ date, totalIncome }))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

    // 2. Setup D3 Chart
    const svg = d3.select(svgRef.current)
    const tooltip = d3.select(tooltipRef.current)
    svg.selectAll('*').remove()

    const margin = { top: 40, right: 30, bottom: 90, left: 70 }
    const width = dimensions.width - margin.left - margin.right
    const height = dimensions.height - margin.top - margin.bottom

    const chart = svg
      .attr('width', width + margin.left + margin.right)
      .attr('height', height + margin.top + margin.bottom)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    // 3. Definisikan Skala
    const x = d3
      .scaleBand()
      .domain(data.map((d) => d.date))
      .range([0, width])
      .padding(0.2)

    const y = d3
      .scaleLinear()
      .domain([0, d3.max(data, (d) => d.totalIncome) || 0])
      .range([height, 0])

    // 4. Gambar Sumbu
    const xAxis = d3.axisBottom(x)
    chart
      .append('g')
      .attr('transform', `translate(0,${height})`)
      .call(xAxis)
      .selectAll('text')
      .attr('transform', 'rotate(-45)')
      .style('text-anchor', 'end')
      .style('fill', '#9ca3af')

    const yAxis = d3.axisLeft(y).tickFormat(d3.format('~s')) // Format (misal: 1M, 500k)
    chart.append('g').call(yAxis).selectAll('text').style('fill', '#9ca3af')

    // 5. Gambar Batang (Bars) dengan warna kondisional
    const colorBelowThreshold = '#ef4444' // Merah
    const colorAboveThreshold = '#34d399' // Hijau

    chart
      .selectAll('.bar')
      .data(data)
      .enter()
      .append('rect')
      .attr('class', 'bar')
      .attr('x', (d) => x(d.date)!)
      .attr('width', x.bandwidth())
      .attr('fill', (d) =>
        d.totalIncome < 1000000 ? colorBelowThreshold : colorAboveThreshold
      )
      .attr('y', height)
      .attr('height', 0)
      .on('mouseover', function (event, d) {
        d3.select(this).style('opacity', 0.7)
        tooltip
          .style('opacity', 1)
          .html(
            `<strong>${d.date}</strong><br/>Rp ${d.totalIncome.toLocaleString(
              'id-ID'
            )}`
          )
      })
      .on('mousemove', function (event) {
        const [xPos, yPos] = d3.pointer(event, containerRef.current)
        tooltip.style('left', `${xPos + 15}px`).style('top', `${yPos - 28}px`)
      })
      .on('mouseout', function () {
        d3.select(this).style('opacity', 1)
        tooltip.style('opacity', 0)
      })
      .transition()
      .duration(800)
      .delay((d, i) => i * 20)
      .attr('y', (d) => y(d.totalIncome))
      .attr('height', (d) => height - y(d.totalIncome))
  }, [transactions, dimensions])

  return (
    <div
      ref={containerRef}
      className="card relative col-span-1 p-6 md:col-span-2"
    >
      <h2 className="text-accent-silver mb-4 text-xl font-semibold">
        Grafik Pendapatan Harian
      </h2>
      <div className="flex w-full justify-center">
        <svg ref={svgRef}></svg>
      </div>
      <div
        ref={tooltipRef}
        className="pointer-events-none absolute rounded-md bg-gray-800 p-2 text-sm text-white opacity-0 shadow-lg"
      ></div>
    </div>
  )
}

export default DailyIncomeBarChart
