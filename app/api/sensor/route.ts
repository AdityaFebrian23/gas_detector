import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// POST: Menerima data dari ESP32
export async function POST(req: NextRequest) {
    try {
        const apiKey = req.headers.get('x-api-key');
        if (apiKey !== process.env.SENSOR_API_KEY) {
            return NextResponse.json({ error: 'Unauthorized: Invalid API Key' }, { status: 401 });
        }

        const body = await req.json();
        const { raw_adc, filtered_adc, baseline, status, uptime_sec, is_buffered } = body;

        if (typeof filtered_adc !== 'number' || !status) {
            return NextResponse.json({ error: 'Payload JSON tidak lengkap' }, { status: 400 });
        }

        const { data, error } = await supabase
            .from('gas_logs')
            .insert([
                {
                    raw_adc,
                    filtered_adc,
                    baseline,
                    status,
                    uptime_sec,
                    is_buffered: Boolean(is_buffered),
                },
            ])
            .select()
            .single();

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ message: 'Data tersimpan', data }, { status: 201 });
    } catch (err) {
        return NextResponse.json({ error: 'Invalid JSON request' }, { status: 400 });
    }
}

// GET: Mengambil 30 data terbaru untuk Dashboard
export async function GET() {
    const { data, error } = await supabase
        .from('gas_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(30);

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ logs: data });
}