import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import HistoricalChart from './HistoricalChart';

const ATTRIBUTES = {
  '3D Printer': ['temperature_celsius', 'current_amperes'],
  'CNC Mill': ['temperature_celsius', 'current_amperes', 'vibration_level', 'rpm', 'air_pressure_bar'],
  'Air Compressor': ['temperature_celsius', 'current_amperes', 'vibration_level', 'rpm', 'air_pressure_bar'],
};

const MachineDetails = () => {
  const { machineName } = useParams();
  const navigate = useNavigate();
  const [records, setRecords] = useState([]);
  const [selectedSensor, setSelectedSensor] = useState(ATTRIBUTES[machineName]?.[0] || '');
  const [historicalData, setHistoricalData] = useState([]);
  const [timeRange, setTimeRange] = useState(1); // Default to 1 hour

  const fetchRecords = async () => {
    try {
      const sensors = ATTRIBUTES[machineName] || [];
      const sensorPromises = sensors.map(sensor =>
        axios.get(`http://localhost:3000/api/historical?machine=${machineName}&sensor=${sensor}&hours=${timeRange}`)
      );
      const healthPromise = axios.get(
        `http://localhost:3000/api/health-history?machine=${machineName}&hours=${timeRange}`
      );

      const [sensorResponses, healthResponse] = await Promise.all([
        Promise.all(sensorPromises),
        healthPromise,
      ]);

      // Combine sensor data by timestamp
      const combinedRecords = {};
      sensorResponses.forEach((response, index) => {
        const sensor = sensors[index];
        response.data.forEach(record => {
          const timestamp = record.timestamp;
          if (!combinedRecords[timestamp]) {
            combinedRecords[timestamp] = { timestamp };
          }
          combinedRecords[timestamp][sensor] = record.value;
        });
      });

      // Merge health status data with fuzzy timestamp matching
      const timestampMatch = (t1, t2) => Math.abs(new Date(t1) - new Date(t2)) < 1000; // 1-second window
      healthResponse.data.forEach(record => {
        const matchingTimestamp = Object.keys(combinedRecords).find(t => timestampMatch(t, record.timestamp));
        if (matchingTimestamp) {
          combinedRecords[matchingTimestamp].health_status = record.health_status || 'Unknown';
        } else {
          console.warn(`No matching sensor record for health status at timestamp: ${record.timestamp}`);
        }
      });

      // Convert to array and sort by timestamp
      const recordsArray = Object.values(combinedRecords).sort(
        (a, b) => new Date(a.timestamp) - new Date(b.timestamp)
      );
      setRecords(recordsArray);
    } catch (error) {
      console.error('Error fetching records:', error);
      setRecords([]);
    }
  };

  const fetchHistoricalData = async () => {
    try {
      const response = await axios.get(
        `http://localhost:3000/api/historical?machine=${machineName}&sensor=${selectedSensor}&hours=${timeRange}`
      );
      setHistoricalData(response.data);
    } catch (error) {
      console.error('Error fetching historical data:', error);
      setHistoricalData([]);
    }
  };

  useEffect(() => {
    fetchRecords();
    fetchHistoricalData();
    const interval = setInterval(fetchRecords, 30000);
    return () => clearInterval(interval);
  }, [machineName, timeRange]);

  useEffect(() => {
    fetchHistoricalData();
  }, [selectedSensor, timeRange]);

  const getRowColor = (healthStatus) => {
    switch (healthStatus) {
      case 'Healthy':
        return 'bg-green-100';
      case 'Warning':
        return 'bg-red-100';
      case 'Critical':
        return 'bg-amber-100';
      case 'Unknown':
        return 'bg-amber-100';
      default:
        return 'bg-white';
    }
  };

  const getBulletColor = (healthStatus) => {
    switch (healthStatus) {
      case 'Healthy':
        return 'bg-green-500';
      case 'Warning':
        return 'bg-red-500';
      case 'Critical':
        return 'bg-amber-500';
      case 'Unknown':
        return 'bg-amber-500';
      default:
        return 'bg-gray-500';
    }
  };

  const formatDate = (dateString) => {
    if (!dateString || isNaN(new Date(dateString))) {
      return 'N/A';
    }
    return new Date(dateString).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800">{machineName}</h2>
        <button
          onClick={() => navigate('/')}
          className="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600"
        >
          Back to Dashboard
        </button>
      </div>
      <div className="mb-4 flex items-center space-x-4">
        <div>
          <label className="mr-2 font-medium">Select Sensor:</label>
          <select
            className="border p-2 rounded-lg"
            value={selectedSensor}
            onChange={(e) => setSelectedSensor(e.target.value)}
          >
            {ATTRIBUTES[machineName]?.map((sensor) => (
              <option key={sensor} value={sensor}>
                {sensor.replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mr-2 font-medium">Time Range (hours):</label>
          <input
            type="number"
            min="1"
            value={timeRange}
            onChange={(e) => setTimeRange(Math.max(1, parseInt(e.target.value) || 1))}
            className="border p-2 rounded-lg w-20"
          />
        </div>
      </div>
      <div className="bg-white p-4 rounded-lg shadow-md">
        <h3 className="text-lg font-semibold mb-2">Sensor Records (Last {timeRange} Hour{timeRange > 1 ? 's' : ''})</h3>
        {records.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse">
              <thead>
                <tr className="bg-gray-200">
                  <th className="border p-2 text-left">Timestamp</th>
                  {ATTRIBUTES[machineName].map((sensor) => (
                    <th key={sensor} className="border p-2 text-left capitalize">
                      {sensor.replace('_', ' ')}
                    </th>
                  ))}
                  <th className="border p-2 text-left">Health Status</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record, index) => (
                  <tr key={index} className={`${getRowColor(record.health_status)} hover:bg-gray-50`}>
                    <td className="border p-2">{formatDate(record.timestamp)}</td>
                    {ATTRIBUTES[machineName].map((sensor) => (
                      <td key={sensor} className="border p-2">
                        {record[sensor] != null ? record[sensor] : 'N/A'}
                      </td>
                    ))}
                    <td className="border p-2 flex items-center">
                      <span
                        className={`inline-block w-3 h-3 rounded-full mr-2 ${getBulletColor(record.health_status)}`}
                      ></span>
                      {record.health_status || 'Unknown'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-gray-500">No records available</p>
        )}
      </div>
      <HistoricalChart machine={machineName} sensorType={selectedSensor} data={historicalData} />
    </div>
  );
};

export default MachineDetails;