'use client';

import React, { useEffect, useState } from 'react';

interface GasLog {
  id: number;
  created_at: string;
  raw_adc: number;
  filtered_adc: number;
  baseline: number;
  status: string;
  uptime_sec: number;
  is_buffered: boolean;
}

type SimMode = 'LIVE' | 'AMAN' | 'WASPADA' | 'BAHAYA';

export default function DashboardPage() {
  const [logs, setLogs] = useState<GasLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState<number>(0);
  const [simMode, setSimMode] = useState<SimMode>('LIVE');

  const fetchLogs = async () => {
    try {
      const res = await fetch('/api/sensor', { cache: 'no-store' });
      const json = await res.json();
      if (json.logs) {
        setLogs(json.logs);
      }
    } catch (e) {
      console.error('Gagal mengambil data:', e);
    } finally {
      setLoading(false);
      setNow(Date.now());
    }
  };

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(fetchLogs, 3000);
    return () => clearInterval(interval);
  }, []);

  // Data simulasi jika mode preview diaktifkan
  const simulatedLogs: GasLog[] = React.useMemo(() => {
    if (simMode === 'LIVE') return logs;
    const baseVal = simMode === 'AMAN' ? 420 : simMode === 'WASPADA' ? 1480 : 3120;
    return Array.from({ length: 12 }, (_, idx) => {
      const jitter = ((idx % 3) - 1) * 45;
      const val = Math.max(0, Math.min(4095, baseVal + jitter - idx * 12));
      return {
        id: 9000 - idx,
        created_at: new Date(Date.now() - idx * 3000).toISOString(),
        raw_adc: val + 18,
        filtered_adc: val,
        baseline: 380,
        status: simMode,
        uptime_sec: 1240 - idx * 3,
        is_buffered: false,
      };
    });
  }, [simMode, logs]);

  const activeLogs = simMode === 'LIVE' ? logs : simulatedLogs;
  const latest = activeLogs[0] || null;

  // Cek status koneksi perangkat (online jika data masuk < 15 detik lalu atau mode simulasi aktif)
  const parseServerTime = (ts: string) => {
    const normalized = ts.endsWith('Z') || ts.includes('+') ? ts : `${ts}Z`;
    return new Date(normalized).getTime();
  };

  const isOnline =
    simMode !== 'LIVE' ||
    (latest !== null &&
      now > 0 &&
      Math.abs(now - parseServerTime(latest.created_at)) < 20000);

  // Tentukan status & tema warna blok Neo-Brutalism
  const currentStatus = latest ? latest.status.toUpperCase() : 'MENUNGGU DATA';

  const getStatusTheme = (status: string) => {
    if (status === 'BAHAYA') {
      return {
        bg: 'bg-[#FF4D4D]',
        text: 'text-black',
        badge: 'bg-black text-[#FF4D4D]',
        desc: 'KONSENTRASI GAS TINGGI! EVAKUASI & NYALAKAN VENTILASI!',
      };
    }
    if (status === 'WASPADA') {
      return {
        bg: 'bg-[#FACC15]',
        text: 'text-black',
        badge: 'bg-black text-[#FACC15]',
        desc: 'TERDETEKSI PENINGKATAN GAS (1000 – 2499 ADC)',
      };
    }
    if (status === 'AMAN') {
      return {
        bg: 'bg-[#4ADE80]',
        text: 'text-black',
        badge: 'bg-black text-[#4ADE80]',
        desc: 'KUALITAS UDARA NORMAL & TERKENDALI (< 1000 ADC)',
      };
    }
    return {
      bg: 'bg-[#E2E8F0]',
      text: 'text-black',
      badge: 'bg-black text-white',
      desc: 'MENUNGGU TRANSMISI DATA PERTAMA DARI NODE ESP32...',
    };
  };

  const theme = getStatusTheme(currentStatus);

  // Statistik dari 30 sampel terakhir
  const adcValues = activeLogs.map((l) => l.filtered_adc);
  const maxAdc = adcValues.length > 0 ? Math.max(...adcValues) : 0;
  const minAdc = adcValues.length > 0 ? Math.min(...adcValues) : 0;
  const avgAdc =
    adcValues.length > 0
      ? Math.round(adcValues.reduce((a, b) => a + b, 0) / adcValues.length)
      : 0;

  // Persentase bar gauge (0 - 4095)
  const gaugePercent = latest
    ? Math.min(100, Math.max(2, Math.round((latest.filtered_adc / 4095) * 100)))
    : 0;

  // Export CSV
  const handleDownloadCSV = () => {
    if (activeLogs.length === 0) return;
    const headers = [
      'ID',
      'Waktu_Server',
      'ADC_Mentah',
      'ADC_Filter',
      'Baseline',
      'Status',
      'Uptime_Detik',
      'Mode_Buffer',
    ];
    const rows = activeLogs.map((l) => [
      l.id,
      new Date(l.created_at).toLocaleString('id-ID'),
      l.raw_adc,
      l.filtered_adc,
      l.baseline,
      l.status,
      l.uptime_sec,
      l.is_buffered ? 'OFFLINE_SYNC' : 'REALTIME',
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `log_ews_gas_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Persiapan titik grafik SVG (urutan lama -> baru)
  const chartData = [...activeLogs].reverse();
  const svgWidth = 800;
  const svgHeight = 220;
  const padX = 40;
  const padY = 20;
  const plotW = svgWidth - padX * 2;
  const plotH = svgHeight - padY * 2;

  const getY = (val: number) => {
    const clamped = Math.max(0, Math.min(4095, val));
    return padY + plotH - (clamped / 4095) * plotH;
  };

  const points = chartData
    .map((item, idx) => {
      const x =
        chartData.length === 1
          ? padX + plotW / 2
          : padX + (idx / (chartData.length - 1)) * plotW;
      const y = getY(item.filtered_adc);
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div className="min-h-screen bg-[#FFFDF5] text-black font-sans selection:bg-[#FACC15] selection:text-black pb-14">
      {/* BANNER PERINGATAN DARURAT JIKA BAHAYA */}
      {currentStatus === 'BAHAYA' && (
        <div className="bg-[#FF4D4D] border-b-4 border-black py-3 px-4 text-center font-black uppercase tracking-wider text-sm md:text-base animate-pulse">
          ⚠️ PERINGATAN DARURAT: KEBOCORAN GAS TERDETEKSI MELEBIHI AMBANG BATAS (2500 ADC)! ⚠️
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
        {/* HEADER NEO-BRUTALISM */}
        <header className="bg-white border-4 border-black p-6 shadow-[8px_8px_0px_0px_#000000] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-block bg-[#FACC15] border-2 border-black px-3 py-1 text-xs font-black uppercase tracking-widest shadow-[3px_3px_0px_0px_#000000]">
              KELOMPOK 1 • TEKNIK INFORMATIKA UNESA
            </div>
            <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tight leading-none pt-1">
              EARLY WARNING SYSTEM — GAS
            </h1>
            <p className="font-mono text-xs sm:text-sm font-bold text-neutral-700">
              NODE: ESP32 + MQ-135 • MOVING AVERAGE FILTER • CLOUD TELEMETRY
            </p>
          </div>

          {/* KONTROL STATUS & MODE SIMULASI */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
            {/* Indikator Koneksi Perangkat */}
            <div
              className={`px-4 py-2.5 border-4 border-black font-mono text-xs font-black uppercase flex items-center gap-2.5 shadow-[4px_4px_0px_0px_#000000] ${isOnline ? 'bg-[#4ADE80]' : 'bg-[#CBD5E1]'
                }`}
            >
              <span
                className={`w-3 h-3 border-2 border-black inline-block ${isOnline ? 'bg-black animate-ping' : 'bg-neutral-600'
                  }`}
              />
              {isOnline ? 'PERANGKAT ONLINE' : 'PERANGKAT OFFLINE'}
            </div>

            {/* Pemilih Mode Preview UI */}
            <div className="flex items-center border-4 border-black bg-white shadow-[4px_4px_0px_0px_#000000]">
              {(['LIVE', 'AMAN', 'WASPADA', 'BAHAYA'] as SimMode[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setSimMode(mode)}
                  className={`px-2.5 py-2 font-mono text-[11px] font-black uppercase border-r-2 last:border-r-0 border-black transition-colors cursor-pointer ${simMode === mode
                    ? 'bg-black text-[#FACC15]'
                    : 'bg-white text-black hover:bg-neutral-200'
                    }`}
                  title={`Mode tampilan: ${mode}`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* 3 KARTU METRIK UTAMA */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Kartu 1: Status Lingkungan */}
          <div
            className={`${theme.bg} border-4 border-black p-6 shadow-[8px_8px_0px_0px_#000000] flex flex-col justify-between transition-colors`}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-black uppercase tracking-wider">
                STATUS LINGKUNGAN
              </span>
              <span className={`${theme.badge} px-2 py-0.5 font-mono text-[10px] font-black`}>
                {simMode === 'LIVE' ? 'LIVE' : 'SIMULASI'}
              </span>
            </div>

            <div className="my-4">
              <div className="inline-block bg-black text-white px-4 py-2 text-2xl sm:text-3xl font-black uppercase tracking-wide border-2 border-black">
                {currentStatus}
              </div>
            </div>

            <p className="font-mono text-xs font-bold leading-snug border-t-2 border-black pt-3">
              {theme.desc}
            </p>
          </div>

          {/* Kartu 2: Nilai ADC Terfilter + Progress Bar */}
          <div className="bg-white border-4 border-black p-6 shadow-[8px_8px_0px_0px_#000000] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-black uppercase tracking-wider">
                ADC TERFILTER (MOVING AVG)
              </span>
              <span className="bg-[#38BDF8] border-2 border-black px-2 py-0.5 font-mono text-[10px] font-black">
                12-BIT
              </span>
            </div>

            <div className="my-3">
              <div className="flex items-baseline gap-2">
                <span className="text-4xl sm:text-5xl font-black font-mono tracking-tighter">
                  {latest ? latest.filtered_adc : '--'}
                </span>
                <span className="font-mono text-sm font-bold text-neutral-600">
                  / 4095 ADC
                </span>
              </div>

              {/* Progress Bar Neo-Brutalism */}
              <div className="w-full h-5 bg-neutral-200 border-3 border-black mt-3 relative overflow-hidden">
                <div
                  className={`h-full border-r-3 border-black transition-all duration-300 ${currentStatus === 'BAHAYA'
                    ? 'bg-[#FF4D4D]'
                    : currentStatus === 'WASPADA'
                      ? 'bg-[#FACC15]'
                      : 'bg-[#4ADE80]'
                    }`}
                  style={{ width: `${gaugePercent}%` }}
                />
              </div>
            </div>

            <div className="font-mono text-xs font-bold flex justify-between border-t-2 border-black pt-3">
              <span>MENTAH: {latest ? latest.raw_adc : '--'}</span>
              <span>BASELINE: {latest ? latest.baseline : '--'}</span>
            </div>
          </div>

          {/* Kartu 3: Pembaruan Terakhir & Uptime */}
          <div className="bg-[#C4B5FD] border-4 border-black p-6 shadow-[8px_8px_0px_0px_#000000] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-black uppercase tracking-wider">
                PEMBARUAN TERAKHIR
              </span>
              <span className="bg-white border-2 border-black px-2 py-0.5 font-mono text-[10px] font-black">
                3S POLL
              </span>
            </div>

            <div className="my-4">
              <div className="text-3xl sm:text-4xl font-black font-mono tracking-tight">
                {latest
                  ? new Date(latest.created_at).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })
                  : '--:--:--'}
              </div>
              <div className="font-mono text-xs font-bold mt-1">
                UPTIME ESP32:{' '}
                {latest ? `${Math.floor(latest.uptime_sec / 60)}m ${latest.uptime_sec % 60}s` : '--'}
              </div>
            </div>

            <div className="font-mono text-xs font-bold border-t-2 border-black pt-3 flex items-center justify-between">
              <span>MODE KIRIM:</span>
              <span className="bg-black text-white px-2 py-0.5 text-[11px]">
                {latest?.is_buffered ? 'OFFLINE BUFFER' : 'REAL-TIME'}
              </span>
            </div>
          </div>
        </section>

        {/* BARIS MINI STATISTIK (MIN / RATA-RATA / MAX) */}
        <section className="grid grid-cols-3 gap-4 sm:gap-6">
          <div className="bg-white border-4 border-black p-4 shadow-[6px_6px_0px_0px_#000000] flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <span className="font-mono text-xs font-black uppercase">MIN (30 SAMPEL)</span>
            <span className="font-mono text-xl sm:text-2xl font-black">{minAdc}</span>
          </div>
          <div className="bg-white border-4 border-black p-4 shadow-[6px_6px_0px_0px_#000000] flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <span className="font-mono text-xs font-black uppercase">RATA-RATA</span>
            <span className="font-mono text-xl sm:text-2xl font-black">{avgAdc}</span>
          </div>
          <div className="bg-white border-4 border-black p-4 shadow-[6px_6px_0px_0px_#000000] flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <span className="font-mono text-xs font-black uppercase">PUNCAK (MAX)</span>
            <span className="font-mono text-xl sm:text-2xl font-black text-[#DC2626]">
              {maxAdc}
            </span>
          </div>
        </section>

        {/* GRAFIK TREN PEMBACAAN SENSOR */}
        <section className="bg-white border-4 border-black p-6 shadow-[8px_8px_0px_0px_#000000]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b-4 border-black">
            <div>
              <h2 className="text-xl font-black uppercase">
                GRAFIK TREN PEMBACAAN SENSOR (30 SAMPEL TERAKHIR)
              </h2>
              <p className="font-mono text-xs font-bold text-neutral-700 mt-0.5">
                GARIS MERAH = BAHAYA (2500) • GARIS KUNING = WASPADA (1000)
              </p>
            </div>
            <div className="flex gap-2 font-mono text-xs font-black">
              <span className="bg-[#FF4D4D] border-2 border-black px-2 py-1">≥ 2500 BAHAYA</span>
              <span className="bg-[#FACC15] border-2 border-black px-2 py-1">≥ 1000 WASPADA</span>
            </div>
          </div>

          <div className="mt-6">
            {chartData.length < 2 ? (
              <div className="h-56 bg-[#FFFDF5] border-3 border-dashed border-black flex flex-col items-center justify-center p-6 text-center">
                <p className="font-mono text-sm font-black uppercase">
                  MENUNGGU MINIMAL 2 DATA MASUK DARI ESP32...
                </p>
                <p className="font-mono text-xs font-bold text-neutral-600 mt-1">
                  (KLIK TOMBOL &quot;AMAN / WASPADA / BAHAYA&quot; DI KANAN ATAS UNTUK PREVIEW GRAFIK)
                </p>
              </div>
            ) : (
              <div className="w-full overflow-x-auto bg-[#FFFDF5] border-3 border-black p-3">
                <svg
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  className="w-full h-56 min-w-[560px]"
                >
                  {/* Grid Horizontal */}
                  {[0, 1000, 2500, 4095].map((val) => {
                    const y = getY(val);
                    const isDanger = val === 2500;
                    const isWarn = val === 1000;
                    return (
                      <g key={val}>
                        <line
                          x1={padX}
                          y1={y}
                          x2={svgWidth - padX}
                          y2={y}
                          stroke={isDanger ? '#DC2626' : isWarn ? '#CA8A04' : '#CBD5E1'}
                          strokeWidth={isDanger || isWarn ? '2.5' : '1.5'}
                          strokeDasharray={isDanger || isWarn ? '6 4' : '0'}
                        />
                        <text
                          x={padX - 6}
                          y={y + 4}
                          textAnchor="end"
                          className="fill-black font-mono text-[10px] font-bold"
                        >
                          {val}
                        </text>
                      </g>
                    );
                  })}

                  {/* Garis Data Utama */}
                  <polyline
                    fill="none"
                    stroke="#000000"
                    strokeWidth="4"
                    strokeLinejoin="miter"
                    points={points}
                  />

                  {/* Titik Data Kotak Brutalist */}
                  {chartData.map((item, idx) => {
                    const x = padX + (idx / (chartData.length - 1)) * plotW;
                    const y = getY(item.filtered_adc);
                    const dotColor =
                      item.filtered_adc >= 2500
                        ? '#FF4D4D'
                        : item.filtered_adc >= 1000
                          ? '#FACC15'
                          : '#4ADE80';
                    return (
                      <rect
                        key={item.id}
                        x={x - 5}
                        y={y - 5}
                        width="10"
                        height="10"
                        fill={dotColor}
                        stroke="#000000"
                        strokeWidth="2.5"
                      />
                    );
                  })}
                </svg>
              </div>
            )}
          </div>
        </section>

        {/* TABEL RIWAYAT LOG PEMBACAAN */}
        <section className="bg-white border-4 border-black p-6 shadow-[8px_8px_0px_0px_#000000]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b-4 border-black">
            <div>
              <h2 className="text-xl font-black uppercase">
                RIWAYAT LOG PEMBACAAN & SINKRONISASI
              </h2>
              <p className="font-mono text-xs font-bold text-neutral-700">
                MENAMPILKAN {activeLogs.length} REKAMAN TERBARU DARI DATABASE SUPABASE
              </p>
            </div>

            <button
              onClick={handleDownloadCSV}
              disabled={activeLogs.length === 0}
              className="bg-[#38BDF8] hover:bg-[#0EA5E9] disabled:bg-neutral-300 disabled:cursor-not-allowed text-black font-mono text-xs font-black uppercase px-4 py-2.5 border-3 border-black shadow-[4px_4px_0px_0px_#000000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all cursor-pointer"
            >
              ⬇ EXPORT CSV
            </button>
          </div>

          <div className="overflow-x-auto mt-4 border-3 border-black">
            <table className="w-full text-left border-collapse font-mono text-xs">
              <thead>
                <tr className="bg-black text-white uppercase">
                  <th className="p-3 border-r-2 border-neutral-700">WAKTU SERVER</th>
                  <th className="p-3 border-r-2 border-neutral-700">ADC MENTAH</th>
                  <th className="p-3 border-r-2 border-neutral-700">ADC FILTER</th>
                  <th className="p-3 border-r-2 border-neutral-700">BASELINE</th>
                  <th className="p-3 border-r-2 border-neutral-700">STATUS</th>
                  <th className="p-3">MODE PENGIRIMAN</th>
                </tr>
              </thead>
              <tbody>
                {loading && activeLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center font-bold">
                      MEMUAT DATA TELEMETRI...
                    </td>
                  </tr>
                ) : activeLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center font-bold">
                      BELUM ADA LOG TERSIMPAN DI DATABASE.
                    </td>
                  </tr>
                ) : (
                  activeLogs.map((log, i) => {
                    const st = log.status.toUpperCase();
                    const badgeBg =
                      st === 'BAHAYA'
                        ? 'bg-[#FF4D4D]'
                        : st === 'WASPADA'
                          ? 'bg-[#FACC15]'
                          : 'bg-[#4ADE80]';
                    return (
                      <tr
                        key={log.id}
                        className={`border-b-2 border-black font-bold ${i % 2 === 0 ? 'bg-white' : 'bg-[#FFFDF5]'
                          }`}
                      >
                        <td className="p-3 border-r-2 border-black whitespace-nowrap">
                          {new Date(log.created_at).toLocaleTimeString('id-ID')}
                        </td>
                        <td className="p-3 border-r-2 border-black">{log.raw_adc}</td>
                        <td className="p-3 border-r-2 border-black font-black text-sm">
                          {log.filtered_adc}
                        </td>
                        <td className="p-3 border-r-2 border-black">{log.baseline}</td>
                        <td className="p-3 border-r-2 border-black whitespace-nowrap">
                          <span
                            className={`${badgeBg} inline-block whitespace-nowrap border-2 border-black px-2 py-0.5 font-black uppercase`}
                          >
                            {st}
                          </span>
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span className="inline-block whitespace-nowrap bg-neutral-200 border-2 border-black px-2 py-0.5">
                            {log.is_buffered ? 'OFFLINE BUFFER' : 'REAL-TIME'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}