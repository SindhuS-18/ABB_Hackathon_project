const pool = require('../config/database.js');
const XLSX = require('xlsx');
const { parse } = require('csv-parse/sync');
const machineController = require('./machineController.js');

const ATTRIBUTES = {
  1: ['temperature_celsius', 'current_amperes'], // 3D Printer
  2: ['temperature_celsius', 'current_amperes', 'vibration_level', 'rpm', 'air_pressure_bar'], // CNC Mill
  3: ['temperature_celsius', 'current_amperes', 'vibration_level', 'rpm', 'air_pressure_bar'], // Air Compressor
};

const THRESHOLDS = {
  '3D Printer': {
    temperature_celsius: { warning: 60, critical: 70, min: 20 },
    current_amperes: { warning: 10, critical: 15, min: 0 },
  },
  'CNC Mill': {
    temperature_celsius: { warning: 65, critical: 75, min: 20 },
    current_amperes: { warning: 20, critical: 30, min: 0 },
    vibration_level: { warning: 6, critical: 10, min: 0 },
    rpm: { warning: 4000, critical: 5000, min: 0 },
    air_pressure_bar: { warning: 7, critical: 8, min: 0 },
  },
  'Air Compressor': {
    temperature_celsius: { warning: 55, critical: 65, min: 20 },
    current_amperes: { warning: 25, critical: 35, min: 0 },
    vibration_level: { warning: 4, critical: 7, min: 0 },
    rpm: { warning: 2000, critical: 2500, min: 0 },
    air_pressure_bar: { warning: 6, critical: 7, min: 0 },
  },
};

const getStatus = (machine, sensor, value) => {
  if (!value && value !== 0) {
    console.warn(`Missing or invalid value for ${machine} ${sensor}: ${value}`);
    return 'Unknown';
  }
  const { warning, critical, min } = THRESHOLDS[machine]?.[sensor] || { warning: Infinity, critical: Infinity, min: -Infinity };
  if (value < min || isNaN(value)) {
    console.error(`Invalid value for ${machine} ${sensor}: ${value} (min: ${min})`);
    return 'Unknown';
  }
  if (value >= critical) return 'Critical';
  if (value >= warning) return 'Warning';
  return 'Healthy';
};

exports.getHistoricalData = async (req, res) => {
  const { machine, sensor, hours } = req.query;
  console.log('Received historical data request:', { machine, sensor, hours });

  if (!machine || !sensor) {
    return res.status(400).json({ error: 'Machine and sensor parameters are required' });
  }

  try {
    // Fetch valid machine names from assets_master
    const [machineRows] = await pool.query('SELECT machine_name FROM assets_master');
    const VALID_MACHINES = machineRows.map(row => row.machine_name);
    console.log('Valid machines:', VALID_MACHINES);

    if (!VALID_MACHINES.includes(machine)) {
      console.warn(`Invalid machine name: ${machine}`);
      return res.status(400).json({ error: `Invalid machine name. Must be one of: ${VALID_MACHINES.join(', ')}` });
    }

    await pool.query('SELECT 1');
    console.log('Database connection successful');

    console.log('Querying machine:', machine);
    const [machineResult] = await pool.query('SELECT id FROM assets_master WHERE machine_name = ?', [machine]);
    console.log('Machine rows:', machineResult);

    if (!machineResult.length) {
      console.warn(`No machine found for name: ${machine}`);
      return res.status(400).json({ error: 'Machine not found in assets_master' });
    }

    const machineRow = machineResult[0];
    if (!ATTRIBUTES[machineRow.id]?.includes(sensor)) {
      console.warn(`Invalid sensor ${sensor} for machine ${machine} (asset_id: ${machineRow.id})`);
      return res.status(400).json({ error: `Invalid sensor type for this machine. Must be one of: ${ATTRIBUTES[machineRow.id]?.join(', ') || 'none'}` });
    }

    let query = `
      SELECT timestamp, ?? as value
      FROM sensor_data sd
      JOIN assets_master am ON sd.asset_id = am.id
      WHERE am.machine_name = ?
    `;
    const queryParams = [sensor, machine];

    if (hours && !isNaN(parseInt(hours))) {
      query += ` AND sd.timestamp >= DATE_SUB(NOW(), INTERVAL ? HOUR)`;
      queryParams.push(parseInt(hours));
    }

    query += ` ORDER BY timestamp ASC`;

    const [rows] = await pool.query(query, queryParams);
    console.log('Executing query:', query);
    console.log('Query result:', rows);

    res.json(rows.filter(row => row.value !== null && !isNaN(row.value)));
  } catch (error) {
    console.error('Error fetching historical data:', {
      message: error.message,
      stack: error.stack,
      machine,
      sensor,
      hours
    });
    res.status(500).json({ 
      error: 'Internal server error', 
      details: error.message.includes('ER_') ? 'Database query failed' : error.message 
    });
  }
};

