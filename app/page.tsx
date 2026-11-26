'use client';

import { useEffect, useState } from 'react';
import { ShieldCheck, AlertTriangle, Siren, Wifi, WifiOff, Database, Activity } from 'lucide-react';

interface GasLog {
  id: number;
  created_at: string;
  raw_adc: number;
  filtered_adc: number;
  baseline: number;
  status: 'AMAN' | 'WASPADA' | 'BAHAYA';
  uptime_sec: number;
  is_buffered: boolean;
}

export default function DashboardPage() {
  const [logs, setLogs] = useState<GasLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState<number>(0);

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

  const latest = logs[0];
  const isDeviceOnline = latest
    ? now - new Date(latest.created_at).getTime() < 12000 // Online jika data masuk < 12 detik lalu
    : false;

  const statusConfig = {
    AMAN: {
      bg: 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400',
      badge: 'bg-emerald-500 text-slate-950',
      icon: <ShieldCheck className="w-8 h-8 text-emerald-400" />,
      desc: 'Kualitas udara normal (ADC < 1000)',
    },
    WASPADA: {
      bg: 'bg-amber-500/10 border-amber-500/40 text-amber-400',
      badge: 'bg-amber-500 text-slate-950',
      icon: <AlertTriangle className="w-8 h-8 text-amber-400" />,
      desc: 'Terdeteksi peningkatan gas/uap (ADC 1000–2500)',
    },
    BAHAYA: {
      bg: 'bg-rose-500/15 border-rose-500 text-rose-400 animate-pulse',
      badge: 'bg-rose-500 text-white',
      icon: <Siren className="w-8 h-8 text-rose-500" />,
      desc: 'KRITIS! Konsentrasi gas melewati ambang batas (ADC > 2500)',
    },
  };

  const currentStyle = latest ? statusConfig[latest.status] : statusConfig.AMAN;

  // Data grafik diurutkan dari lama ke baru
  const chartData = [...logs].reverse();
  const maxVal = 4095;

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white">
              Early Warning System — Kebocoran Gas
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Kelompok 1 • Teknik Informatika UNESA • Node ESP32 + MQ-135
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold border ${isDeviceOnline
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
            >
              {isDeviceOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
              {isDeviceOnline ? 'PERANGKAT ONLINE' : 'PERANGKAT OFFLINE'}
            </span>
          </div>
        </header>

        {/* Banner Peringatan Kritis */}
        {latest?.status === 'BAHAYA' && (
          <div className="bg-rose-600 text-white px-5 py-4 rounded-xl flex items-center justify-between shadow-lg shadow-rose-950/50">
            <div className="flex items-center gap-3">
              <Siren className="w-6 h-6 shrink-0" />
              <div>
                <p className="font-bold">PERINGATAN DINI: KEBOCORAN GAS TERDETEKSI!</p>
                <p className="text-xs text-rose-100">
                  Nilai ADC terfilter mencapai {latest.filtered_adc}. Segera periksa ventilasi ruangan.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Kartu Ringkasan Utama */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Status Saat Ini */}
          <div className={`rounded-2xl border p-5 flex flex-col justify-between ${currentStyle.bg}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider font-semibold opacity-80">
                Status Lingkungan
              </span>
              {currentStyle.icon}
            </div>
            <div className="my-3">
              <span className={`px-3 py-1 rounded-md text-lg font-extrabold ${currentStyle.badge}`}>
                {latest ? latest.status : 'MENUNGGU DATA'}
              </span>
            </div>
            <p className="text-xs opacity-90">{currentStyle.desc}</p>
          </div>

          {/* Nilai Sensor Terfilter */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs uppercase tracking-wider font-semibold">
                ADC Terfilter (Moving Avg)
              </span>
              <Activity className="w-5 h-5 text-sky-400" />
            </div>
            <div className="my-2 flex items-baseline gap-2">
              <span className="text-4xl font-extrabold text-white">
                {latest ? latest.filtered_adc : '--'}
              </span>
              <span className="text-xs text-slate-400">/ 4095 ADC</span>
            </div>
            <p className="text-xs text-slate-400">
              ADC Mentah: <strong className="text-slate-200">{latest ? latest.raw_adc : '--'}</strong> •
              Baseline Awal: <strong className="text-slate-200">{latest ? latest.baseline : '--'}</strong>
            </p>
          </div>

          {/* Informasi Sinkronisasi */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs uppercase tracking-wider font-semibold">
                Pembaruan Terakhir
              </span>
              <Database className="w-5 h-5 text-indigo-400" />
            </div>
            <div className="my-2">
              <span className="text-xl font-bold text-white">
                {latest
                  ? new Date(latest.created_at).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })
                  : '--:--:--'}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Sumber data:{' '}
              {latest?.is_buffered ? (
                <span className="text-amber-400 font-medium">Sinkronisasi Buffer Offline</span>
              ) : (
                <span className="text-emerald-400 font-medium">Transmisi Real-Time</span>
              )}
            </p>
          </div>
        </section>

        {/* Grafik Tren Pembacaan */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-white">Grafik Tren Pembacaan Sensor (30 Sampel Terakhir)</h2>
              <p className="text-xs text-slate-400">
                Garis putus-putus merah menandai ambang Bahaya (2500) dan kuning menandai Waspada (1000)
              </p>
            </div>
          </div>

          {loading ? (
            <div className="h-48 flex items-center justify-center text-slate-500 text-sm">
              Memuat grafik...
            </div>
          ) : chartData.length < 2 ? (
            <div className="h-48 flex items-center justify-center text-slate-500 text-sm">
              Menunggu minimal 2 data masuk dari ESP32 untuk menampilkan tren grafik...
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <svg viewBox="0 0 800 220" className="w-full h-56">
                {/* Garis Ambang Bahaya (2500) */}
                <line
                  x1="0"
                  y1={200 - (2500 / maxVal) * 180}
                  x2="800"
                  y2={200 - (2500 / maxVal) * 180}
                  stroke="#f43f5e"
                  strokeDasharray="6 4"
                  strokeWidth="1.5"
                />
                {/* Garis Ambang Waspada (1000) */}
                <line
                  x1="0"
                  y1={200 - (1000 / maxVal) * 180}
                  x2="800"
                  y2={200 - (1000 / maxVal) * 180}
                  stroke="#f59e0b"
                  strokeDasharray="6 4"
                  strokeWidth="1.5"
                />

                {/* Garis Tren Filtered ADC */}
                <polyline
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="3"
                  points={chartData
                    .map((d, idx) => {
                      const x = (idx / (chartData.length - 1)) * 780 + 10;
                      const y = 200 - (Math.min(d.filtered_adc, maxVal) / maxVal) * 180;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />

                {/* Titik Data */}
                {chartData.map((d, idx) => {
                  const x = (idx / (chartData.length - 1)) * 780 + 10;
                  const y = 200 - (Math.min(d.filtered_adc, maxVal) / maxVal) * 180;
                  const fill =
                    d.status === 'BAHAYA' ? '#f43f5e' : d.status === 'WASPADA' ? '#f59e0b' : '#10b981';
                  return <circle key={d.id} cx={x} cy={y} r="4" fill={fill} />;
                })}
              </svg>
            </div>
          )}
        </section>

        {/* Tabel Riwayat Kejadian */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">
          <div className="p-5 border-b border-slate-800">
            <h2 className="text-base font-bold text-white">Riwayat Log Pembacaan & Sinkronisasi</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-800/60 text-slate-300 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3">Waktu Server</th>
                  <th className="px-5 py-3">ADC Mentah</th>
                  <th className="px-5 py-3">ADC Filter</th>
                  <th className="px-5 py-3">Baseline</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Mode Pengiriman</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {logs.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3 text-slate-300">
                      {new Date(item.created_at).toLocaleString('id-ID')}
                    </td>
                    <td className="px-5 py-3 text-slate-400">{item.raw_adc}</td>
                    <td className="px-5 py-3 font-semibold text-white">{item.filtered_adc}</td>
                    <td className="px-5 py-3 text-slate-400">{item.baseline}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded text-xs font-bold ${item.status === 'BAHAYA'
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                          : item.status === 'WASPADA'
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                            : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                          }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs">
                      {item.is_buffered ? (
                        <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
                          Buffer Offline
                        </span>
                      ) : (
                        <span className="text-slate-400">Real-Time</span>
                      )}
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && !loading && (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                      Belum ada data masuk. Pastikan ESP32 sudah terhubung ke Wi-Fi dan SERVER_URL sudah sesuai.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}