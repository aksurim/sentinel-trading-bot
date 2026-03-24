'use client';

import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

interface LatencyData {
  lagCurrentMs: number;
  lagViable: boolean;
  executionBudgetMs: number;
  estimatedOraclePrice: number;
  oracleProbabilityUpdate: number;
  lagHistory: number[];
  timestamp: number;
}

export function LatencyPanel() {
  const [latencyData, setLatencyData] = useState<LatencyData | null>(null);
  const [chartData, setChartData] = useState<Array<{ ms: number; lag: number }>>([]);

  useEffect(() => {
    // Conectar ao socket.io diretamente
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';
    const socket = io(backendUrl, {
      transports: ['websocket'],
    });

    socket.on('latency:update', (data: LatencyData) => {
      setLatencyData(data);

      // Manter histórico de 20 pontos para o gráfico
      setChartData((prev) => [
        ...prev.slice(-19),
        { ms: data.timestamp, lag: data.lagCurrentMs },
      ]);
    });

    return () => {
      socket.off('latency:update');
      socket.disconnect();
    };
  }, []);

  if (!latencyData) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Latência do Sistema</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-400">Aguardando dados...</p>
        </CardContent>
      </Card>
    );
  }

  const viabilityColor = latencyData.lagViable ? 'bg-green-500/20 text-green-300' : 'bg-amber-500/20 text-amber-300';
  const viabilityText = latencyData.lagViable ? 'VIÁVEL' : 'AGUARDANDO';

  return (
    <Card className="border border-cyan-500/30 bg-slate-900">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>⚡ Latência do Sistema</CardTitle>
          <Badge className={viabilityColor}>{viabilityText}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Linha 1: Lag atual em ms */}
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-300">Lag Atual:</span>
          <span className="text-lg font-mono font-bold text-cyan-300">
            {latencyData.lagCurrentMs.toFixed(0)} ms
          </span>
        </div>

        {/* Linha 2: Margem de execução */}
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-300">Margem Disponível:</span>
          <span className={`text-lg font-mono font-bold ${
            latencyData.executionBudgetMs > 500 ? 'text-green-300' :
            latencyData.executionBudgetMs > 200 ? 'text-yellow-300' :
            'text-red-300'
          }`}>
            {latencyData.executionBudgetMs.toFixed(0)} ms
          </span>
        </div>

        {/* Linha 3: Preços de referência (lado a lado) */}
        <div className="grid grid-cols-4 gap-2 text-xs">
          <div className="rounded bg-slate-800 p-2">
            <p className="text-gray-400">Binance</p>
            <p className="font-mono text-cyan-300">BTC</p>
          </div>
          <div className="rounded bg-slate-800 p-2">
            <p className="text-gray-400">Bitstamp</p>
            <p className="font-mono text-blue-300">BTC</p>
          </div>
          <div className="rounded bg-slate-800 p-2">
            <p className="text-gray-400">Coinbase</p>
            <p className="font-mono text-purple-300">BTC</p>
          </div>
          <div className="rounded bg-slate-800 p-2">
            <p className="text-gray-400">Oracle Est.</p>
            <p className="font-mono text-green-300">${latencyData.estimatedOraclePrice.toFixed(2)}</p>
          </div>
        </div>

        {/* Linha 4: Probabilidade de atualização do oracle */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-300">Atualização Oracle:</span>
            <span className="text-sm font-mono text-amber-300">
              {(latencyData.oracleProbabilityUpdate * 100).toFixed(0)}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-700 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-300"
              style={{ width: `${Math.min(latencyData.oracleProbabilityUpdate * 100, 100)}%` }}
            />
          </div>
        </div>

        {/* Sparkline do histórico de lag */}
        {chartData.length > 1 && (
          <div className="mt-4 h-16">
            <p className="text-xs text-gray-400 mb-2">Histórico (últimos 20s)</p>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <XAxis dataKey="ms" hide />
                <YAxis hide domain={['dataMin - 50', 'dataMax + 50']} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #06b6d4' }}
                  formatter={(value) => `${(value as number).toFixed(0)} ms`}
                />
                <Line
                  type="monotone"
                  dataKey="lag"
                  stroke="#06b6d4"
                  dot={false}
                  isAnimationActive={false}
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Status legend */}
        <div className="text-xs text-gray-400 border-t border-slate-700 pt-2 mt-2">
          <p>⚙️ Lag viável para trading quando &gt; 800ms disponível</p>
        </div>
      </CardContent>
    </Card>
  );
}



