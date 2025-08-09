import React, { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';

const HistoricalChart = ({ machine, sensorType, data }) => {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    if (!data || data.length === 0) return;
    const ctx = canvasRef.current.getContext('2d');
    if (chartRef.current) chartRef.current.destroy();
    chartRef.current = new Chart(ctx, {
      type: 'line',
      data: {
        labels: data.map((d) => new Date(d.timestamp).toLocaleTimeString()),
        datasets: [{
          label: `${sensorType.replace('_', ' ')} (${machine})`,
          data: data.map((d) => d.value),
          borderColor: 'rgb(75, 192, 192)',
          tension: 0.1,
        }],
      },
      options: {
        responsive: true,
        scales: { y: { beginAtZero: true } },
      },
    });
    return () => chartRef.current?.destroy();
  }, [data, machine, sensorType]);

  return (
    <div className="bg-white p-4 rounded-lg shadow-md">
      <h3 className="text-md font-semibold">Historical Data</h3>
      {data.length > 0 ? (
        <canvas ref={canvasRef}></canvas>
      ) : (
        <p className="text-gray-500">No data available</p>
      )}
    </div>
  );
};

export default HistoricalChart;