exports.uploadData = async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const supportedMimetypes = [
      'application/json',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/csv',
      'text/plain',
    ];
    if (!supportedMimetypes.includes(file.mimetype)) {
      return res.status(400).json({ error: 'Unsupported file format. Use JSON, Excel, CSV, or TXT.' });
    }

    let data = [];
    if (file.mimetype === 'application/json') {
      data = JSON.parse(file.buffer.toString());
    } else if (file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
      const workbook = XLSX.read(file.buffer, { type: 'buffer' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      data = XLSX.utils.sheet_to_json(sheet);
    } else if (file.mimetype === 'text/csv' || file.mimetype === 'text/plain') {
      data = parse(file.buffer.toString(), {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        delimiter: file.mimetype === 'text/csv' ? ',' : [',', '\t'], // Support comma or tab for TXT
      });
    }

    if (!Array.isArray(data) || data.length === 0) {
      return res.status(400).json({ error: 'No valid data found in the file' });
    }

    const requiredFields = ['timestamp', 'machine_id', 'sensor_type', 'sensor_value'];
    const processedRecords = [];
    for (const row of data) {
      if (!requiredFields.every(field => field in row)) {
        console.error('Missing required fields:', row);
        continue;
      }

      const [machine] = await pool.query('SELECT id, machine_name FROM assets_master WHERE id = ?', [row.machine_id]);
      if (!machine.length) {
        console.error('Invalid machine_id:', row.machine_id);
        continue;
      }

      if (!ATTRIBUTES[row.machine_id].includes(row.sensor_type)) {
        console.error(`Invalid sensor_type ${row.sensor_type} for machine_id ${row.machine_id}`);
        continue;
      }

      const timestamp = new Date(row.timestamp);
      if (isNaN(timestamp)) {
        console.error('Invalid timestamp:', row.timestamp);
        continue;
      }

      const healthStatus = getStatus(machine[0].machine_name, row.sensor_type, row.sensor_value);
      console.log(`Processing record: machine_id=${row.machine_id}, sensor_type=${row.sensor_type}, value=${row.sensor_value}, health_status=${healthStatus}`);

      await pool.query(
        `INSERT INTO sensor_data (asset_id, timestamp, ${row.sensor_type}, health_status, last_updated)
         VALUES (?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE ${row.sensor_type} = ?, health_status = ?, last_updated = NOW()`,
        [row.machine_id, timestamp, row.sensor_value, healthStatus, row.sensor_value, healthStatus]
      );

      processedRecords.push(row);
    }

    if (processedRecords.length === 0) {
      return res.status(400).json({ error: 'No valid records processed' });
    }

    // Trigger classifyMachineHealth to update overall health status for recent records
    await machineController.classifyMachineHealth({ query: { hours: 1 } }, { json: () => {} });

    res.json({ message: `Successfully processed ${processedRecords.length} records` });
  } catch (error) {
    console.error('Error processing file:', {
      message: error.message,
      stack: error.stack,
    });
    res.status(500).json({ error: 'Error processing file', details: error.message });
  }
};